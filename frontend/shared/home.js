buildNav('home');
if (getUser()) {
  const cw = document.getElementById('customerWelcomeStrip');
  if (cw) cw.style.display = 'none';
}

// ── SLIDER ──
let slideIdx = 0, slideTimer = null, progTimer = null;
const TOTAL = 4, AUTO_SEC = 6;

function goSlide(i) {
  slideIdx = (i + TOTAL) % TOTAL;
  document.getElementById('heroSlides').style.transform = `translateX(-${slideIdx * 100}%)`;
  document.getElementById('slideNum').textContent = slideIdx + 1;
  document.querySelectorAll('.sdot').forEach((d,j) => d.classList.toggle('active', j === slideIdx));
  resetProgress();
}
function nextSlide() { goSlide(slideIdx + 1); }
function prevSlide() { goSlide(slideIdx - 1); }

function resetProgress() {
  const pb = document.getElementById('slideProgress');
  pb.style.transition = 'none';
  pb.style.width = '0%';
  setTimeout(() => { pb.style.transition = `width ${AUTO_SEC}s linear`; pb.style.width = '100%'; }, 50);
}

function startAuto() {
  clearInterval(slideTimer);
  slideTimer = setInterval(nextSlide, AUTO_SEC * 1000);
  resetProgress();
}

const hero = document.querySelector('.hero');
hero.addEventListener('mouseenter', () => { clearInterval(slideTimer); document.getElementById('slideProgress').style.transition = 'none'; });
hero.addEventListener('mouseleave', startAuto);
startAuto();

// touch/swipe support
let touchX = 0;
hero.addEventListener('touchstart', e => touchX = e.touches[0].clientX);
hero.addEventListener('touchend', e => {
  const dx = e.changedTouches[0].clientX - touchX;
  if (Math.abs(dx) > 50) dx < 0 ? nextSlide() : prevSlide();
});

// ── HUB ENGINE: LEADS + SALES INTEGRATION ──

function getCurrentFY() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  return month >= 4 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}

async function fetchSalesSummary() {
  const fy = getCurrentFY();
  const id = MALGUDI.SALES_SHEET_ID;
  // Tab mapping for current FY
  const tabs = { '2024-2025': { mce: 'MCE-24-25', ma: 'MA-24-25' }, '2025-2026': { mce: 'MCE-25-26', ma: 'MA-25-26' } };
  const t = tabs[fy] || tabs['2025-2026'];
  
  try {
    const [mce, ma] = await Promise.all([
      fetch(`https://opensheet.elk.sh/${id}/${encodeURIComponent(t.mce)}`).then(r => r.json()),
      fetch(`https://opensheet.elk.sh/${id}/${encodeURIComponent(t.ma)}`).then(r => r.json())
    ]);
    
    const clean = (val) => parseFloat(String(val||'0').replace(/[^\d.-]/g, '')) || 0;
    const now = new Date().toISOString().slice(0, 7); // YYYY-MM

    let monthRev = 0, fyRev = 0, count = 0;
    [...mce, ...ma].forEach(r => {
      const rev = clean(r.Revenue);
      fyRev += rev;
      count++;
      // Simplistic date check from Tally export format if available, or skip
      if (r.Date && r.Date.includes(new Date().toLocaleString('en-IN', {month:'short'}))) monthRev += rev;
    });

    return { fyRev, monthRev, count };
  } catch(e) {
    console.warn('Sales fetch failed:', e);
    return { fyRev: 0, monthRev: 0, count: 0 };
  }
}

// ── STAFF FILTER BAR (Period · State · Product · Owner · Source · Status) ──
// The figures and charts below use only the leads that pass these filters, matched the
// same way as on Lead Tracker. "Won (Month)" comes from the Sales sheet and is not filtered.
let _homeLeads = [];
let _homeLoaded = false;

