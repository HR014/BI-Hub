const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[ch]));
const endpoint = '/api/project-planning';

const LIFECYCLE_STAGES = [
  { key: 'momStatus', label: 'MOM' },
  { key: 'drawing', label: 'Design' },
  { key: 'material', label: 'Material' },
  { key: 'fabrication', label: 'Fab' },
  { key: 'machining', label: 'Machining' },
  { key: 'assembly', label: 'Assembly' },
  { key: 'electrical', label: 'Electrical' },
  { key: 'painting', label: 'Painting' },
  { key: 'qc', label: 'QC' },
  { key: 'readiness', label: 'Dispatch' },
  { key: 'installation', label: 'Install' },
  { key: 'commissioning', label: 'Handover' }
];

const STAGE_DONE_RE = /^(done|complete|completed|ok|yes|ready|dispatched|approved|closed|100%?)$/i;
const STAGE_WIP_RE = /^(in\s*progress|wip|started|partial|ongoing|pending\s*approval)$/i;

function computeStageProgress(row) {
  const explicit = parseFloat(String(row.progress ?? '').replace('%', '').trim());
  if (Number.isFinite(explicit) && explicit > 0) return Math.min(100, Math.max(0, Math.round(explicit)));
  let score = 0;
  for (const st of LIFECYCLE_STAGES) {
    const val = String(row[st.key] || '').trim();
    if (STAGE_DONE_RE.test(val)) score += 1;
    else if (STAGE_WIP_RE.test(val)) score += 0.5;
  }
  if (score === 0 && /done|complete|dispatch|deliver|commission/i.test(String(row.status || ''))) return 100;
  return Math.round((score / LIFECYCLE_STAGES.length) * 100);
}

function stageBadgeHtml(row) {
  const pills = [
    { label: 'MOM', val: row.momStatus },
    { label: 'DWG', val: row.drawing },
    { label: 'MTL', val: row.material },
    { label: 'FAB', val: row.fabrication },
    { label: 'QC', val: row.qc },
    { label: 'DSP', val: row.readiness || row.actualDispatch },
    { label: 'COM', val: row.commissioning || row.installation }
  ];
  return `<div style="display:flex;flex-wrap:wrap;gap:3px;min-width:170px;">${pills.map(p => {
    const v = String(p.val || '').trim();
    const isDone = STAGE_DONE_RE.test(v) || (p.label === 'DSP' && /^\d{4}-\d{2}-\d{2}$/.test(v));
    const isWip = STAGE_WIP_RE.test(v);
    const bg = isDone ? 'rgba(16,185,129,.18)' : isWip ? 'rgba(245,158,11,.18)' : 'rgba(148,163,184,.12)';
    const fg = isDone ? '#10b981' : isWip ? '#f59e0b' : 'var(--txt3)';
    const br = isDone ? 'rgba(16,185,129,.4)' : isWip ? 'rgba(245,158,11,.4)' : 'var(--bdr)';
    return `<span title="${esc(p.label)}: ${esc(v || 'Pending')}" style="font-size:.62rem;font-weight:700;padding:1px 5px;border-radius:4px;background:${bg};color:${fg};border:1px solid ${br};">${p.label}</span>`;
  }).join('')}</div>`;
}

async function json(path, options) {
  const response = await fetch(path, options);
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Restart BI Hub and sign in again to use Project Planning.');
  }
  const data = await response.json();
  if (response.status === 401) {
    const hasAccess = typeof window.getAllowedPages === 'function' && window.getAllowedPages().includes('projects');
    const login = document.querySelector('#projectPlanning [data-login]');
    if (login && !hasAccess) login.hidden = false;
  }
  if (!response.ok) throw new Error(data.message || 'Project Planning could not load.');
  return data;
}

