const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[ch]));
const endpoint = '/api/project-planning';

async function json(path, options) {
  const response = await fetch(path, options);
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Restart BI Hub and sign in again to use Project Planning.');
  }
  const data = await response.json();
  if (response.status === 401) {
    const login = document.querySelector('#projectPlanning [data-login]');
    if (login) login.hidden = false;
  }
  if (!response.ok) throw new Error(data.message || 'Project Planning could not load.');
  return data;
}

export async function mountProjectPlanning() {
  const root = document.getElementById('projectPlanning');
  let projects = [], rows = [], fields = {}, dates = [];
  root.innerHTML = `
    <div class="project-workflow-heading"><h2>Project Planning</h2><label class="btn-sm hub-primary">Import planning workbook<input type="file" accept=".xlsx,.xlsm,.xls" data-import hidden></label></div>
    <div class="project-workflow-tabs">
      <label>Search<input type="search" data-search placeholder="Customer, contractor, equipment"></label>
      <label>Planning tab<select data-sheet><option value="">All tabs</option></select></label>
      <label>Production status<select data-status><option value="">All statuses</option></select></label>
      <label>Dispatch from<input type="date" data-from></label>
      <label>Dispatch to<input type="date" data-to></label>
      <button type="button" class="btn-sm" data-reset>Reset</button>
    </div>
    <div class="project-workflow-tabs">
      <label><input type="checkbox" data-all> Select visible rows</label>
      <label>Update field<select data-field></select></label>
      <label>New value<input data-value></label>
      <button class="btn-sm" data-bulk="update" disabled>Update selected</button>
      <button class="btn-sm" data-bulk="delete" disabled>Delete selected</button>
    </div>
    <p role="status" data-message></p><button class="btn-sm" data-login hidden>Sign in to Projects</button>
    <div class="tbl-wrap"><table><thead><tr><th>Planning tab</th><th>Customer</th><th>Description</th><th>Project</th><th>Qty</th><th>Dispatch date</th><th>Planned finish</th><th>Status</th><th>Progress</th><th>Value (₹)</th><th>Action</th></tr></thead><tbody></tbody></table></div>
    <dialog class="hub-activity" aria-labelledby="planningRowTitle">
      <div class="project-workflow-heading"><h3 id="planningRowTitle">Edit planning row</h3><button type="button" class="btn-sm" data-close>Close</button></div>
      <form class="project-workflow-grid" data-edit></form>
    </dialog>`;
  const get = selector => root.querySelector(selector);
  const message = value => { get('[data-message]').textContent = value; };
  const amount = new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
  const formatDate = value => value ? window.fmtDateLabel(value) : '';

  function render() {
    const query = get('[data-search]').value.trim().toLowerCase();
    const filtered = rows.filter(row => {
      if (query && ![row.customer,row.contractor,row.description,row.projectId].join(' ').toLowerCase().includes(query)) return false;
      if (get('[data-sheet]').value && row.sheet !== get('[data-sheet]').value) return false;
      if (get('[data-status]').value && row.status !== get('[data-status]').value) return false;
      if (get('[data-from]').value && (!row.dispatchDate || row.dispatchDate < get('[data-from]').value)) return false;
      if (get('[data-to]').value && (!row.dispatchDate || row.dispatchDate > get('[data-to]').value)) return false;
      return true;
    });
    get('tbody').innerHTML = filtered.length ? filtered.map(row => `<tr>
      <td><label><input type="checkbox" data-select="${esc(row.id)}"> ${esc(row.sheet)}</label></td><td>${esc(row.customer)}</td><td>${esc(row.description)}</td><td>${esc(row.projectId)}</td>
      <td class="hub-number">${esc(row.quantity)}</td><td>${esc(formatDate(row.dispatchDate))}</td><td>${esc(formatDate(row.plannedCompletion))}</td>
      <td>${esc(row.status)}</td><td>${esc(row.progress)}</td><td class="hub-number">${row.amount === '' ? '' : amount.format(row.amount)}</td>
      <td><button class="btn-sm" type="button" data-row="${esc(row.id)}">Edit</button></td></tr>`).join('')
      : '<tr><td colspan="11">No planning rows match the filters.</td></tr>';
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
    get('#planningRowTitle').textContent = row.customer || 'Edit planning row';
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