function homeYmd(d) {
  const s = String(d || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{5}(?:\.\d+)?$/.test(s)) {
    const dt = new Date(Math.round((Number(s) - 25569) * 86400 * 1000));
    return isNaN(dt) ? '' : dt.toISOString().slice(0, 10);
  }
  const dt = new Date(s);
  if (!s || isNaN(dt)) return '';
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
const homeProduct = v => (typeof HubProducts !== 'undefined' ? HubProducts.family(v) : String(v || '').trim());
const homeStage = l => (typeof LeadStages !== 'undefined' ? LeadStages.stage(l) : String(l['Inquiry Status'] || '').trim().toUpperCase());

function populateHomeFilters(leads) {
  const unique = fn => [...new Set(leads.map(fn).filter(Boolean))].sort();
  [['fState', l => l['State']], ['fProd', l => homeProduct(l['Product Type'])],
   ['fOwner', l => l['Lead Owner']], ['fSrc', l => l['Lead Source']]].forEach(([id, fn]) => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const cur = sel.value;
    sel.replaceChildren(new Option('All', ''), ...unique(fn).map(v => new Option(v, v)));
    sel.value = [...sel.options].some(o => o.value === cur) ? cur : '';
  });
  const st = document.getElementById('fStatus');
  if (st && typeof LeadStages !== 'undefined') LeadStages.fill(st, 'All');
}

function homeFilteredLeads() {
  const val = id => (document.getElementById(id) || {}).value || '';
  const from = val('fFrom'), to = val('fTo'), state = val('fState'), prod = val('fProd');
  const owner = val('fOwner'), src = val('fSrc'), status = val('fStatus');
  return _homeLeads.filter(l => {
    const date = homeYmd(l.Date);
    if (from && (!date || date < from)) return false;
    if (to && (!date || date > to)) return false;
    if (state && l['State'] !== state) return false;
    if (prod && homeProduct(l['Product Type']) !== prod) return false;
    if (owner && l['Lead Owner'] !== owner) return false;
    if (src && l['Lead Source'] !== src) return false;
    if (status && homeStage(l) !== status) return false;
    return true;
  });
}

// Read from the dates, not the Period dropdown, which updates a moment later on Reset.
function homePeriodLabel() {
  const from = (document.getElementById('fFrom') || {}).value || '';
  const to = (document.getElementById('fTo') || {}).value || '';
  if (!from && !to) return 'All Time';
  const r = window.MalgudiPeriodFilter ? window.MalgudiPeriodFilter.ranges() : {};
  const names = { THIS_MONTH: 'This Month', LAST_MONTH: 'Last Month', THIS_FY: 'This FY' };
  for (const key of Object.keys(names)) {
    if (r[key] && r[key].from === from && r[key].to === to) return names[key];
  }
  return `${from || '…'} to ${to || '…'}`;
}

// Called by every control in the filter bar (onchange="applyFilters()") and by Reset.
function applyFilters() { if (_homeLoaded) renderHome(); }
function renderCharts() { applyFilters(); }

async function loadHome() {
  // 1. Fetch Data
  const [leadResp, sales] = await Promise.all([
    fetchData('leads', 'limit=2000'),
    fetchSalesSummary()
  ]);

  _homeLeads = (leadResp && leadResp.data) ? leadResp.data : [];
  const src = leadResp ? (leadResp.source || 'api') : 'sample';
  updateSyncStatus(src);
  setV('h-rev-month', fmtINR(sales.monthRev)); // Actual Sales this month
  setV('h-won-month', sales.count);           // Actual Invoice Count

  populateHomeFilters(_homeLeads);
  _homeLoaded = true;
  renderHome();
}

