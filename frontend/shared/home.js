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
  const {items=[]} = await fetch('/api/sales/docs').then(r=>r.json());
  const month = new Date().toLocaleDateString('sv-SE').slice(0,7);
  const invoices = items.filter(row=>row.docType==='INVOICE' && row.docDate?.startsWith(month));
  return {monthRev: invoices.reduce((sum,row)=>sum+Number(row.basicValue||0),0), count: invoices.length};
}

async function loadHome() {
  const fy = getCurrentFY();
  const fyStart = `${fy.split('-')[0]}-04-01`;

  // 1. Fetch Data
  const [leadResp, sales] = await Promise.all([
    fetchData('leads', 'limit=2000'),
    fetchSalesSummary()
  ]);

  const leads = (leadResp && leadResp.data) ? leadResp.data : [];
  const src = leadResp ? (leadResp.source || 'api') : 'sample';
  updateSyncStatus(src);

  // 2. Process Leads (Current FY only)
  const fyLeads = leads.filter(l => {
    const d = String(l.Date || '').trim();
    return d && d >= fyStart;
  });

  const won     = fyLeads.filter(l => /^(win|won|order won|po received|confirmed|accepted)$/i.test(l['Inquiry Status']||''));
  const wonAmt  = won.reduce((s,l) => s + parseVal(l['Expected Order Value']), 0);
  const pipeAmt = fyLeads.reduce((s,l) => s + parseVal(l['Expected Order Value']), 0);
  const convPct = fyLeads.length ? ((won.length / fyLeads.length)*100).toFixed(1) : 0;

  // 3. Update KPIs
  setV('h-leads', fyLeads.length);
  setV('h-won', fmtINR(wonAmt));
  setV('h-rev-month', fmtINR(sales.monthRev)); // Actual Sales this month
  setV('h-won-month', sales.count);           // Actual Invoice Count
  setV('h-rev', fmtINR(pipeAmt));
  setV('h-conv', convPct + '%');

  document.getElementById('h-leads-d').textContent = `FY ${fy}`;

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
    data:{labels:topSt.map(e=>e[0]),datasets:[{data:topSt.map(e=>e[1]),backgroundColor:DemoWorks.COLORS,borderWidth:2,borderColor:'transparent'}]},
    options:{cutout:'65%',responsive:true,maintainAspectRatio:false,
      plugins:{legend:{position:'bottom',labels:{boxWidth:8,padding:10,font:{size:10},color:'var(--txt2)'}},tooltip:O.tt}}
  });

  // Product mix
  const byProd = sumByKey(fyLeads,'Product Type','Expected Order Value');
  mkChart('c-home-prod', {
    type:'doughnut',
    data:{labels:Object.keys(byProd),datasets:[{data:Object.values(byProd),backgroundColor:DemoWorks.COLORS,borderWidth:2,borderColor:'transparent'}]},
    options:{cutout:'65%',responsive:true,maintainAspectRatio:false,
      plugins:{legend:{position:'bottom',labels:{boxWidth:8,padding:10,font:{size:10},color:'var(--txt2)'}},
        tooltip:{...O.tt,callbacks:{label:c=>` ${c.label}: ${fmtINR(c.raw)}`}}}}
  });

  setV('lastUpdated', 'Last updated: ' + new Date().toLocaleTimeString());
  setV('lastSync', 'Synced: ' + new Date().toLocaleTimeString());
}

function redrawCharts() { loadHome(); }


// ── ROLE-BASED VIEW CONTROLLER (DATA SECURITY) ──
function initHomePageView() {
  const isStaff = (typeof isStaffUser === 'function') ? isStaffUser() : false;
  const pubView = document.getElementById('customerPublicView');
  const staffView = document.getElementById('staffBiDashboardView');
  const staffFilter = document.getElementById('staffFilterBar');
  const welcomeStrip = document.getElementById('customerWelcomeStrip');

  document.querySelectorAll('.staff-hero-btn').forEach(el => { el.style.display = isStaff ? 'inline-flex' : 'none'; });
  const fd = document.getElementById('publicFloatDock');
  const mc = document.getElementById('mrCraneWidget');
  if (fd) fd.style.display = isStaff ? 'none' : 'flex';
  if (mc) mc.style.display = isStaff ? 'none' : 'flex';
  if (isStaff) {
    if (pubView) pubView.style.display = 'none';
    if (welcomeStrip) welcomeStrip.style.display = 'none';
    if (staffView) staffView.style.display = 'block';
    if (staffFilter) staffFilter.style.display = 'flex';

  // Department-level Quick Access & Data Visibility
  const allowedPages = (typeof getAllowedPages === 'function') ? getAllowedPages() : ['home'];
  document.querySelectorAll('#staffBiDashboardView .qa-card').forEach(card => {
    const href = card.getAttribute('href') || '';
    const pageObj = DemoWorks.PAGES.find(p => p.file === href);
    if (pageObj && !allowedPages.includes(pageObj.id)) {
      card.style.display = 'none';
    }
  });

    const vault = document.getElementById('adminComplianceVault');
    if (vault) vault.style.display = (sessionStorage.getItem('mg_user') === 'admin') ? 'block' : 'none';

    // Confidential BI data is loaded ONLY for verified staff
    loadHome();
    startCountdown(30, c => setV('cdown', c), loadHome);
  } else {
    if (pubView) pubView.style.display = 'block';
    if (welcomeStrip) welcomeStrip.style.display = 'flex';
    if (staffView) staffView.style.display = 'none';
    if (staffFilter) staffFilter.style.display = 'none';
    console.log('🛡️ Data Protection Active: Customer Public View rendered. Confidential BI data fetching suppressed.');
  }
}
initHomePageView();
