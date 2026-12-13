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
    <input type="search" aria-label="Search service enquiries" placeholder="Customer, RFQ or scope">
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
      <label>Service type<select name="kind"><option>Service</option><option>Breakdown repair</option><option>Preventive maintenance</option><option>AMC</option><option>Inspection</option><option>Installation</option><option>Modernisation</option><option>Other service</option></select></label>
      <label style="grid-column:1/-1">Scope of service *<textarea name="scope" rows="3" required placeholder="Equipment, work required, site conditions and visit details"></textarea></label>
    </div>
    <p style="font-size:12px;margin:12px 0">Review extracted details before saving. The original file stays with this lead. Service quotations skip technical sheets.</p>
    <button class="btn-sm primary" type="submit">Save service RFQ</button>
    <button class="btn-sm" type="button" id="serviceCancel">Cancel</button>
  </form>
  <div class="message" role="status"></div>
  <div class="tbl-wrap"><table><thead><tr><th>RFQ</th><th>Date</th><th>Customer</th><th>Service requirement</th><th>Owner</th><th>Status</th><th>Quotation</th><th>Actions</th></tr></thead><tbody></tbody></table></div>`;
  const $=selector=>host.querySelector(selector);
  const form=$('form'), file=form.elements.namedItem('document'), save=$('[type=submit]');
  const field=name=>form.elements.namedItem(name);
  const message=text=>$('.message').textContent=text;
  let records=[], attachment, saved, version=0;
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
  function render(){
    const body=$('tbody'), query=$('[type=search]').value.toLowerCase().trim();
    body.replaceChildren();
    for(const lead of records){
      if(Object.entries(filters).some(([id,value])=>byId(id).value && byId(id).value!==value(lead))) continue;
      if(byId('fFrom').value && lead.Date<byId('fFrom').value || byId('fTo').value && lead.Date>byId('fTo').value) continue;
      const cells=['#'+lead.Sr,lead.Date?.split('-').reverse().join('-'),lead['Company Name'],lead['Capacity / Specs'],lead['Lead Owner'],lead['Inquiry Status'],lead['Quotation No']||'—'];
      if(!cells.join(' ').toLowerCase().includes(query)) continue;
      const row=body.insertRow();
      for(const text of cells) row.insertCell().textContent=text||'—';
      const actions=row.insertCell();
      const link=(label,href)=>{
        const a=document.createElement('a');a.href=href;a.textContent=label;a.className='btn-sm';a.target='_blank';a.rel='noopener';actions.append(a);
      };
      if(lead['Attachment File Name']) link('File','/api/leads/'+encodeURIComponent(lead.id||lead.Sr)+'/attachment?year='+encodeURIComponent(lead.FY));
      link('Prepare quotation','/api/erp/open?serviceLead='+encodeURIComponent(lead.id||lead.Sr));
    }
    if(!body.rows.length){
      const cell=body.insertRow().insertCell();cell.colSpan=8;cell.textContent=records.length?'No matching service enquiries.':'No service enquiries yet. Upload an RFQ or enter one manually.';
    }
  }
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