function renderHome() {
  // 2. Process Leads (those passing the filter bar)
  const fyLeads = homeFilteredLeads();

  const won     = fyLeads.filter(l => homeStage(l) === 'WIN' || /^(win|won|order won|po received|confirmed|accepted)$/i.test(l['Inquiry Status']||''));
  const wonAmt  = won.reduce((s,l) => s + parseVal(l['Expected Order Value']), 0);
  const pipeAmt = fyLeads.reduce((s,l) => s + parseVal(l['Expected Order Value']), 0);
  const convPct = fyLeads.length ? ((won.length / fyLeads.length)*100).toFixed(1) : 0;

  // 3. Update KPIs
  setV('h-leads', fyLeads.length);
  setV('h-won', fmtINR(wonAmt));
  setV('h-rev', fmtINR(pipeAmt));
  setV('h-conv', convPct + '%');

  document.getElementById('h-leads-d').textContent = homePeriodLabel();

  // 4. Render Charts
  const O = getChartOpts();

  // Revenue trend (Pipeline)
  const monthly = {};
  fyLeads.forEach(l => { const k = monthKey(l['Date']); if(k) monthly[k] = (monthly[k]||0)+parseVal(l['Expected Order Value']); });
  const sm = sortMonths(monthly);
  mkChart('c-home-rev', {
    type:'line',
    data:{labels:Object.keys(sm), datasets:[{label:'Pipeline ₹',data:Object.values(sm),borderColor:'#3b82f6',backgroundColor:'rgba(59,130,246,.08)',fill:true,tension:.4,pointRadius:4,borderWidth:2.5}]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{...O.tt,callbacks:{label:c=>' '+fmtINR(c.raw)}}},
      scales:{x:{grid:{color:O.grid},ticks:{color:'var(--txt2)'}},y:{grid:{color:O.grid},ticks:{callback:v=>fmtINR(v),color:'var(--txt2)'}}}}
  });

  // Funnel bar
  const quots = fyLeads.filter(l => l['Quotation No'] && String(l['Quotation No']).trim()).length;
  const lost  = fyLeads.filter(l => /lost|rejected/i.test(l['Inquiry Status']||'')).length;
  mkChart('c-home-funnel', {
    type:'bar',
    data:{labels:['Inquiry','Quotation','Won','Lost'],
      datasets:[{data:[fyLeads.length,quots,won.length,lost],backgroundColor:['#6366f1','#3b82f6','#10b981','#ef4444'],borderRadius:8}]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:O.tt},
      scales:{x:{grid:{color:O.grid},ticks:{color:'var(--txt2)'}},y:{grid:{color:O.grid},beginAtZero:true,ticks:{color:'var(--txt2)'}}}}
  });

  // State spread
  const byState = groupBy(fyLeads,'State');
  const topSt = Object.entries(byState).sort((a,b)=>b[1]-a[1]).slice(0,7);
  mkChart('c-home-state', {
    type:'doughnut',
    data:{labels:topSt.map(e=>e[0]),datasets:[{data:topSt.map(e=>e[1]),backgroundColor:MALGUDI.COLORS,borderWidth:2,borderColor:'transparent'}]},
    options:{cutout:'65%',responsive:true,maintainAspectRatio:false,
      plugins:{legend:{position:'bottom',labels:{boxWidth:8,padding:10,font:{size:10},color:'var(--txt2)'}},tooltip:O.tt}}
  });

  // Product mix
  const byProd = sumByKey(fyLeads,'Product Type','Expected Order Value');
  mkChart('c-home-prod', {
    type:'doughnut',
    data:{labels:Object.keys(byProd),datasets:[{data:Object.values(byProd),backgroundColor:MALGUDI.COLORS,borderWidth:2,borderColor:'transparent'}]},
    options:{cutout:'65%',responsive:true,maintainAspectRatio:false,
      plugins:{legend:{position:'bottom',labels:{boxWidth:8,padding:10,font:{size:10},color:'var(--txt2)'}},
        tooltip:{...O.tt,callbacks:{label:c=>` ${c.label}: ${fmtINR(c.raw)}`}}}}
  });

  setV('lastUpdated', 'Last updated: ' + new Date().toLocaleTimeString());
  setV('lastSync', 'Synced: ' + new Date().toLocaleTimeString());
}

function redrawCharts() { loadHome(); }


// ── ROLE-BASED VIEW CONTROLLER (DATA SECURITY) ──
// Call/mail/brochure buttons and Mr. Crane are for public visitors only.
function applyPublicWidgetsVisibility(isStaff) {
  const fd = document.getElementById('publicFloatDock');
  const mc = document.getElementById('mrCraneWidget');
  if (fd) fd.style.display = isStaff ? 'none' : 'flex';
  if (mc) mc.style.display = isStaff ? 'none' : 'flex';
}

