/* Services → Spare Parts & Hoists: search the price list, collect parts, open the ERP quotation. */
(() => {
  const host = document.querySelector('#spareParts');
  if (!host || host.hidden) return;
  const LIMIT = 60;
  host.innerHTML = `<style>
  #spareParts .tbl-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  #spareParts h2{font-size:1rem;margin:0 auto 0 0}
  #spareParts :is(input,select){background:var(--s2);color:var(--txt);border:1px solid var(--border);padding:8px;border-radius:7px;font:inherit;font-size:13px;min-width:0}
  #spareParts .message{font-size:13px;padding:8px 16px}
  #spareParts img{width:64px;height:52px;object-fit:contain;background:#fff;border-radius:6px}
  #spareParts td{vertical-align:middle;white-space:normal}
  #spareParts td small{display:block;color:var(--txt3);max-width:420px}
  #spareParts .warn{color:#f59e0b}
  #spareParts td select{display:block;margin:2px 0;width:160px}
  #spareParts td:nth-child(2){min-width:220px}
  #spareParts td:last-child{white-space:nowrap}
  #spareParts .chip .btn-sm{padding:0 6px}
  #spareParts .basket{padding:12px 16px;border-top:1px solid var(--border);display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  #spareParts .basket[hidden]{display:none}
  #spareParts .chip{border:1px solid var(--border);border-radius:7px;padding:5px 8px;font-size:12px}
  #spareParts .primary{color:white;background:#ae2032;border-color:#ae2032;text-decoration:none}
  </style>
  <div class="tbl-top"><h2>Spare parts &amp; hoist prices</h2>
    <select aria-label="Spare parts or hoists" data-f="kind"><option value="spare">Spare parts</option><option value="hoist">Hoists</option></select>
    <select aria-label="Hoist model" data-f="model"></select>
    <input type="search" aria-label="Search parts" data-f="text" placeholder="Part name or number">
  </div>
  <div class="basket" hidden></div>
  <div class="message" role="status">Loading the price list…</div>
  <div class="tbl-wrap"><table><thead><tr><th>Photo</th><th>Part</th><th>Choices</th><th>Price before GST</th><th>Quantity</th></tr></thead><tbody></tbody></table></div>`;
  const $ = s => host.querySelector(s);
  const f = Object.fromEntries([...host.querySelectorAll('[data-f]')].map(el => [el.dataset.f, el]));
  const money = n => '₹' + Number(n).toLocaleString('en-IN');
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const squash = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  let items = [], leads = [], basket = [], priceDate = '';

  // Hoist photos for each mounting. Without this file, the website photo is shown.
  let hoistPhotos = {};
  const photoOf = (item, picks) => {
    const [main, byMounting = {}] = hoistPhotos[item.id] || [];
    const at = item.options.findIndex(([name]) => name === 'Type of Mounting');
    const file = (at >= 0 && byMounting[item.options[at][1][picks[at]][0]]) || main;
    return file ? `/shared/hoists/${file}` : item.photo;
  };

  const conflict = (item, picks) => {
    const chosen = Object.fromEntries(item.options.map(([name, values], i) => [name, values[picks[i]][0]]));
    return (item.blocked || []).find(([a, av, b, bv]) => chosen[a] === av && chosen[b] === bv);
  };
  const priceOf = (item, picks) => item.price + item.options.reduce((sum, [, values], i) => sum + values[picks[i]][1], 0);

  function renderBasket() {
    const box = $('.basket');
    box.hidden = !basket.length;
    if (!basket.length) return;
    box.replaceChildren(el('strong', { textContent: 'For quotation:' }));
    basket.forEach((line, i) => box.append(el('span', { className: 'chip' }, `${line.qty} × ${line.item.code || line.item.name} `,
      el('button', { className: 'btn-sm', type: 'button', textContent: '✕', ariaLabel: 'Remove ' + line.item.name, onclick: () => { basket.splice(i, 1); renderBasket(); } }))));
    const rfq = el('select', { ariaLabel: 'Service RFQ' }, new Option('New quotation (no RFQ)', ''));
    for (const lead of leads) rfq.add(new Option(`RFQ #${lead.Sr} ${lead['Company Name'] || ''}`, lead.id || lead.Sr));
    rfq.value = box.dataset.rfq || '';
    const go = el('a', { className: 'btn-sm primary', target: '_blank', rel: 'noopener', textContent: 'Prepare quotation in ERP' });
    const link = () => {
      box.dataset.rfq = rfq.value;
      const q = new URLSearchParams({ quotationCategory: 'SERVICE', spares: basket.map(l => [l.item.id, l.qty, l.picks.join('.')].join('*')).join(',') });
      if (rfq.value) q.set('serviceLead', rfq.value);
      go.href = '/api/erp/open?' + q;
    };
    rfq.onchange = link; link();
    box.append(rfq, go);
  }

  function row(item) {
    const picks = item.options.map(([, values]) => Math.max(0, values.findIndex(v => v[1] === 0)));
    const price = el('strong'), warn = el('small', { className: 'warn' });
    const qty = el('input', { type: 'number', min: 1, step: 1, value: 1, style: 'width:56px', ariaLabel: 'Quantity' });
    const add = el('button', { className: 'btn-sm', type: 'button', textContent: 'Add' });
    const photo = item.photo || hoistPhotos[item.id] ? el('img', { loading: 'lazy', alt: '' }) : '—';
    const update = () => {
      const src = photoOf(item, picks);
      if (src && photo.getAttribute('src') !== src) photo.src = src;
      const clash = conflict(item, picks);
      price.textContent = item.price ? money(priceOf(item, picks)) : 'On request';
      warn.textContent = clash ? `Not available together: ${clash[1]} and ${clash[3]}` : item.note;
      add.disabled = Boolean(clash);
    };
    const selects = item.options.map(([name, values], i) => {
      const s = el('select', { ariaLabel: name, title: name, onchange: () => { picks[i] = Number(s.value); update(); } });
      values.forEach(([label], k) => s.add(new Option(`${name}: ${label}`, k)));
      s.value = picks[i];
      return s;
    });
    add.onclick = () => {
      const count = Math.max(1, Math.round(Number(qty.value) || 1));
      const same = basket.find(l => l.item === item && l.picks.join() === picks.join());
      if (same) same.qty += count; else basket.push({ item, qty: count, picks: [...picks] });
      renderBasket();
      add.textContent = 'Added ✓'; setTimeout(() => { add.textContent = 'Add'; }, 1200);
    };
    update();
    return el('tr', {},
      el('td', {}, photo),
      el('td', {}, el('strong', { textContent: item.name }), el('small', { textContent: [item.code, item.hsn && 'HSN ' + item.hsn].filter(Boolean).join(' · ') }), el('small', { textContent: 'For ' + item.models.join(', ') }), el('small', { textContent: [item.info, item.stock, item.days && 'Delivery ' + item.days + ' days'].filter(Boolean).join(' · ') }), warn),
      el('td', {}, ...(selects.length ? selects : ['—'])), el('td', {}, price), el('td', {}, qty, ' ', add));
  }

  function fillModels() {
    const keep = f.model.value;
    f.model.replaceChildren(new Option('All models', ''));
    const groups = new Map();
    for (const item of items) if (item.kind === f.kind.value) for (const m of item.models) if (!groups.has(m)) groups.set(m, item.types[0]);
    for (const m of [...groups.keys()].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) f.model.add(new Option(m, m));
    f.model.value = keep;
    if (f.model.selectedIndex < 0) f.model.selectedIndex = 0;
  }

  function render() {
    const words = f.text.value.trim().split(/\s+/).map(squash).filter(Boolean);
    const found = items.filter(item => item.kind === f.kind.value && (!f.model.value || item.models.includes(f.model.value)) && words.every(w => item.search.includes(w)));
    $('tbody').replaceChildren(...found.slice(0, LIMIT).map(row));
    $('.message').textContent = !found.length ? 'No matching parts.' :
      `${found.length > LIMIT ? `First ${LIMIT} of ${found.length}` : found.length} found. Carl Stahl website prices of ${priceDate.split('-').reverse().join('-')}, without your margin. Confirm GST and freight terms.`;
  }

  f.kind.onchange = () => { fillModels(); render(); };
  f.model.onchange = render;
  let timer; f.text.oninput = () => { clearTimeout(timer); timer = setTimeout(render, 150); };
  const get = async url => {
    const res = await fetch('/api/' + url, { cache: 'no-store' }), json = await res.json();
    if (!res.ok || json.success === false) throw Error(json.error || 'Request failed');
    return json;
  };
  const photosReady = fetch('/shared/hoists/photos.json').then(res => res.ok ? res.json() : {}).then(map => { hoistPhotos = map; }).catch(() => {});
  get('price-catalog').then(async json => {
    await photosReady;
    priceDate = json.priceDate;
    items = json.items.map(item => ({ ...item, search: squash([item.id, item.code, item.name, item.models.join(' '), item.info].join(' ')) }));
    fillModels(); render();
  }).catch(err => { $('.message').textContent = err.message; });
  get('leads?year=all&limit=100000').then(json => {
    leads = (json.data || []).filter(l => /^services?$/i.test(l['Product Type'] || '') && !l['Quotation No']);
    renderBasket();
  }).catch(() => {}); // The price list still works without the RFQ list
})();