export async function mountProjectPlanning() {
  const root = document.getElementById('projectPlanning');
  let projects = [], rows = [], fields = {}, dates = [];
  const charts = { stage: null, status: null, monthly: null };

  root.innerHTML = `
    <div class="project-workflow-heading">
      <div>
        <h2 style="margin:0;">Project Planning — MOM to Handover &amp; Commissioning</h2>
        <div style="font-size:.76rem;color:var(--txt3);margin-top:2px;">End-to-end production, QC, dispatch &amp; site commissioning tracker</div>
      </div>
      <label class="btn-sm hub-primary">📥 Import planning workbook<input type="file" accept=".xlsx,.xlsm,.xls" data-import hidden></label>
    </div>

    <div class="kpi-grid" id="planKpis" style="margin:12px 0;">
      <div class="kpi-card" style="--kc:#3b82f6"><div class="kpi-ico">📋</div><div class="kpi-meta"><div class="kpi-lbl">Total Planned</div><div class="kpi-sub">Active order rows</div></div><div class="kpi-val" id="pkTotal">0</div></div>
      <div class="kpi-card" style="--kc:#28755c"><div class="kpi-ico">💰</div><div class="kpi-meta"><div class="kpi-lbl">Order Value</div><div class="kpi-sub">Filtered total (₹)</div></div><div class="kpi-val" id="pkValue">₹0</div></div>
      <div class="kpi-card" style="--kc:#f59e0b"><div class="kpi-ico">⚙️</div><div class="kpi-meta"><div class="kpi-lbl">In Production</div><div class="kpi-sub">Design / Fab / WIP</div></div><div class="kpi-val" id="pkWip">0</div></div>
      <div class="kpi-card" style="--kc:#8b5cf6"><div class="kpi-ico">🚚</div><div class="kpi-meta"><div class="kpi-lbl">Dispatch Ready</div><div class="kpi-sub">QC / Dispatched</div></div><div class="kpi-val" id="pkReady">0</div></div>
      <div class="kpi-card" style="--kc:#10b981"><div class="kpi-ico">🏁</div><div class="kpi-meta"><div class="kpi-lbl">Commissioned</div><div class="kpi-sub">Handed over</div></div><div class="kpi-val" id="pkDone">0</div></div>
      <div class="kpi-card" style="--kc:#ef4444"><div class="kpi-ico">⚠️</div><div class="kpi-meta"><div class="kpi-lbl">Delayed / Issues</div><div class="kpi-sub">Past dispatch or issue</div></div><div class="kpi-val" id="pkDelayed">0</div></div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin-bottom:14px;">
      <div class="card"><div class="card-hdr"><div class="card-title">Lifecycle Stage Completion</div><div class="card-sub">MOM → Design → Fab → QC → Dispatch → Handover</div></div><div class="chart-box h240"><canvas id="cPlanStages"></canvas></div></div>
      <div class="card"><div class="card-hdr"><div class="card-title">Production Status Mix</div><div class="card-sub">Live status breakdown</div></div><div class="chart-box h240"><canvas id="cPlanStatus"></canvas></div></div>
      <div class="card"><div class="card-hdr"><div class="card-title">Monthly Dispatch Schedule</div><div class="card-sub">Planned vs actual dispatch count</div></div><div class="chart-box h240"><canvas id="cPlanMonthly"></canvas></div></div>
    </div>

    <div class="project-workflow-tabs">
      <label>Search<input type="search" data-search autocomplete="new-password" data-lpignore="true" readonly onfocus="this.removeAttribute('readonly')" name="planning_search_q" placeholder="Customer, contractor, equipment"></label>
      <label>Planning tab<select data-sheet><option value="">All tabs</option></select></label>
      <label>Production status<select data-status><option value="">All statuses</option></select></label>
      <label>Dispatch from<input type="date" data-from></label>
      <label>Dispatch to<input type="date" data-to></label>
      <button type="button" class="btn-sm" data-reset>↺ Reset</button>
    </div>
    <div class="project-workflow-tabs">
      <label><input type="checkbox" data-all> Select visible rows</label>
      <label>Update field<select data-field></select></label>
      <label>New value<input data-value autocomplete="new-password" data-lpignore="true" readonly onfocus="this.removeAttribute('readonly')" name="planning_bulk_val" placeholder="Enter value to apply"></label>
      <button class="btn-sm" data-bulk="update" disabled>Update selected</button>
      <button class="btn-sm" data-bulk="delete" disabled>Delete selected</button>
    </div>
    <p role="status" data-message style="font-size:.8rem;color:var(--txt3);margin:6px 0;"></p>
    <button class="btn-sm hub-primary" data-login hidden style="margin-bottom:10px;">🔒 Sign in to Projects</button>
    <div class="tbl-wrap"><table><thead><tr><th>Planning tab</th><th>Customer</th><th>Description</th><th>Project</th><th>Qty</th><th>Dispatch date</th><th>Planned finish</th><th>Status</th><th>MOM → Handover</th><th>Progress</th><th>Value (₹)</th><th>Action</th></tr></thead><tbody></tbody></table></div>
    <dialog class="hub-activity" aria-labelledby="planningRowTitle">
      <div class="project-workflow-heading"><h3 id="planningRowTitle">Edit planning row</h3><button type="button" class="btn-sm" data-close>Close</button></div>
      <form class="project-workflow-grid" data-edit></form>
    </dialog>`;

  const get = selector => root.querySelector(selector);
  const message = value => { get('[data-message]').textContent = value; };
  const amount = new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
  const formatDate = value => value ? (window.fmtDateLabel ? window.fmtDateLabel(value) : value) : '—';
  const fmtVal = v => {
    const n = Number(v || 0);
    if (n >= 1e7) return '₹' + (n / 1e7).toFixed(2) + ' Cr';
    if (n >= 1e5) return '₹' + (n / 1e5).toFixed(2) + ' L';
    return '₹' + n.toLocaleString('en-IN');
  };

  function updateCharts(filtered) {
    const today = new Date().toISOString().slice(0, 10);
    const totalVal = filtered.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    const wipCount = filtered.filter(r => {
      const st = String(r.status || '').toLowerCase();
      return st.includes('progress') || st.includes('wip') || st.includes('fab') || st.includes('design') || (!st && computeStageProgress(r) > 0 && computeStageProgress(r) < 100);
    }).length;
    const readyCount = filtered.filter(r => /ready|qc|dispatch/i.test(String(r.status || '') + ' ' + String(r.readiness || ''))).length;
    const doneCount = filtered.filter(r => /commission|handover|deliver|complete/i.test(String(r.status || '') + ' ' + String(r.commissioning || '')) || computeStageProgress(r) === 100).length;
    const delayedCount = filtered.filter(r => (r.issue && String(r.issue).trim()) || (r.dispatchDate && r.dispatchDate < today && !/deliver|dispatch|complete|commission/i.test(String(r.status || '')))).length;

    get('#pkTotal').textContent = filtered.length;
    get('#pkValue').textContent = fmtVal(totalVal);
    get('#pkWip').textContent = wipCount;
    get('#pkReady').textContent = readyCount;
    get('#pkDone').textContent = doneCount;
    get('#pkDelayed').textContent = delayedCount;

    if (typeof window.Chart !== 'function') return;

    const stageLabels = LIFECYCLE_STAGES.map(s => s.label);
    const stageCounts = LIFECYCLE_STAGES.map(s => filtered.filter(r => STAGE_DONE_RE.test(String(r[s.key] || '').trim())).length);
    if (charts.stage) charts.stage.destroy();
    charts.stage = new window.Chart(get('#cPlanStages'), {
      type: 'bar',
      data: { labels: stageLabels, datasets: [{ label: 'Completed Rows', data: stageCounts, backgroundColor: '#3b82f6', borderRadius: 4 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
    });

    const statusMap = {};
    for (const r of filtered) {
      const key = String(r.status || '').trim() || (computeStageProgress(r) === 100 ? 'Completed' : 'Planned / Pending');
      statusMap[key] = (statusMap[key] || 0) + 1;
    }
    if (charts.status) charts.status.destroy();
    charts.status = new window.Chart(get('#cPlanStatus'), {
      type: 'doughnut',
      data: {
        labels: Object.keys(statusMap),
        datasets: [{ data: Object.values(statusMap), backgroundColor: ['#3b82f6','#f59e0b','#10b981','#8b5cf6','#ef4444','#06b6d4','#64748b'] }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } } }
    });

    const monthMap = {};
    for (const r of filtered) {
      const m = (r.dispatchDate || r.plannedCompletion || '').slice(0, 7) || (r.sheet || 'Unscheduled');
      if (!monthMap[m]) monthMap[m] = { planned: 0, actual: 0 };
      monthMap[m].planned += 1;
      if (r.actualDispatch || r.actualCompletion) monthMap[m].actual += 1;
    }
    const months = Object.keys(monthMap).sort().slice(-8);
    if (charts.monthly) charts.monthly.destroy();
    charts.monthly = new window.Chart(get('#cPlanMonthly'), {
      type: 'bar',
      data: {
        labels: months,
        datasets: [
          { label: 'Planned', data: months.map(m => monthMap[m].planned), backgroundColor: 'rgba(59,130,246,.75)', borderRadius: 4 },
          { label: 'Dispatched / Done', data: months.map(m => monthMap[m].actual), backgroundColor: 'rgba(16,185,129,.8)', borderRadius: 4 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
    });
  }

  function render() {
    const query = get('[data-search]').value.trim().toLowerCase();
    const filtered = rows.filter(row => {
      if (query && ![row.customer,row.contractor,row.description,row.projectId,row.status,row.issue].join(' ').toLowerCase().includes(query)) return false;
      if (get('[data-sheet]').value && row.sheet !== get('[data-sheet]').value) return false;
      if (get('[data-status]').value && row.status !== get('[data-status]').value) return false;
      if (get('[data-from]').value && (!row.dispatchDate || row.dispatchDate < get('[data-from]').value)) return false;
      if (get('[data-to]').value && (!row.dispatchDate || row.dispatchDate > get('[data-to]').value)) return false;
      return true;
    });
    updateCharts(filtered);
    get('tbody').innerHTML = filtered.length ? filtered.map(row => {
      const pct = computeStageProgress(row);
      const pctColor = pct >= 80 ? '#10b981' : pct >= 40 ? '#f59e0b' : '#3b82f6';
      return `<tr>
      <td><label><input type="checkbox" data-select="${esc(row.id)}"> ${esc(row.sheet)}</label></td>
      <td><strong>${esc(row.customer)}</strong>${row.contractor ? `<div style="font-size:.7rem;color:var(--txt3);">${esc(row.contractor)}</div>` : ''}</td>
      <td>${esc(row.description)}${row.issue ? `<div style="font-size:.7rem;color:#ef4444;">⚠ ${esc(row.issue)}</div>` : ''}</td>
      <td>${esc(row.projectId || '—')}</td>
      <td class="hub-number">${esc(row.quantity || '—')}</td>
      <td>${esc(formatDate(row.dispatchDate))}</td>
      <td>${esc(formatDate(row.plannedCompletion))}</td>
      <td><span class="badge b-prog">${esc(row.status || 'Planned')}</span></td>
      <td>${stageBadgeHtml(row)}</td>
      <td style="min-width:90px;"><div style="display:flex;align-items:center;gap:6px;"><div style="flex:1;height:6px;background:var(--s2);border-radius:99px;overflow:hidden;"><div style="width:${pct}%;height:100%;background:${pctColor};"></div></div><span style="font-size:.72rem;font-weight:700;">${pct}%</span></div></td>
      <td class="hub-number">${row.amount === '' || row.amount == null || !Number.isFinite(Number(row.amount)) ? '—' : amount.format(Number(row.amount))}</td>
      <td><button class="btn-sm" type="button" data-row="${esc(row.id)}">Edit</button></td></tr>`;
    }).join('')
      : '<tr><td colspan="12">No planning rows match the filters.</td></tr>';
    syncSelection();
    message(`${filtered.length} planning rows`);
  }

  function syncSelection() {
    const choices = [...root.querySelectorAll('[data-select]')];
    const count = choices.filter(input => input.checked).length;
    get('[data-all]').checked = count > 0 && count === choices.length;
    get('[data-all]').indeterminate = count > 0 && count < choices.length;
    root.querySelectorAll('[data-bulk]').forEach(button => { button.disabled = !count; });
  }
  root.addEventListener('change', event => {
    if (event.target.matches('[data-all]')) root.querySelectorAll('[data-select]').forEach(input => { input.checked = event.target.checked; });
    if (event.target.matches('[data-select],[data-all]')) syncSelection();
    if (event.target.matches('[data-field]')) {
      const field = event.target.value;
      const input = get('[data-value]');
      input.value = '';
      input.type = dates.includes(field) ? 'date' : ['quantity','amount'].includes(field) ? 'number' : 'text';
    }
  });
  root.addEventListener('click', async event => {
    const button = event.target.closest('[data-bulk]');
    if (!button) return;
    const ids = [...root.querySelectorAll('[data-select]:checked')].map(input => input.dataset.select);
    const action = button.dataset.bulk;
    const key = get('[data-field]').value;
    const value = get('[data-value]').value.trim();
    if (!ids.length) return;
    const question = action === 'delete' ? 'Delete ' + ids.length + ' planning rows?' :
      'Set ' + fields[key] + ' to ' + (value || '(blank)') + ' for ' + ids.length + ' planning rows?';
    if (!window.confirm(question)) return;
    button.disabled = true;
    try {
      await json(endpoint+'/bulk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids,action,changes:{[key]:value}})});
      await refresh();
      message(ids.length + (action === 'delete' ? ' planning rows deleted.' : ' planning rows updated.'));
    } catch (error) { message(error.message); syncSelection(); }
  });

  async function refresh() {
    const [sheet, register] = await Promise.all([json(endpoint),json('/api/projects')]);
    ({rows,fields,dates} = sheet);
    projects = register.items || [];
    const login = get('[data-login]');
    if (login) login.hidden = true;
    if (!get('[data-field]').length) {
      for (const [key,label] of Object.entries(fields)) get('[data-field]').add(new Option(label,key));
      get('[data-field]').value = 'status';
    }
    for (const [key,selector] of [['sheet','[data-sheet]'],['status','[data-status]']]) {
      const select = get(selector);
      const selected = select.value;
      select.length = 1;
      for (const value of [...new Set(rows.map(row => row[key]).filter(Boolean))].sort()) select.add(new Option(value,value));
      select.value = selected;
    }
    render();
  }

  function edit(row) {
    const form = get('[data-edit]');
    form.dataset.row = row.id;
    get('#planningRowTitle').textContent = (row.customer || 'Edit planning row') + (row.description ? ' — ' + row.description : '');
    form.innerHTML = `<label>Link to project<select name="projectId"><option value="">Unlinked</option>
      ${projects.map(p => `<option value="${esc(p.id)}" ${p.id === row.projectId ? 'selected' : ''}>${esc(p.id)} · ${esc(p.projectName)}</option>`).join('')}</select></label>
      ${Object.entries(fields).map(([key,label]) => {
        const type = dates.includes(key) ? 'date' : ['amount','quantity'].includes(key) ? 'number' : 'text';
        return `<label>${esc(label.toLowerCase().replace(/^./,letter=>letter.toUpperCase()))}<input name="${key}" type="${type}" ${type==='number'?'step="any"':''} value="${esc(row[key])}"></label>`;
      }).join('')}<p class="workflow-wide" data-edit-message role="status"></p>
      <button type="submit" class="btn-sm hub-primary">Save planning row</button>`;
    get('dialog').showModal();
  }

  root.addEventListener('click', event => {
    if (event.target.matches('[data-login]')) window.openAuthModal('login');
    const rowId = event.target.closest('[data-row]')?.dataset.row;
    if (rowId) edit(rows.find(row => row.id === rowId));
    if (event.target.matches('[data-close]')) get('dialog').close();
    if (event.target.matches('[data-reset]')) {
      root.querySelectorAll('[data-search],[data-sheet],[data-status],[data-from],[data-to]').forEach(el => { el.value = ''; });
      render();
    }
  });
  root.addEventListener('input', event => {
    if (event.target.matches('[data-search],[data-sheet],[data-status],[data-from],[data-to]')) render();
  });
  get('[data-edit]').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('[type=submit]');
    submit.disabled = true;
    try {
      const {row} = await json(`${endpoint}/${encodeURIComponent(form.dataset.row)}`, {
        method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))
      });
      rows = rows.map(item => item.id === row.id ? row : item);
      get('dialog').close();
      await refresh();
    } catch (error) {
      form.querySelector('[data-edit-message]').textContent = error.message;
    } finally { submit.disabled = false; }
  });
  get('[data-import]').addEventListener('change', async event => {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { message('Choose a workbook under 15 MB.'); return; }
    input.disabled = true;
    message('Reading workbook…');
    try {
      const data = await new Promise((resolve,reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const result = await json(endpoint+'/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data})});
      await refresh();
      message(`${result.added} rows imported · ${result.skipped} existing rows kept`);
    } catch (error) { message(error.message); }
    finally { input.disabled = false; input.value = ''; }
  });
  try { await refresh(); } catch (error) { message(error.message); }
}