function initHomePageView() {
  const isStaff = (typeof isStaffUser === 'function') ? isStaffUser() : false;
  const pubView = document.getElementById('customerPublicView');
  const staffView = document.getElementById('staffBiDashboardView');
  const staffFilter = document.getElementById('staffFilterBar');
  const welcomeStrip = document.getElementById('customerWelcomeStrip');

  document.querySelectorAll('.staff-hero-btn').forEach(el => { el.style.display = isStaff ? 'inline-flex' : 'none'; });
  applyPublicWidgetsVisibility(isStaff);
  if (isStaff) {
    if (pubView) pubView.style.display = 'none';
    if (welcomeStrip) welcomeStrip.style.display = 'none';
    if (staffView) staffView.style.display = 'block';
    if (staffFilter) staffFilter.style.display = 'flex';
    
  // Department-level Quick Access & Data Visibility
  const allowedPages = (typeof getAllowedPages === 'function') ? getAllowedPages() : ['home'];
  document.querySelectorAll('#staffBiDashboardView .qa-card').forEach(card => {
    const href = card.getAttribute('href') || '';
    const pageObj = MALGUDI.PAGES.find(p => p.file === href);
    if (pageObj && !allowedPages.includes(pageObj.id)) {
      card.style.display = 'none';
    }
  });

    const vault = document.getElementById('adminComplianceVault');
    if (vault) vault.style.display = (sessionStorage.getItem('mg_user') === 'admin') ? 'block' : 'none';

    // Lead and sales figures are only for departments that work with leads (the server checks this too)
    if (['leads', 'lead-register', 'rfq', 'sales', 'services'].some(page => allowedPages.includes(page))) {
      loadHome();
      startCountdown(30, c => setV('cdown', c), loadHome);
    } else {
      if (staffFilter) staffFilter.style.display = 'none';
      document.querySelectorAll('#staffBiDashboardView .datasrc-bar, #staffBiDashboardView .kpi-strip, #staffBiDashboardView .home-grid-3, #staffBiDashboardView .home-grid > .card')
        .forEach(el => { el.style.display = 'none'; });
    }
  } else {
    if (pubView) pubView.style.display = 'block';
    if (welcomeStrip) welcomeStrip.style.display = 'flex';
    if (staffView) staffView.style.display = 'none';
    if (staffFilter) staffFilter.style.display = 'none';
    console.log('🛡️ Data Protection Active: Customer Public View rendered. Confidential BI data fetching suppressed.');
  }
}

