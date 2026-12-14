(() => {
  const host=document.querySelector('#serviceRFQs');
  host.innerHTML = `<style>
  #serviceRFQs{margin-bottom:18px}
  #serviceRFQs .tbl-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  #serviceRFQs h2{font-size:1rem;margin:0 auto 0 0}
  #serviceRFQs form{padding:16px;border-top:1px solid var(--border)}
  #serviceRFQs .fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px}
  #serviceRFQs label{display:grid;gap:5px;font-size:12px;font-weight:600}
  #serviceRFQs :is(input,textarea,select){background:var(--s2);color:var(--txt);border:1px solid var(--border);padding:9px;border-radius:7px;min-width:0;font:inherit}
  #serviceRFQs a + a{margin-left:6px}
  #serviceRFQs .primary{color:white;background:#ae2032;border-color:#ae2032}
  #serviceRFQs a{display:inline-block;text-decoration:none;white-space:nowrap}
  #serviceRFQs .message{font-size:13px;padding:8px 16px}
  #serviceRFQs .message:empty{display:none}
  #serviceRFQs td:nth-child(4){white-space:pre-wrap;min-width:190px;max-width:390px;overflow-wrap:anywhere}
  </style>
  <div class="tbl-top"><h2>Service RFQs &amp; quotations</h2>
    <input type="search" name="service_rfq_search" autocomplete="new-password" data-lpignore="true" readonly onfocus="this.removeAttribute('readonly')" aria-label="Search service enquiries" placeholder="Customer, RFQ or scope">
    <button class="btn-sm" id="serviceViewToggle" type="button" title="Switch between Table and One-Shot Card view">🗂️ One-Shot Cards</button>
    <button class="btn-sm" id="serviceRefresh">Refresh</button>
    <button class="btn-sm" id="serviceAdd">+ New service RFQ</button>
    <button class="btn-sm primary" id="serviceUpload">Upload RFQ</button>
  </div>
  <form hidden>
    <div class="fields">
      <label>RFQ document<input type="file" name="document" accept=".pdf,.docx,.xlsx,.xls,.txt,.png,.jpg,.jpeg"></label>
      <label>Enquiry date<input name="Date" type="date" required></label>
      <label>Customer *<input name="Company Name" required></label>
      <label>Contact person<input name="Contact Person"></label>
      <label>Phone<input name="Phone" type="tel"></label>
      <label>Email<input name="Email" type="email"></label>
      <label>Site / location<input name="Location"></label>
      <label>State<input name="State"></label>
      <label>Lead owner<input name="Lead Owner" required></label>
      <label>Service type<select name="kind"><option>AMC</option><option>Installation</option><option>Health Checkup</option><option>Spares</option><option>Breakdown repair</option><option>Preventive maintenance</option><option>Inspection</option><option>Modernisation</option><option>Service</option><option>Other service</option></select></label>
      <label style="grid-column:1/-1">Scope of service *<textarea name="scope" rows="3" required placeholder="Equipment, work required, site conditions and visit details"></textarea></label>
    </div>
    <p style="font-size:12px;margin:12px 0">Review extracted details before saving. The original file stays with this lead. Service quotations skip technical sheets.</p>
    <button class="btn-sm primary" type="submit">Save service RFQ</button>
    <button class="btn-sm" type="button" id="serviceCancel">Cancel</button>
  </form>
  <div class="message" role="status"></div>
  <div id="serviceCards" hidden style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px;padding:14px;"></div>
  <div class="tbl-wrap" id="serviceTblWrap"><table><thead><tr><th>RFQ</th><th>Date</th><th>Customer</th><th>Service requirement</th><th>Owner</th><th>Status</th><th>Quotation</th><th>Actions</th></tr></thead><tbody></tbody></table></div>
  <dialog id="serviceRfqSheetDlg" class="hub-activity" aria-labelledby="serviceRfqSheetTitle" style="max-width:720px;width:92vw;">
    <div class="project-workflow-heading" style="margin-bottom:10px;">
      <h3 id="serviceRfqSheetTitle" style="margin:0;">Service RFQ Sheet</h3>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn-sm primary" id="serviceRfqPrint">🖨️ Print / Save PDF</button>
        <button type="button" class="btn-sm" id="serviceRfqClose">Close</button>
      </div>
    </div>
    <div id="serviceRfqSheetBody"></div>
  </dialog>`;
  const $=selector=>host.querySelector(selector);
  const form=$('form'), file=form.elements.namedItem('document'), save=$('[type=submit]');
  const field=name=>form.elements.namedItem(name);
  const message=text=>$('.message').textContent=text;
  let records=[], attachment, saved, version=0;
  let oneShotMode = new URLSearchParams(location.search).get('view') === 'rfqs';
  const syncViewMode=()=>{
    const cards=$('#serviceCards'), tbl=$('#serviceTblWrap'), btn=$('#serviceViewToggle');
    if(!cards||!tbl||!btn) return;
    cards.hidden=!oneShotMode;
    cards.style.display=oneShotMode?'grid':'none';
    tbl.hidden=oneShotMode;
    btn.textContent=oneShotMode?'📋 Table View':'🗂️ One-Shot Cards';
  };
  async function request(url,body){
    const res=await fetch('/api/'+url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
    const json=await res.json();
    if(!res.ok || json.success===false) throw Error(json.error||'Request failed');
    return json;
  }
  const filters={
    fState:row=>row.State, fProd:row=>String(row['Capacity / Specs']||'').split(' — ')[0]||'Service',
    fOwner:row=>row['Lead Owner'], fSrc:row=>row['Lead Source'], fStatus:row=>row['Inquiry Status']
  };
  const byId=id=>document.getElementById(id);
  function fillFilters(){
    for(const [id,value] of Object.entries(filters)){
      const select=byId(id), previous=select.value;
      select.replaceChildren(new Option('All',''));
      for(const label of [...new Set(records.map(value).filter(Boolean))].sort()) select.add(new Option(label,label));
      select.value=previous;
      if(select.selectedIndex<0) select.selectedIndex=0;
    }
  }
  const controls=Object.keys(filters).concat(['fFrom','fTo']).map(byId);
  controls.forEach(el=>el.addEventListener('change',render));
  byId('serviceReset').onclick=()=>{
    controls.forEach(el=>el.value='');
    $('[type=search]').value='';
    render();
  };
  function updateServiceDashboard(filtered) {
    const valFmt = (v) => {
      const n = Number(v || 0);
      if (n >= 1e7) return '₹' + (n / 1e7).toFixed(2) + ' Cr';
      if (n >= 1e5) return '₹' + (n / 1e5).toFixed(2) + ' L';
      return '₹' + n.toLocaleString('en-IN');
    };
    const statusOf = l => String(l['Inquiry Status'] || '').toUpperCase();
    const pending = filtered.filter(l => statusOf(l).includes('QUOTATION REQ') || statusOf(l).includes('OPEN') || statusOf(l).includes('IN PROCESS')).length;
    const shared = filtered.filter(l => statusOf(l).includes('QUOTATION SHARED') || statusOf(l).includes('NEGOTIATION')).length;
    const won = filtered.filter(l => statusOf(l).includes('ORDER') || statusOf(l).includes('WON') || statusOf(l).includes('CLOSED')).length;
    const contracts = filtered.filter(l => /amc|preventive|health|inspection|install/i.test(String(l['Capacity / Specs'] || ''))).length;
    const totalVal = filtered.reduce((s, l) => s + (Number(l['Order Value']) || Number(l['Quotation Shared Value']) || 0), 0);

    if (byId('skTotal')) byId('skTotal').textContent = filtered.length;
    if (byId('skPending')) byId('skPending').textContent = pending;
    if (byId('skShared')) byId('skShared').textContent = shared;
    if (byId('skWon')) byId('skWon').textContent = won;
    if (byId('skContracts')) byId('skContracts').textContent = contracts;
    if (byId('skValue')) byId('skValue').textContent = valFmt(totalVal);

    if (typeof window.Chart !== 'function') return;
    window.__svcCharts = window.__svcCharts || {};
    const mk = (id, cfg) => {
      const canvas = byId(id);
      if (!canvas) return;
      if (window.__svcCharts[id]) window.__svcCharts[id].destroy();
      window.__svcCharts[id] = new window.Chart(canvas, cfg);
    };

    const stMap = {};
    filtered.forEach(l => {
      const k = String(l['Inquiry Status'] || 'UNKNOWN').trim();
      stMap[k] = (stMap[k] || 0) + 1;
    });
    mk('cSvcStatus', {
      type: 'doughnut',
      data: { labels: Object.keys(stMap), datasets: [{ data: Object.values(stMap), backgroundColor: ['#f59e0b','#06b6d4','#10b981','#ef4444','#a855f7','#3b82f6'], borderWidth: 2, borderColor: 'transparent' }] },
      options: { cutout: '56%', responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 8, padding: 6, font: { size: 10 } } } } }
    });

    const typeMap = {};
    filtered.forEach(l => {
      const k = String(l['Capacity / Specs'] || '').split(' — ')[0].trim() || 'Service';
      typeMap[k] = (typeMap[k] || 0) + 1;
    });
    mk('cSvcType', {
      type: 'bar',
      data: { labels: Object.keys(typeMap), datasets: [{ label: 'Enquiries', data: Object.values(typeMap), backgroundColor: '#3b82f6', borderRadius: 6 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
    });

    const mMap = {};
    filtered.forEach(l => {
      const m = String(l.Date || '').slice(0, 7) || 'Unknown';
      mMap[m] = (mMap[m] || 0) + 1;
    });
    const months = Object.keys(mMap).sort().slice(-8);
    mk('cSvcMonthly', {
      type: 'line',
      data: { labels: months, datasets: [{ label: 'Service Enquiries', data: months.map(m => mMap[m]), borderColor: '#06b6d4', backgroundColor: 'rgba(6,182,212,.12)', fill: true, tension: 0.35, pointRadius: 4 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
    });
  }

  function render(){
    const body=$('tbody'), query=$('[type=search]').value.toLowerCase().trim();
    body.replaceChildren();
    const filtered=[];
    for(const lead of records){
      if(Object.entries(filters).some(([id,value])=>byId(id).value && byId(id).value!==value(lead))) continue;
      if(byId('fFrom').value && lead.Date<byId('fFrom').value || byId('fTo').value && lead.Date>byId('fTo').value) continue;
      const cells=['#'+lead.Sr,lead.Date?.split('-').reverse().join('-'),lead['Company Name'],lead['Capacity / Specs'],lead['Lead Owner'],lead['Inquiry Status'],lead['Quotation No']||'—'];
      if(!cells.join(' ').toLowerCase().includes(query)) continue;
      filtered.push(lead);
      const row=body.insertRow();
      for(const text of cells) row.insertCell().textContent=text||'—';
      const actions=row.insertCell();
      const sheetBtn=document.createElement('button');
      sheetBtn.type='button';sheetBtn.className='btn-sm';sheetBtn.textContent='📋 RFQ Sheet';
      sheetBtn.onclick=()=>openServiceRfqSheet(lead);
      actions.append(sheetBtn);
      const link=(label,href)=>{
        const a=document.createElement('a');a.href=href;a.textContent=label;a.className='btn-sm';a.target='_blank';a.rel='noopener';actions.append(a);
      };
      if(lead['Attachment File Name']) link('File','/api/leads/'+encodeURIComponent(lead.id||lead.Sr)+'/attachment?year='+encodeURIComponent(lead.FY));
      link('Prepare quotation','/api/erp/open?serviceLead='+encodeURIComponent(lead.id||lead.Sr)+'&quotationCategory=SERVICE');
    }
    updateServiceDashboard(filtered);
    const cards=$('#serviceCards');
    if(cards){
      cards.replaceChildren();
      if(!filtered.length){
        const empty=document.createElement('div');empty.style.cssText='grid-column:1/-1;padding:16px;color:var(--txt3);';
        empty.textContent=records.length?'No matching service enquiries.':'No service enquiries yet. Upload an RFQ or enter one manually.';
        cards.append(empty);
      } else {
        for(const lead of filtered){
          const parts=String(lead['Capacity / Specs']||'').split(' — ');
          const svcType=parts[0]||'Service', scope=parts.slice(1).join(' — ')||lead['Capacity / Specs']||'—';
          const card=document.createElement('div');
          card.style.cssText='border:1px solid var(--border);border-radius:10px;padding:14px;background:var(--s2);display:flex;flex-direction:column;gap:8px;';
          card.innerHTML=`
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <span style="font-family:var(--mono);font-size:11.5px;color:var(--txt3);font-weight:700;">SVC-RFQ #${escHtml(lead.Sr)} · ${escHtml(lead.Date?.split('-').reverse().join('-')||'')}</span>
              <span class="badge b-prog">${escHtml(lead['Inquiry Status']||'OPEN')}</span>
            </div>
            <div style="font-weight:800;font-size:14px;">${escHtml(lead['Company Name']||'—')}</div>
            <div style="font-size:12px;color:var(--txt3);">
              <strong style="color:var(--txt);">${escHtml(svcType)}</strong> · Owner: ${escHtml(lead['Lead Owner']||'—')}
              ${lead['Location']||lead['State']?` · ${escHtml([lead['Location'],lead['State']].filter(Boolean).join(', '))}`:''}
            </div>
            <div style="font-size:12px;white-space:pre-wrap;line-height:1.45;padding:8px;border-radius:6px;background:var(--s1);border:1px solid var(--border);">${escHtml(scope)}</div>
            <div style="font-size:11.5px;color:var(--txt3);">Contact: ${escHtml([lead['Contact Person'],lead['Phone'],lead['Email']].filter(Boolean).join(' · ')||'—')} | Quote: <strong>${escHtml(lead['Quotation No']||'Pending')}</strong></div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;padding-top:4px;"></div>`;
          const act=card.lastElementChild;
          const b1=document.createElement('button');b1.type='button';b1.className='btn-sm';b1.textContent='📋 RFQ Sheet';b1.onclick=()=>openServiceRfqSheet(lead);
          act.append(b1);
          if(lead['Attachment File Name']){
            const f=document.createElement('a');f.className='btn-sm';f.textContent='File';f.target='_blank';f.rel='noopener';
            f.href='/api/leads/'+encodeURIComponent(lead.id||lead.Sr)+'/attachment?year='+encodeURIComponent(lead.FY);
            act.append(f);
          }
          const q=document.createElement('a');q.className='btn-sm primary';q.textContent='Prepare quotation';q.target='_blank';q.rel='noopener';
          q.href='/api/erp/open?serviceLead='+encodeURIComponent(lead.id||lead.Sr)+'&quotationCategory=SERVICE';
          act.append(q);
          cards.append(card);
        }
      }
    }
    syncViewMode();
    if(!body.rows.length){
      const cell=body.insertRow().insertCell();cell.colSpan=8;cell.textContent=records.length?'No matching service enquiries.':'No service enquiries yet. Upload an RFQ or enter one manually.';
    }
  }
  const escHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let activeSheetLead=null;
  function openServiceRfqSheet(lead){
    activeSheetLead=lead;
    const parts=String(lead['Capacity / Specs']||'').split(' — ');
    const serviceType=parts[0]||'Service';
    const scope=parts.slice(1).join(' — ')||lead['Capacity / Specs']||'—';
    $('#serviceRfqSheetTitle').textContent=`Service RFQ Sheet — #${lead.Sr} (${lead['Company Name']||''})`;
    $('#serviceRfqSheetBody').innerHTML=`
      <style>#serviceRfqSheetBody table td{color:#0f172a !important;background:#ffffff !important;}</style>
      <div style="background:#fff;color:#0f172a;padding:18px;border-radius:10px;border:1px solid #cbd5e1;font-family:Arial,sans-serif;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:3px solid #b4232b;padding-bottom:10px;margin-bottom:12px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <img src="/shared/malgudi_logo.jpg" alt="Malgudi" style="width:46px;height:46px;object-fit:contain;border-radius:6px;">
            <div>
              <div style="font-weight:800;font-size:15px;letter-spacing:.03em;">MALGUDI CRANES &amp; EQUIPMENTS PVT. LTD.</div>
              <div style="font-size:11px;color:#475569;">Plot No. 238, Sector No. 7, PCNTDA, Bhosari, Pune – 411026</div>
            </div>
          </div>
          <div style="text-align:right;font-size:11.5px;">
            <div style="font-weight:800;color:#b4232b;">SERVICE RFQ SHEET</div>
            <div>Ref: <strong>SVC-RFQ #${escHtml(lead.Sr)}</strong></div>
            <div>Date: <strong>${escHtml(lead.Date||'—')}</strong></div>
          </div>
        </div>
        <div style="border:1px solid #cbd5e1;border-radius:6px;overflow:hidden;margin-bottom:12px;">
          <div style="background:#e2e8f0;padding:5px 10px;font-weight:700;font-size:11.5px;">CUSTOMER &amp; INQUIRY DETAILS</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;padding:10px;background:#f8fafc;font-size:12px;">
            <div><strong style="color:#475569;">Company Name:</strong> ${escHtml(String(lead['Company Name']||'—').toUpperCase())}</div>
            <div><strong style="color:#475569;">Contact Person:</strong> ${escHtml(lead['Contact Person']||'—')}</div>
            <div><strong style="color:#475569;">Phone / Email:</strong> ${escHtml([lead.Phone,lead.Email].filter(Boolean).join(' | ')||'—')}</div>
            <div><strong style="color:#475569;">Site Location:</strong> ${escHtml([lead.Location,lead.State].filter(Boolean).join(', ')||'—')}</div>
            <div><strong style="color:#475569;">Status / Owner:</strong> ${escHtml([lead['Inquiry Status'],lead['Lead Owner'],lead['Lead Source']].filter(Boolean).join(' · ')||'—')}</div>
            <div><strong style="color:#475569;">Quotation Ref:</strong> ${escHtml(lead['Quotation No']||'Pending')}</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead>
            <tr style="background:#dcfce7;color:#14532d;"><th colspan="3" style="border:1px solid #86efac;padding:6px 9px;text-align:left;">SERVICE REQUIREMENT &amp; TECHNICAL SCOPE</th></tr>
            <tr style="background:#f1f5f9;color:#0f172a;"><th style="border:1px solid #cbd5e1;padding:6px 8px;width:54px;">Sr. No.</th><th style="border:1px solid #cbd5e1;padding:6px 8px;width:28%;">Description</th><th style="border:1px solid #cbd5e1;padding:6px 8px;">Details</th></tr>
          </thead>
          <tbody>
            <tr><td style="border:1px solid #cbd5e1;padding:6px 8px;">1</td><td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:700;">Service Category</td><td style="border:1px solid #cbd5e1;padding:6px 8px;">${escHtml(serviceType)}</td></tr>
            <tr><td style="border:1px solid #cbd5e1;padding:6px 8px;">2</td><td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:700;">Scope of Service</td><td style="border:1px solid #cbd5e1;padding:6px 8px;white-space:pre-wrap;">${escHtml(scope)}</td></tr>
            <tr><td style="border:1px solid #cbd5e1;padding:6px 8px;">3</td><td style="border:1px solid #cbd5e1;padding:6px 8px;font-weight:700;">Attachment</td><td style="border:1px solid #cbd5e1;padding:6px 8px;">${escHtml(lead['Attachment File Name']||'None')}</td></tr>
          </tbody>
        </table>
      </div>`;
    $('#serviceRfqSheetDlg').showModal();
  }
  $('#serviceRfqClose').onclick=()=>$('#serviceRfqSheetDlg').close();
  $('#serviceRfqPrint').onclick=()=>{
    if(!activeSheetLead) return;
    const w=window.open('','_blank');
    if(!w) return alert('Allow pop-ups to print Service RFQ Sheet.');
    const parts=String(activeSheetLead['Capacity / Specs']||'').split(' — ');
    const st=parts[0]||'Service', sc=parts.slice(1).join(' — ')||activeSheetLead['Capacity / Specs']||'—';
    const logoUrl=location.origin+'/shared/malgudi_logo.jpg';
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Service RFQ #${escHtml(activeSheetLead.Sr)}</title><style>@page{size:A4;margin:14mm}body{font:10.5pt Arial,sans-serif;color:#0f172a;margin:0}.lh{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #b4232b;padding-bottom:10px;margin-bottom:14px}.lh-left{display:flex;align-items:center;gap:12px}.lh-left img{width:54px;height:54px;object-fit:contain}.lh-title{font-size:14pt;font-weight:800}.lh-sub{font-size:9pt;color:#475569}.lh-right{text-align:right;font-size:9.5pt}.lh-right strong.tag{color:#b4232b;font-size:11pt;display:block}.box{border:1px solid #cbd5e1;border-radius:6px;overflow:hidden;margin-bottom:14px}.box-h{background:#e2e8f0;padding:6px 10px;font-weight:700;font-size:9.5pt}.grid{display:grid;grid-template-columns:1fr 1fr;gap:7px 14px;padding:10px;background:#f8fafc;font-size:9.5pt}table{width:100%;border-collapse:collapse;font-size:9.5pt}th,td{border:1px solid #cbd5e1;padding:7px 9px;text-align:left;vertical-align:top}.sec-h th{background:#dcfce7;color:#14532d;border-color:#86efac;font-size:10pt}.col-h th{background:#f1f5f9}.foot{margin-top:26px;display:flex;justify-content:space-between;font-size:9.5pt;color:#475569}</style></head><body><div class="lh"><div class="lh-left"><img src="${logoUrl}" alt="Malgudi"><div><div class="lh-title">MALGUDI CRANES &amp; EQUIPMENTS PVT. LTD.</div><div class="lh-sub">Plot No. 238, Sector No. 7, PCNTDA, Bhosari, Pune – 411026</div></div></div><div class="lh-right"><strong class="tag">SERVICE RFQ SHEET</strong><div>Ref: <b>SVC-RFQ #${escHtml(activeSheetLead.Sr)}</b></div><div>Date: <b>${escHtml(activeSheetLead.Date||'—')}</b></div></div></div><div class="box"><div class="box-h">CUSTOMER &amp; INQUIRY DETAILS</div><div class="grid"><div><b>Company Name:</b> ${escHtml(String(activeSheetLead['Company Name']||'—').toUpperCase())}</div><div><b>Contact Person:</b> ${escHtml(activeSheetLead['Contact Person']||'—')}</div><div><b>Phone / Email:</b> ${escHtml([activeSheetLead.Phone,activeSheetLead.Email].filter(Boolean).join(' | ')||'—')}</div><div><b>Site Location:</b> ${escHtml([activeSheetLead.Location,activeSheetLead.State].filter(Boolean).join(', ')||'—')}</div><div><b>Status / Owner:</b> ${escHtml([activeSheetLead['Inquiry Status'],activeSheetLead['Lead Owner'],activeSheetLead['Lead Source']].filter(Boolean).join(' · ')||'—')}</div><div><b>Quotation Ref:</b> ${escHtml(activeSheetLead['Quotation No']||'Pending')}</div></div></div><table><thead><tr class="sec-h"><th colspan="3">SERVICE REQUIREMENT &amp; TECHNICAL SCOPE</th></tr><tr class="col-h"><th style="width:55px">Sr. No.</th><th style="width:28%">Description</th><th>Details</th></tr></thead><tbody><tr><td>1</td><td><b>Service Category</b></td><td>${escHtml(st)}</td></tr><tr><td>2</td><td><b>Scope of Service</b></td><td style="white-space:pre-wrap">${escHtml(sc)}</td></tr><tr><td>3</td><td><b>Attached Document</b></td><td>${escHtml(activeSheetLead['Attachment File Name']||'None')}</td></tr></tbody></table><div class="foot"><div>Prepared By: _____________________</div><div>Service Lead / Reviewed By: _____________________</div></div></body></html>`);
    w.document.close();
    setTimeout(()=>w.print(),250);
  };
  async function refresh(){
    try{
      const result=await request('leads?year=all&limit=100000');
      records=result.data.filter(l=>/^services?$/i.test(l['Product Type'])).sort((a,b)=>String(b.Date).localeCompare(String(a.Date))||b.Sr-a.Sr);
      fillFilters();render();
    }catch(error){message('Cannot load service enquiries. '+error.message)}
  }
  function open(){
    if(!form.hidden) return;
    form.reset();form.hidden=false;attachment=null;saved=null;message('');
    field('Date').value=new Date().toLocaleDateString('sv-SE');
    field('Lead Owner').value=getUser()==='services'?'SERVICES':getLoggedInLeadOwner()||getUser();
    save.disabled=false;save.textContent='Save service RFQ';
    for(const el of form.elements) el.disabled=false;
  }
  $('#serviceAdd').onclick=()=>{open();field('Company Name').focus()};
  $('#serviceUpload').onclick=()=>{open();file.click()};
  $('#serviceCancel').onclick=()=>{version++;form.hidden=true;message('')};
  $('#serviceViewToggle').onclick=()=>{oneShotMode=!oneShotMode;syncViewMode()};
  $('#serviceRefresh').onclick=refresh;
  $('[type=search]').oninput=render;
  file.onchange=async()=>{
    const token=++version, selected=file.files[0];
    attachment=null;save.disabled=false;
    if(!selected) return;
    save.disabled=true;message('Reading RFQ…');
    try{
      const dataUrl=await new Promise((resolve,reject)=>{
        const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('File read failed'));reader.readAsDataURL(selected);
      });
      if(token!==version) return;
      attachment={fileName:selected.name,dataUrl};
      if(saved){message('File ready for retry.');return}
      if(!/\.(pdf|txt)$/i.test(selected.name)){message('File ready to attach. Enter service details manually.');return}
      const {parsed={},text}=await request('rfq/upload-parse',attachment);
      if(token!==version) return;
      for(const key of ['Company Name','Contact Person','Phone','Email','Location','State','Date']){
        if(parsed[key] && (!field(key).value || key==='Date')) field(key).value=parsed[key];
      }
      if(!field('scope').value) field('scope').value=parsed['Capacity / Specs']||parsed.Remarks||'';
      message(text?'Review the customer and service scope before saving.':'File ready. Enter any missing details manually.');
    }catch(error){if(token===version)message(attachment?'File ready. Automatic extraction unavailable. Enter details manually.':error.message)}
    finally{if(token===version)save.disabled=!attachment}
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    if(save.disabled) return;
    const fields=Object.fromEntries(new FormData(form));
    if(!saved && !['scope','Company Name','Lead Owner'].every(key=>fields[key].trim())) return message('Enter a customer, service scope and lead owner.');
    save.disabled=true;$('#serviceCancel').disabled=true;file.disabled=true;
    try{
      if(!saved){
        const {document,scope,kind,...contact}=fields;
        const result=await request('leads',{...contact,'Product Type':'Service','Capacity / Specs':kind+' — '+scope.trim(),'Inquiry Status':'QUOTATION REQ.','Lead Source':'Service RFQ'});
        saved=result.lead;
      }
      if(attachment) await request('leads/'+encodeURIComponent(saved.id||saved.Sr)+'/attachment',{...attachment,year:saved.FY});
      form.hidden=true;byId('serviceReset').click();message('RFQ #'+saved.Sr+' saved. Select Prepare quotation to continue in ERP.');
      if(typeof window.showRfqStatusPopup==='function'){
        window.showRfqStatusPopup({
          title:'Service RFQ Saved [Sr #'+saved.Sr+']!',
          subtitle:'Saved into Service Lead Register & Service RFQ Sheet.',
          company:saved['Company Name']||'',
          product:'Service ('+(saved['Capacity / Specs']||'').split('—')[0].trim()+')',
          specs:saved['Capacity / Specs']||'',
          owner:saved['Lead Owner']||''
        });
      }
    }catch(error){
      if(saved){
        for(const el of form.elements) el.disabled=true;
        save.textContent='Retry attachment';
      }
      message((saved?'RFQ saved, file attachment failed. ':'')+error.message);
    }finally{file.disabled=false;save.disabled=false;$('#serviceCancel').disabled=false;await refresh()}
  };
  window.addEventListener('focus',()=>{if(form.hidden)refresh()});
  refresh();
})();