async function submitPublicRfqForm() {
  const company = (document.getElementById('pubRfqCompany').value || '').trim();
  const contact = (document.getElementById('pubRfqContact').value || '').trim();
  const phone = (document.getElementById('pubRfqPhone').value || '').trim();
  const email = (document.getElementById('pubRfqEmail').value || '').trim();
  const prod = document.getElementById('pubRfqProduct').value;
  const specs = (document.getElementById('pubRfqSpecs').value || '').trim();
  const loc = (document.getElementById('pubRfqLocation').value || '').trim();
  const state = (document.getElementById('pubRfqState').value || '').trim();
  const remarks = (document.getElementById('pubRfqRemarks').value || '').trim();
  const fb = document.getElementById('pubRfqFeedback');

  if (!company || !phone) {
    if (fb) {
      fb.innerHTML = '<div class="auth-err-msg" style="display:block;">⚠️ Please enter Company Name and Contact Phone number.</div>';
      fb.style.display = 'block';
    }
    return;
  }

  try {
    const payload = {
      'Company Name': company,
      'Contact Person': contact,
      Phone: phone,
      Email: email,
      'Product Type': prod,
      'Capacity / Specs': specs || prod,
      Location: loc,
      State: state,
      Date: new Date().toISOString().slice(0, 10),
      'Inquiry Status': 'QUOTATION REQ.',
      'Quotation Date': '',
      'Lead Source': 'WEBSITE HOME RFQ',
      'Lead Owner': 'SALES TEAM',
      Remarks: remarks || 'Technical quotation request submitted on Malgudi Home Page'
    };

    const res = await fetch(MALGUDI.API + '/rfq', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (fb) {
      const ref = result.rfq && result.rfq['Sr no'] ? ('Sr #' + result.rfq['Sr no']) : 'Registered';
      fb.innerHTML = '<div class="auth-success-msg" style="display:block;">✅ <strong>Quotation Request Registered [' + ref + ']!</strong><br>Thank you, ' + (contact || company) + '. Our engineering estimation team is reviewing your crane specifications and will contact you at <strong>' + phone + '</strong> shortly.</div>';
      fb.style.display = 'block';
    }

    // Reset inputs
    ['pubRfqCompany','pubRfqContact','pubRfqPhone','pubRfqEmail','pubRfqSpecs','pubRfqLocation','pubRfqState','pubRfqRemarks'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
  } catch(e) {
    if (fb) {
      fb.innerHTML = '<div class="auth-err-msg" style="display:block;">❌ Error submitting request: ' + e.message + '</div>';
      fb.style.display = 'block';
    }
  }
}

const pubRfqContainer = document.getElementById('publicRfqDynamicContainer');
if (pubRfqContainer && typeof buildTailoredRfqHtml === 'function') {
  pubRfqContainer.innerHTML = buildTailoredRfqHtml('pub', 'eot');
}

// ── HOIST SHOWCASE SLIDER ──
let hoistIdx = 0;
const HOIST_TOTAL = 7;
function goHoistSlide(i) {
  hoistIdx = (i + HOIST_TOTAL) % HOIST_TOTAL;
  const track = document.getElementById('hoistSlides');
  if (track) track.style.transform = 'translateX(-' + (hoistIdx * 100) + '%)';
  document.querySelectorAll('#hoistDots .hdot').forEach((d, j) => d.classList.toggle('active', j === hoistIdx));
}
function nextHoistSlide() { goHoistSlide(hoistIdx + 1); }
function prevHoistSlide() { goHoistSlide(hoistIdx - 1); }
let hoistTimer = setInterval(nextHoistSlide, 4000);
const hoistStageEl = document.getElementById('hoistStage');
if (hoistStageEl) {
  let hoistTouchX = 0;
  hoistStageEl.addEventListener('touchstart', e => hoistTouchX = e.touches[0].clientX, {passive:true});
  hoistStageEl.addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - hoistTouchX; if (Math.abs(dx) > 40) dx < 0 ? nextHoistSlide() : prevHoistSlide(); });
  hoistStageEl.addEventListener('mouseenter', () => clearInterval(hoistTimer));
  hoistStageEl.addEventListener('mouseleave', () => { clearInterval(hoistTimer); hoistTimer = setInterval(nextHoistSlide, 4000); });
}


// ── MR. CRANE CHATBOT CONTROLLER ──
(function initBackTopVisibility() {
  let revealed = false;
  const revealMrCrane = () => {
    if (revealed) return;
    const mc = document.getElementById('mrCraneWidget');
    if (!mc) return;
    revealed = true;
    mc.classList.add('mc-visible');
  };
  const toggleBtn = () => {
    if (window.scrollY > 80) revealMrCrane();
    const btn = document.querySelector('.back-top-btn');
    if (!btn) return;
    const nearBottom = (window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 280);
    btn.classList.toggle('show', nearBottom);
  };
  window.addEventListener('scroll', toggleBtn, { passive: true });
  window.addEventListener('resize', toggleBtn, { passive: true });
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(evt => {
    window.addEventListener(evt, revealMrCrane, { once: true, passive: true });
  });
  setTimeout(toggleBtn, 300);
})();

function toggleMrCraneChat() {
  const box = document.getElementById('mrCraneChatBox');
  if (!box) return;
  box.classList.toggle('open');
  const mcChar = document.querySelector('.mr-crane-char');
  if (mcChar) mcChar.classList.remove('show-bubble');
}

function appendMcMsg(htmlText, isUser) {
  const body = document.getElementById('mcChatBody');
  if (!body) return;
  const div = document.createElement('div');
  div.className = isUser ? 'mc-msg-user' : 'mc-msg-bot';
  div.innerHTML = htmlText;
  body.appendChild(div);
  body.scrollTop = body.scrollHeight;
}

function askMrCrane(topic) {
  if (topic === 'products') {
    appendMcMsg('What cranes &amp; hoists do you manufacture?', true);
    appendMcMsg(
      '🏗️ <strong>Our Product Portfolio (Since 2003):</strong><br>' +
      '• <strong>EOT Cranes:</strong> Single &amp; Double Girder (1T – 200T, Spans up to 40m)<br>' +
      '• <strong>Gantry &amp; Semi-Gantry:</strong> Outdoor rail-mounted up to 100T<br>' +
      '• <strong>JIB Cranes:</strong> Pillar, Wall &amp; Articulating Arm (50 kg – 5T, 360°)<br>' +
      '• <strong>Electric Hoists:</strong> Malgudi &amp; <strong>Carl Stahl Craftsman</strong> Wire Rope &amp; Chain Hoists<br>' +
      '• <strong>LCS, Manipulators &amp; Transfer Trolleys</strong>', false
    );
  } else if (topic === 'delivery') {
    appendMcMsg('What are your delivery time, standards &amp; warranty?', true);
    appendMcMsg(
      '⏱️ <strong>Delivery &amp; Quality Standards:</strong><br>' +
      '• <strong>Delivery:</strong> 4 to 6 weeks from GA Drawing approval<br>' +
      '• <strong>Standards:</strong> IS:807, IS:3177, IS:4137, FEM &amp; ISO 9001:2015<br>' +
      '• <strong>Warranty:</strong> 12 months from dispatch<br>' +
      '• <strong>Compliance:</strong> Form 11 load-test certificate &amp; commissioning included.', false
    );
  } else if (topic === 'location') {
    appendMcMsg('Where is your factory &amp; contact info?', true);
    appendMcMsg(
      '📍 <strong>Malgudi Cranes &amp; Equipments Pvt. Ltd.</strong><br>' +
      'Plot No. 238, Sector No. 7, PCNTDA, Bhosari, Pune - 411026, Maharashtra<br>' +
      '📞 <strong>Sales:</strong> <a href="tel:+918956947817" style="color:var(--blue);font-weight:700;">+91 89569 47817</a><br>' +
      '✉️ <strong>Email:</strong> sales@malgudicranes.com<br>' +
      '🔧 <strong>Sales Engg:</strong> +91 83800 00859 / 83800 65171<br>' + '💳 <strong>Accounts:</strong> Pritee Kemnaik (+91 91752 94166)<br>' + '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;"><button onclick="openContactDirectoryModal()" class="mc-opt-btn">📞 All Contacts &amp; Escalation</button><a href="https://wa.me/918956947817" target="_blank" class="mc-opt-btn" style="text-decoration:none;">💬 WhatsApp Sales</a></div>', false
    );
  } else if (topic === 'rfq') {
    appendMcMsg('I want to request a quotation.', true);
    appendMcMsg(
      '📝 <strong>Select your equipment type to open its RFQ form:</strong><br>' +
      '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">' +
      '<button onclick="openCustomerRfqModal(\'Double Girder EOT Crane\')" class="mc-opt-btn">🏗️ EOT / Gantry</button>' +
      '<button onclick="openCustomerRfqModal(\'Jib Crane\')" class="mc-opt-btn">🔄 JIB Crane</button>' +
      '<button onclick="openCustomerRfqModal(\'Electric Hoist\')" class="mc-opt-btn">⛓️ Electric Hoist</button>' +
      '</div>', false
    );
  } else if (topic === 'brochure') {
    appendMcMsg('Can I download the company brochure?', true);
    appendMcMsg(
      '📥 Yes! Click below to download our official 6-page technical catalog:<br>' +
      '<a href="/api/brochure/download" style="display:inline-block;margin-top:6px;background:#dc2626;color:#fff;padding:6px 12px;border-radius:6px;font-weight:700;text-decoration:none;">Download E-Brochure (PDF) ↓</a>', false
    );
  }
}

function sendMrCraneQuery() {
  const inp = document.getElementById('mcChatInput');
  if (!inp) return;
  const q = inp.value.trim();
  if (!q) return;
  inp.value = '';
  const low = q.toLowerCase();

  if (low.includes('eot') || low.includes('gantry') || low.includes('jib') || low.includes('hoist') || low.includes('product') || low.includes('carl') || low.includes('capacity') || low.includes('span')) {
    appendMcMsg(q, true);
    if (low.includes('hoist') || low.includes('carl')) {
      appendMcMsg(
        '⛓️ We supply both <strong>Malgudi Make</strong> and <strong>Carl Stahl Craftsman Make</strong> Electric Wire Rope Hoists (1T–80T+) and Electric Chain Hoists (250kg–5T).<br>' +
        '<button onclick="openCustomerRfqModal(\'Electric Hoist\')" class="mc-opt-btn" style="margin-top:6px;">📝 Request Hoist Quote →</button>', false
      );
    } else {
      askMrCrane('products');
    }
  } else if (low.includes('deliver') || low.includes('week') || low.includes('warrant') || low.includes('standard') || low.includes('iso') || low.includes('form 11')) {
    appendMcMsg(q, true);
    askMrCrane('delivery');
  } else if (low.includes('where') || low.includes('address') || low.includes('pune') || low.includes('phone') || low.includes('contact') || low.includes('email') || low.includes('whatsapp')) {
    appendMcMsg(q, true);
    askMrCrane('location');
  } else if (low.includes('broch') || low.includes('pdf') || low.includes('catalog')) {
    appendMcMsg(q, true);
    askMrCrane('brochure');
  } else if (low.includes('quote') || low.includes('rfq') || low.includes('price') || low.includes('cost') || low.includes('rate')) {
    appendMcMsg(q, true);
    askMrCrane('rfq');
  } else {
    appendMcMsg(q, true);
    appendMcMsg(
      'Thanks for asking! Our engineering sales team will give you exact technical &amp; commercial details.<br>' +
      '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">' +
      '<button onclick="openCustomerRfqModal()" class="mc-opt-btn">📝 Submit RFQ</button>' +
      '<a href="https://wa.me/918956947817" target="_blank" class="mc-opt-btn" style="text-decoration:none;">💬 WhatsApp Sales</a>' +
      '</div>', false
    );
  }
}

initHomePageView();
// home.js loads before those widgets in index.html, so apply again once the page is parsed.
document.addEventListener('DOMContentLoaded', () => {
  applyPublicWidgetsVisibility((typeof isStaffUser === 'function') ? isStaffUser() : false);
});

// ── SITE MEDIA CMS: PUBLIC APPLY + ADMIN CONTROLS ──
async function loadAndApplySiteMedia() {
  try {
    const res = await fetch(MALGUDI.API + '/site-media');
    const data = await res.json();
    if (!data || !Array.isArray(data.items)) return;

    const items = data.items;
    // Apply to public DOM
    items.forEach(item => {
      // Update any tagged <img>
      document.querySelectorAll('[data-media-img="' + item.id + '"]').forEach(img => {
        img.src = item.file;
      });
      // Update hero slide backgrounds if custom uploaded
      if (item.id.startsWith('hero_')) {
        const idx = parseInt(item.id.split('_')[1], 10);
        const bgEl = document.querySelector('.slide-bg-' + idx);
        if (bgEl) {
          bgEl.style.backgroundImage = "url('" + item.file + "')";
          const slideEl = bgEl.closest('.hero-slide');
          if (slideEl) slideEl.style.display = item.visible ? 'flex' : 'none';
        }
      }
      // Toggle visibility on wrapped sections (e.g. partnerCertSection)
      document.querySelectorAll('[data-media-wrap="' + item.id + '"]').forEach(el => {
        el.style.display = item.visible ? '' : 'none';
      });
      // Toggle visibility on catalog / leadership images
      if (item.id === 'leadership_award') {
        const img = document.querySelector('[data-media-img="leadership_award"]');
        if (img && img.parentElement) img.parentElement.style.display = item.visible ? 'block' : 'none';
      }
      if (item.id.startsWith('cat_')) {
        const img = document.querySelector('[data-media-img="' + item.id + '"]');
        if (img && img.parentElement) img.parentElement.style.display = item.visible ? 'block' : 'none';
      }
      if (item.id.startsWith('hoist_')) {
        const img = document.querySelector('[data-media-img="' + item.id + '"]');
        if (img && img.closest('.hoist-slide')) img.closest('.hoist-slide').style.display = item.visible ? 'flex' : 'none';
      }
    });

    // If Admin is logged in, render the Admin Media Manager controls
    if (sessionStorage.getItem('mg_user') === 'admin') {
      const mgr = document.getElementById('adminMediaManager');
      if (mgr) mgr.style.display = 'block';
      renderAdminMediaGrid(items);
    }
  } catch (e) {
    console.warn('Site media config load skipped:', e.message);
  }
}

function renderAdminMediaGrid(items) {
  const grid = document.getElementById('adminMediaGrid');
  if (!grid) return;
  grid.innerHTML = items.map(item => `
    <div style="background:var(--s2);border:1px solid var(--bdr2);border-radius:10px;padding:12px;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
      <div>
        <div style="height:110px;background:#fff;border-radius:8px;overflow:hidden;margin-bottom:8px;display:flex;align-items:center;justify-content:center;border:1px solid var(--bdr);">
          <img src="${item.file}" alt="${item.title}" style="max-width:100%;max-height:100%;object-fit:contain;">
        </div>
        <div style="font-size:0.65rem;font-weight:700;color:var(--blue);text-transform:uppercase;">${item.category}</div>
        <div style="font-weight:700;font-size:0.8rem;color:var(--txt);margin-top:2px;line-height:1.3;">${item.title}</div>
      </div>
      <div style="display:flex;gap:6px;align-items:center;">
        <button onclick="toggleSiteMediaItem('${item.id}', ${!item.visible})" class="btn-sm" style="flex:1;font-weight:700;border:none;padding:6px 8px;font-size:0.74rem;background:${item.visible ? 'rgba(16,185,129,0.2)' : 'rgba(239,68,68,0.18)'};color:${item.visible ? '#34d399' : '#f87171'};">
          ${item.visible ? '👁️ Visible' : '🚫 Hidden'}
        </button>
        <label class="btn-sm" style="background:var(--s1);border:1px solid var(--bdr2);padding:6px 10px;font-size:0.74rem;cursor:pointer;margin:0;" title="Upload replacement photo">
          📷 Replace
          <input type="file" accept="image/*" style="display:none;" onchange="uploadSiteMediaPhoto('${item.id}', this.files[0])">
        </label>
      </div>
    </div>
  `).join('');
}

async function toggleSiteMediaItem(id, nextVisible) {
  try {
    const res = await fetch(MALGUDI.API + '/admin/site-media/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-staff-user': sessionStorage.getItem('mg_user') || '' },
      body: JSON.stringify({ id, visible: nextVisible })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      await loadAndApplySiteMedia();
    } else {
      alert('Error: ' + (data.error || 'Admin access required'));
    }
  } catch (e) {
    alert('Failed to update visibility: ' + e.message);
  }
}

async function uploadSiteMediaPhoto(id, file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const res = await fetch(MALGUDI.API + '/admin/site-media/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-staff-user': sessionStorage.getItem('mg_user') || '' },
        body: JSON.stringify({ id, dataUrl: e.target.result, filename: file.name })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        alert('✅ Photo updated successfully on the live website!');
        await loadAndApplySiteMedia();
      } else {
        alert('Upload error: ' + (data.error || 'Admin access required'));
      }
    } catch (err) {
      alert('Upload failed: ' + err.message);
    }
  };
  reader.readAsDataURL(file);
}

loadAndApplySiteMedia();


// ── INTERACTIVE 3D TILT & CURSOR SPOTLIGHT ON CARDS ──
(function initInteractiveCards() {
  if (!window.matchMedia || !window.matchMedia('(hover: hover)').matches) return;
  const selector = '.crane-product-card, .rfq-launch-card, .pub-cap-card';
  document.querySelectorAll(selector).forEach(card => {
    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      card.style.setProperty('--mx', x + 'px');
      card.style.setProperty('--my', y + 'px');

      const rx = ((y - rect.height / 2) / rect.height) * -5;
      const ry = ((x - rect.width / 2) / rect.width) * 5;
      card.style.transform = `perspective(900px) translateY(-6px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(1.015)`;
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
    });
  });
})();
