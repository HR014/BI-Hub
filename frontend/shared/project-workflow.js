const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const safeDate = value => value ? new Date(value).toLocaleString('en-IN') : '';
const asHours = ms => `${(ms / 3600000).toFixed(1)} h`;
const symbolPrice = /(?:[₹$€£]\s*[\d,.]+|\b(?:INR|USD|Rs\.?|EUR|GBP)\s*[\d,.]+|\b[\d,.]+\s*(?:INR|USD|rupees|dollars|crores?|lakhs?)\b)/gi;
const commercialLine = /\b(?:price|pricing|amount|payment|advance|invoice|commercial|currency|cost|value|GST|rupees|dollars)\b/i;
const removePrices = value => String(value ?? '').replace(symbolPrice, '…');
const kickoffNotes = notes => String(notes || '').split(/\r?\n/).filter(line => !commercialLine.test(line)).join('\n');
const reviewsByDesign = new Set(['ga_design', 'drawing_design']);

export async function mountProjectWorkflow(page) {
  const host = document.getElementById('projectWorkflow');
  if (!host) return;
  let requestedPanel = new URLSearchParams(location.search).get('panel') || 'specs';
  const canProject = page === 'projects';
  const categoryOptions = selected => Object.entries(window.HubProducts.groups).map(([group, values]) =>
    `<optgroup label="${escapeHtml(group)}">${values.map(value => `<option value="${escapeHtml(value)}" ${selected === value ? 'selected' : ''}>${escapeHtml(window.HubProducts.label(value))}</option>`).join('')}</optgroup>`
  ).join('');
  let projects = [];
  let view = 'Overview';
  let projectId = new URLSearchParams(location.search).get('workflow') || '';
  let selectedEquipment = '';
  let catalog;
  let busy = false;
  const views = ['Overview', 'Open', 'Closed', 'In Design', 'In Production', 'Bought-out'];
  const url = '/api/project-workflow';
  let unsavedChanges = false;

  const request = async (path, body) => {
    const response = await fetch(url + path, {
      headers: {'Content-Type': 'application/json'},
      ...(body ? {method: 'POST', body: JSON.stringify(body)} : {})
    });
    if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Workflow update is pending on the BI Hub server. Restart BI Hub and sign in again.');
    if (response.status === 401) {
      setStatus('Sign in to BI Hub to access project equipment and approvals.');
      const login = document.createElement('button');
      if (host.querySelector('[data-sign-in]')) throw new Error('Sign in to BI Hub to access project equipment and approvals.');
      login.dataset.signIn = '';
      login.className = 'btn-sm';
      login.textContent = 'Sign in';
      login.onclick = () => window.openAuthModal('login');
      statusEl()?.after(login);
      throw new Error('Sign in to BI Hub to access project equipment and approvals.');
    }
    const data = await response.json();
    if (!response.ok || (!data.project && !data.projects)) throw new Error(data.message || 'Workflow is unavailable.');
    return data;
  };

  const project = () => projects.find(item => item.id === projectId);
  const currentItem = () => project()?.equipment.find(item => item.id === selectedEquipment);
  const templateType = type => ['DGEOT', 'SGEOT'].includes(type) ? 'EOT Crane' : (/\bkbk\b|\blcs\b/i.test(String(type || '')) ? 'LCS' : type);
  const specRows = item => [
    {key: 'site', group: 'Handover', label: 'Shipping address / site'},
    {key: 'scope', group: 'Handover', label: 'Scope of supply and exclusions'},
    ...(catalog.templates[templateType(item.type)] || ['Capacity','Dimensions','Duty / application','Controls and supply','Installation requirements']
      .map((label, i) => ({key: String(i + 1), label, group: 'Specifications'})))
  ];
  const statusEl = () => host.querySelector('[data-workflow-status]');
  const setStatus = message => { if (statusEl()) statusEl().textContent = message; };

  function sheetDocument(title, entries, sections, options = {}) {
    const rows = pairs => pairs.map(([label,value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(removePrices(value))}</td></tr>`).join('');
    const letterhead = options.letterhead
      ? `<table class="letterhead"><tr><td class="letterhead-logo"><img src="${escapeHtml(options.letterhead.logo)}" alt="Malgudi Associates logo"></td><td class="letterhead-brand"><strong>MALGUDI ASSOCIATES</strong><span>Project Execution</span></td><td class="letterhead-meta"><strong>Minutes of Meeting</strong><span>Prepared: ${escapeHtml(options.letterhead.date)}</span></td></tr></table>`
      : '';
    return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${escapeHtml(title)}</title>
      <style>@page{size:A4;margin:16mm}body{font:11pt Arial,sans-serif;margin:24px;color:#172033}h1{font-size:21pt;margin:0 0 12px}h2{font-size:13pt;margin:18px 0 6px;color:#263448}table{border-collapse:collapse;width:100%;margin:8px 0 18px}tr{break-inside:avoid}th,td{border:1px solid #bec7d4;text-align:left;vertical-align:top;padding:7px;white-space:pre-wrap}th{width:30%;background:#eef2f8}.letterhead{margin:0 0 20px;border-bottom:3px solid #b4232b}.letterhead td{border:0;vertical-align:middle;padding:0 0 12px}.letterhead-logo{width:72px}.letterhead-logo img{width:58px;height:58px;object-fit:contain}.letterhead-brand strong{display:block;font-size:16pt;letter-spacing:.04em}.letterhead-brand span,.letterhead-meta span{display:block;margin-top:4px;color:#566174;font-size:9pt}.letterhead-meta{text-align:right}.letterhead-meta strong{font-size:11pt;color:#b4232b}</style>
      <body>${letterhead}<h1>${escapeHtml(title)}</h1>${options.heading ? `<h2>${escapeHtml(options.heading)}</h2>` : ''}<table>${rows(entries)}</table>${sections.map(([heading,pairs]) => `<h2>${escapeHtml(heading)}</h2><table>${rows(pairs)}</table>`).join('')}</body></html>`;
  }

  function printHtml(html) {
    const preview = window.open('', '_blank');
    if (!preview) { setStatus('Allow pop-ups to open the print preview.'); return; }
    preview.document.write(html);
    preview.document.close();
    preview.print();
  }

  function printSheet(title, entries, sections) {
    printHtml(sheetDocument(title, entries, sections));
  }

  function downloadHtml(title, html) {
    const blob = new Blob(['\ufeff', html], {type:'application/msword;charset=utf-8'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${title.replace(/[^a-z0-9_-]+/gi,'_')}.doc`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function downloadSheet(title, entries, sections) {
    downloadHtml(title, sheetDocument(title, entries, sections));
  }

  async function assetDataUrl(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error('The company letterhead logo could not be loaded.');
    const blob = await response.blob();
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('The company letterhead logo could not be read.'));
      reader.onerror = () => reject(reader.error || new Error('The company letterhead logo could not be read.'));
      reader.readAsDataURL(blob);
    });
  }

  function kickoffProjectDetails(p) {
    return [
      ['Project number',p.id],['Project',p.projectName],['Customer',p.clientName],['Product',p.productType],
      ['PO reference',p.poNo],['Quotation reference',p.quoteRef],['Project owner',p.projectOwner],
      ['Assigned team',p.assignedTeam],['Workflow phase',p.phase],['Start date',p.startDate],['Target delivery',p.expectedDelivery]
    ];
  }

  function kickoffSections(p) {
    const formatDate = value => value ? (window.fmtDateLabel?.(value) || value) : '';
    const equipment = (p.equipment || []).map(item => {
      const specs = Object.entries(item.fields || {})
        .filter(([key,value]) => String(value || '').trim() && !commercialLine.test(key) && !commercialLine.test(value))
        .map(([key,value]) => {
          const label = specRows(item).find(field => field.key === key)?.label || key;
          return `${label}: ${value}`;
        });
      return [item.number, [
        item.label,
        item.type,
        item.boughtOut ? 'Bought-out' : '',
        `Stage: ${item.stage}`,
        item.designer ? `Designer: ${item.designer}` : '',
        ...specs
      ].filter(Boolean).join('\n')];
    });
    return [
      ['Meeting', [
        ['Meeting date',formatDate(p.kickoff?.date)],
        ['Participants',p.kickoff?.participants],
        ['Discussion, decisions and actions',kickoffNotes(p.kickoff?.notes) || '—']
      ]],
      ['Equipment and technical scope',equipment.length ? equipment : [['Equipment','No equipment items recorded.']]]
    ];
  }

  async function kickoffDocument(p) {
    const logo = await assetDataUrl('shared/malgudi_logo.jpg');
    const preparedDate = new Intl.DateTimeFormat('en-IN', {day:'2-digit',month:'long',year:'numeric'}).format(new Date());
    return sheetDocument('Kickoff Meeting Minutes', kickoffProjectDetails(p), kickoffSections(p), {
      heading:'Project information',
      letterhead:{logo,date:preparedDate}
    });
  }

  function projectDetails(p) {
    return [['Project number',p.id],['Project',p.projectName],['Customer',p.clientName],
      ['PO reference',p.poNo],['Quotation reference',p.quoteRef],['Project owner',p.projectOwner || p.assignedTeam],
      ['Start',p.startDate],['Target delivery',p.expectedDelivery]];
  }

  function matchesView(p, selected) {
    if (selected === 'Overview') return true;
    if (selected === 'Closed') return Boolean(p.closedAt);
    if (p.closedAt) return false;
    if (selected === 'Open') return true;
    if (selected === 'In Production') return p.equipment.some(item => item.stage === 'production');
    if (selected === 'Bought-out') return p.boughtOut || p.equipment.some(item => item.boughtOut);
    return p.phase === selected;
  }

  function render() {
    const p = project();
    const equipment = currentItem();
    if (canProject) {
      host.dataset.panel = requestedPanel;
      const tabs = [['specs','Technical sheet'],['mom','Kickoff MoM'],['design','Design & approvals'],['discussion','Project notes']];
      host.innerHTML = `<div class="project-workflow-heading"><h2>${escapeHtml(projectId)} · Project workspace</h2><a class="btn-sm" href="projects.html?view=register">Back to tracker</a></div>
        <nav class="project-module-tabs" aria-label="Project workspace">${tabs.map(([key,label]) => `<button type="button" class="btn-sm" data-panel="${key}" aria-pressed="${requestedPanel === key}">${label}</button>`).join('')}</nav>
        <p role="status" data-workflow-status></p>${p ? renderProject(p,equipment) : ''}`;
      return;
    }
    const matching = projects.filter(item => matchesView(item, view));
    const list = matching.map(row => `<button type="button" class="btn-sm" data-project="${escapeHtml(row.id)}" aria-pressed="${row.id === projectId}"><strong>${escapeHtml(row.id)} · ${escapeHtml(row.projectName)}</strong><small>${escapeHtml(row.clientName)} · ${escapeHtml(row.phase)}</small></button>`).join('');
    host.innerHTML = `
      <div class="project-workflow-heading"><h2>${canProject ? 'Project Overview' : 'Design Work Queue'}</h2><button type="button" class="btn-sm" data-workflow="refresh">Refresh</button></div>
      <div class="project-workflow-tabs">${views.map(name => `<button type="button" class="btn-sm" data-view="${name}" aria-pressed="${view === name}">${name}${name === 'Overview' ? '' : ` <span>${projects.filter(item => matchesView(item,name)).length}</span>`}</button>`).join('')}</div>
      <p role="status" data-workflow-status></p>
      <div class="project-workflow-list">${list || '<p>No projects in this view.</p>'}</div>
      ${p ? renderProject(p, equipment) : ''}`;
  }

  function draftTemplate(type, boughtOut) {
    const rows = specRows({type});
    const matrix = catalog.matrix[templateType(type)] || [];
    return `${matrix.length ? `<details class="project-matrix"><summary>Execution checklist · ${matrix.length} checks</summary><div class="project-workflow-grid">${matrix.map(field => `<label class="workflow-checkbox"><input type="checkbox" disabled>${escapeHtml(field.label)}</label>`).join('')}</div></details>` : ''}<details open><summary>Fill technical sheet · ${escapeHtml(type)}</summary><div class="project-workflow-grid">
      ${rows.map((field,i) => `${!i || rows[i-1].group !== field.group ? `<h5 class="workflow-wide">${escapeHtml(field.group)}</h5>` : ''}<label>${escapeHtml(field.label)}<input data-spec-key="${escapeHtml(field.key)}"></label>`).join('')}
      </div></details>`;

  }

  function renderProject(p, item) {
    const inferred = window.HubProducts.normalize(p.projectName);
    const draftType = p.productType === 'EOT Crane' && ['SGEOT','DGEOT'].includes(inferred) ? inferred : p.productType;
    let sequence = p.equipment.length + 1;
    const nextNumber = () => p.id + '-' + String(sequence).padStart(2,'0');
    while (p.equipment.some(eq => eq.number.toLowerCase() === nextNumber().toLowerCase())) sequence++;
    const stageList = p.equipment.map(eq => `<option value="${escapeHtml(eq.id)}" ${eq.id === selectedEquipment ? 'selected' : ''}>${escapeHtml(eq.number)} · ${escapeHtml(eq.type)} · ${escapeHtml(eq.label)}</option>`).join('');
    const total = team => p.equipment.reduce((sum, eq) => sum + eq.minutes[team], 0);
    return `
      <section class="project-workflow-details">
        <div class="project-workflow-heading"><h3>${escapeHtml(p.projectName)}</h3></div>
        <p>${escapeHtml([p.clientName,p.assignedTeam,p.expectedDelivery && (window.fmtDateLabel?.(p.expectedDelivery) || p.expectedDelivery)].filter(Boolean).join(' · '))}</p>
        <p>${p.equipment.length} equipment · Projects ${total('projects')} min logged · Design ${total('design')} min logged</p>
        ${canProject ? `<div class="project-workflow-tabs"><button type="button" class="btn-sm" data-workflow="mom" ${p.kickoff ? '' : 'disabled'}>Print kickoff MoM</button><button type="button" class="btn-sm" data-workflow="momDownload" ${p.kickoff ? '' : 'disabled'}>Download MoM (.doc)</button></div>
          ${p.closedAt ? '' : `<details open class="project-workflow-section kickoff-form"><summary>Kickoff meeting</summary>
          <form class="project-workflow-grid" data-form="kickoff">
            <label>Meeting date<input type="date" name="date" required value="${escapeHtml(p.kickoff?.date || '')}"></label>
            <label>Participants<input name="participants" value="${escapeHtml(p.kickoff?.participants || '')}"></label>
            <label class="workflow-wide">Decisions and actions<textarea name="notes" placeholder="Record technical decisions, owners and due dates">${escapeHtml(p.kickoff?.notes || '')}</textarea></label>
            <button type="submit" class="btn-sm">Save kickoff minutes</button>
          </form></details>
          <details class="equipment-create" ${stageList ? '' : 'open'}><summary>${stageList ? 'Add another equipment sheet' : 'New equipment sheet'}</summary><form class="project-workflow-grid project-workflow-section" data-form="add">
            
            <label>Equipment number<input name="number" required maxlength="60" value="${escapeHtml(nextNumber())}"></label>
            <label>Equipment type<select name="type" required>${draftType === 'EOT Crane' ? '<option value="" disabled selected>Select EOT subtype</option>' : ''}${categoryOptions(draftType)}</select></label>
            <label class="workflow-checkbox"><input type="checkbox" name="boughtOut" ${p.boughtOut ? 'checked' : ''}> Bought-out equipment</label>
            <div class="project-template-preview" data-type="${escapeHtml(draftType)}">${draftTemplate(draftType,p.boughtOut)}</div>
            <button type="submit" class="btn-sm hub-primary" data-create-label>${p.boughtOut ? 'Save bought-out equipment' : 'Save equipment &amp; technical sheet'}</button>
          </form></details>`}` : ''}
        ${canProject ? `<div class="project-discussion"><h4>Project notes</h4><ul>${(p.discussion || []).map(entry => `<li><strong>${escapeHtml(entry.by)}</strong> · ${escapeHtml(safeDate(entry.at))}<p>${escapeHtml(entry.note)}</p></li>`).join('')}</ul>
          <form data-form="discussion" class="project-workflow-grid"><label>Team update<textarea name="note" required maxlength="2000"></textarea></label><button type="submit" class="btn-sm">Add note</button></form></div>` : ''}
        ${stageList ? `<label>Equipment<select data-equipment><option value="">Select equipment</option>${stageList}</select></label>` : ''}
        ${item?.boughtOut ? '<p class="purchase-info">Bought-out equipment goes directly to procurement. Its actions are in Design &amp; approvals.</p>' : ''}
        ${item ? renderEquipment(p,item) : ''}
      </section>`;
  }

  function renderEquipment(p, item) {
    const fields = specRows(item);
    const mayEditSheet = canProject && !p.closedAt &&
      (item.stage === 'specification' || (item.boughtOut && item.stage === 'procurement'));
    const actions = !p.closedAt && (canProject ? !reviewsByDesign.has(item.stage) : reviewsByDesign.has(item.stage)) ? item.actions : [];
    const prodRows = catalog.matrix[templateType(item.type)] || [];
    const downloads = item.files.map(file => `<li><button type="button" class="btn-sm" data-file="${escapeHtml(file.id)}">${escapeHtml(file.name)}</button> <small>${escapeHtml([file.by,safeDate(file.at),file.note].filter(Boolean).join(' · '))}</small></li>`).join('');
    const history = [...item.history].reverse().map(event => `<li><b>${escapeHtml(event.action)}</b> · ${escapeHtml(event.by)} · ${escapeHtml(safeDate(event.at))}${event.note ? `<div>${escapeHtml(event.note)}</div>` : ''}</li>`).join('');
    return `
      <div class="project-workflow-section">
        <h4>${escapeHtml(item.number)} · ${escapeHtml(item.label)}${item.boughtOut ? ' · Bought-out' : ''}</h4>
        ${item.designer ? `<p>Designer: ${escapeHtml(item.designer)}</p>` : ''}
        <p>Projects ${asHours(item.elapsed.projects)} elapsed · ${item.minutes.projects} min logged<br>Design ${asHours(item.elapsed.design)} elapsed · ${item.minutes.design} min logged${Number.isFinite(item.totalElapsed) ? `<br>Total turnaround ${asHours(item.totalElapsed)}` : ''}</p>
        ${prodRows.length ? `<details class="project-matrix"><summary>Execution checklist · ${prodRows.filter(field => item.production[field.key]?.done).length}/${prodRows.length} complete</summary>
           <div class="project-workflow-grid">${prodRows.map(field => `<label class="workflow-checkbox"><input type="checkbox" data-production="${escapeHtml(field.key)}" ${item.production[field.key]?.done ? 'checked' : ''} ${canProject && ['production','procurement'].includes(item.stage) && !p.closedAt ? '' : 'disabled'}>${escapeHtml(field.label)}${item.production[field.key]?.at ? ` · ${escapeHtml(safeDate(item.production[field.key].at))}` : ''}</label>`).join('')}</div>
        </details>` : ''}
        <details open class="technical-fields"><summary>${mayEditSheet ? 'Fill technical sheet' : 'View technical sheet'}</summary>
          <form class="project-workflow-grid" data-form="specs">
            ${mayEditSheet ? `<div class="workflow-wide technical-sheet-import"><label>Paste technical-sheet values<textarea data-spec-paste rows="4" placeholder="Paste label/value rows from ERP or Excel (for example: Capacity&#9;5 ton)"></textarea></label><div class="project-workflow-tabs"><button type="button" class="btn-sm" data-workflow="applyPastedSpecs">Apply pasted values</button><label class="btn-sm">Upload technical sheet<input type="file" name="sheetFile" accept=".pdf,.doc,.docx,.xls,.xlsx,.xlsm,.csv,.txt,.png,.jpg,.jpeg,.webp" hidden></label></div><small>Paste tab-separated columns or “Field: value” lines, then review and save.</small></div>` : ''}
            ${fields.map((field, i) => `${i === 0 || fields[i-1].group !== field.group ? `<h5 class="workflow-wide">${escapeHtml(field.group)}</h5>` : ''}<label>${escapeHtml(field.label)}<input name="${escapeHtml(field.key)}" value="${escapeHtml(item.fields[field.key] || '')}" ${mayEditSheet ? '' : 'readonly'}></label>`).join('')}
            ${mayEditSheet ? '<button class="btn-sm" type="submit">Save technical sheet</button>' : ''}
            <button class="btn-sm" type="button" data-workflow="specDownload">Download technical sheet (.doc)</button>
            <button class="btn-sm" type="button" data-workflow="specPrint">Print technical sheet</button>
          </form></details>
        ${actions.length || !p.closedAt ? `<form class="project-workflow-grid project-workflow-section" data-form="transition">
          <label class="workflow-wide">Change note or approval reference<textarea name="note" rows="2"></textarea></label>
          ${actions.includes('Assign to Design') || actions.includes('Send to Design') ? `<label>Assigned designer<input name="designer" maxlength="100" value="${escapeHtml(item.designer || '')}"></label>` : ''}
          <label>Attachment<input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.xlsx,.xls,.docx,.dwg,.dxf,.step,.stp,.zip"></label>
          <div class="project-workflow-tabs workflow-wide"><button type="submit" class="btn-sm" value="attachment">Attach file</button>
          ${actions.includes('Record sent to customer') ? '<button type="button" class="btn-sm" data-workflow="customerDraft">Draft customer approval email</button>' : ''}
          ${actions.map(action => `<button class="btn-sm" type="submit" value="${escapeHtml(action)}">${escapeHtml(action)}</button>`).join('')}</div>
        </form>` : ''}
        ${!p.closedAt ? `<form class="project-workflow-grid project-workflow-section" data-form="time">
          <label>Work time (minutes)<input name="minutes" type="number" min="1" max="1440" required></label>
          <label>Work note<input name="note"></label><button type="submit" class="btn-sm">Log time</button>
        </form>` : ''}
        ${downloads ? `<details open><summary>Attachments</summary><ul>${downloads}</ul></details>` : ''}
        ${item.time.length ? `<details><summary>Time log</summary><ul>${[...item.time].reverse().map(entry =>
          `<li>${escapeHtml([entry.team === 'design' ? 'Design' : 'Projects', `${entry.minutes} min`, entry.by, safeDate(entry.at), entry.note].filter(Boolean).join(' · '))}</li>`).join('')}</ul></details>` : ''}
        <details><summary>Approval history</summary><ol>${history}</ol></details>
      </div>`;
  }

  async function reload() {
    const {projects: updated} = await request('');
    projects = updated;
    render();
  }

  function applyPastedSpecs(form) {
    const pasted = form.querySelector('[data-spec-paste]')?.value.trim();
    if (!pasted) { setStatus('Paste technical-sheet values first.'); return; }
    const normalize = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
      .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    const inputs = [...form.querySelectorAll('[name]')].filter(input => input.type !== 'file');
    const lookup = new Map();
    for (const input of inputs) {
      lookup.set(normalize(input.name),input);
      lookup.set(normalize(input.closest('label')?.firstChild?.textContent),input);
    }
    let applied = 0;
    for (const line of pasted.split(/\r?\n/)) {
      const pair = line.includes('\t') ? line.split('\t') : line.match(/^(.+?)\s*[:=]\s*(.*)$/);
      if (!pair || pair.length < 2) continue;
      const input = lookup.get(normalize(pair[0]));
      const value = pair.slice(1).join('\t').trim();
      if (input && value) { input.value = value; applied++; }
    }
    if (applied) {
      unsavedChanges = true;
      setStatus(`${applied} technical-sheet value${applied === 1 ? '' : 's'} applied. Review and save the sheet.`);
    } else setStatus('No pasted field labels matched this product. Use “Field: value” lines or two-column rows.');
  }

  async function save(payload) {
    if (busy || !projectId) return;
    busy = true;
    setStatus('Saving…');
    try {
      const {draftFields, ...actionPayload} = payload;
      let {project: saved} = await request('/' + encodeURIComponent(projectId), actionPayload);
      let sheetError = '';
      if (payload.action === 'add' && draftFields && Object.values(draftFields).some(Boolean)) {
        const equipmentId = saved.equipment.at(-1).id;
        try {
          ({project:saved} = await request('/' + encodeURIComponent(projectId), {action:'specs',equipmentId,fields:draftFields}));
        } catch (error) { sheetError = error.message; }
      }
      projects = projects.map(p => p.id === saved.id ? saved : p);
      unsavedChanges = false;
      if (payload.action === 'add') selectedEquipment = saved.equipment.at(-1).id;
      render();
      if (payload.action === 'add') revealPanel();
      setStatus(payload.action === 'kickoff' ? 'Minutes saved. Select Print kickoff MoM to print or save a PDF.' : 'Saved.');
      if (sheetError) {
        const form = host.querySelector('[data-form="specs"]');
        for (const [key,value] of Object.entries(draftFields)) if (form?.elements.namedItem(key)) form.elements.namedItem(key).value = value;
        setStatus('Equipment created. Retry Save technical sheet. ' + sheetError);
      }
      document.dispatchEvent(new Event('project-workflow-updated'));
    } catch (error) {
      setStatus(error.message);
    } finally {
      busy = false;
    }
  }

  function selectProject(id) {
    projectId = id;
    selectedEquipment = project()?.equipment[0]?.id || '';
    host.hidden = false;
    render();
    revealPanel();
  }

  function revealPanel() {
    const formName = requestedPanel === 'discussion' ? 'discussion' : requestedPanel === 'mom' ? 'kickoff' : selectedEquipment ?
      (requestedPanel === 'design' ? 'transition' : 'specs') : 'add';
    const form = host.querySelector('[data-form="' + formName + '"]');
    const details = form?.closest('details');
    if (details) details.open = true;
    
    if (!canProject) (form || host).scrollIntoView({block:'start'});
  }

  if (canProject) document.addEventListener('show-project-workflow', event => {
    requestedPanel = event.detail.panel || '';
    const id = event.detail.id || event.detail;
    host.hidden = false;
    host.scrollIntoView({block:'start'});
    projectId = id;
    if (projects.some(p => p.id === id) && catalog) selectProject(id);
    else if (catalog) reload().then(() => selectProject(id)).catch(error => setStatus(error.message));
  });

  host.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.panel) {
      requestedPanel = button.dataset.panel;
      const url = new URL(location.href);
      url.searchParams.set('panel',requestedPanel);
      history.replaceState(null,'',url);
      host.dataset.panel = requestedPanel;
      revealPanel();
      host.querySelectorAll('[data-panel]').forEach(tab => tab.setAttribute('aria-pressed',String(tab.dataset.panel === requestedPanel)));
      return;
    }
    if (button.dataset.project) return selectProject(button.dataset.project);
    if (button.dataset.view) {
      view = button.dataset.view;
      if (project() && !matchesView(project(), view)) projectId = '';
      return render();
    }
    if (button.dataset.file) {
      const file = currentItem()?.files.find(entry => entry.id === button.dataset.file);
      if (!file) return;
      try {
        const path = `${url}/${encodeURIComponent(projectId)}/files/${encodeURIComponent(file.id)}`;
        const response = await fetch(path);
        if (!response.ok) throw new Error('Attachment could not be downloaded.');
        const objectUrl = URL.createObjectURL(await response.blob());
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      } catch (error) { setStatus(error.message); }
      return;
    }
    const action = button.dataset.workflow;
    if (action === 'refresh') return reload().catch(error => setStatus(error.message));
    if (action === 'applyPastedSpecs') return applyPastedSpecs(button.closest('form'));
    const p = project();
    if (!p) return;
    if (action === 'close' || action === 'reopen') return save({action});
    if (action === 'mom' || action === 'momDownload') {
      if (!p.kickoff) { setStatus('Save kickoff meeting details before creating the MoM.'); return; }
      try {
        const html = await kickoffDocument(p);
        if (action === 'mom') printHtml(html);
        else downloadHtml('Kickoff_Meeting_Minutes', html);
      } catch (error) {
        setStatus(error.message);
      }
      return;
    }
    const item = currentItem();
    if (action === 'customerDraft' && item) {
      const subject = `GA drawing approval — ${p.id} / ${item.number}`;
      const body = `Dear ${p.clientName || 'Customer'},\n\nPlease review the attached GA drawing for ${p.projectName}, equipment ${item.number}${p.poNo ? `, PO ${p.poNo}` : ''}. Kindly confirm your approval or share any required changes.\n\nRegards,\n${p.projectOwner || p.assignedTeam || 'Project Team'}`;
      const link = document.createElement('a');
      link.href = `mailto:${encodeURIComponent(p.customerEmail || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      link.click();
      setStatus('Attach the approved GA before sending the draft.');
    }
    if (['specPrint','specDownload'].includes(action) && item) {
      const inputs = new FormData(button.closest('form'));
      const title = `Technical_Specification_${item.number}`;
      const entries = [...projectDetails(p), ['Equipment',item.number], ['Type',item.type]];
      const sections = [['Technical specifications',specRows(item).map(field => [`${field.group} / ${field.label}`,inputs.get(field.key)])]];
      if (action === 'specDownload') downloadSheet(title, entries, sections);
      else printSheet('Technical Specification Sheet', entries, sections);
    }
  });

  host.addEventListener('change', event => {
    if (event.target.closest('form[data-form]')) unsavedChanges = true;
    if (event.target.matches('[data-form="add"] [name="type"],[data-form="add"] [name="boughtOut"]')) {
      const form = event.target.form;
      const preview = form.querySelector('.project-template-preview');
      const cache = form.templateDrafts ||= new Map();
      if (preview.querySelector('input')) cache.set(preview.dataset.type, [...preview.querySelectorAll('[data-spec-key]')].map(input => input.value));
      const type = form.elements.type.value;
      preview.innerHTML = draftTemplate(type,form.elements.boughtOut.checked);
      preview.dataset.type = type;
      preview.querySelectorAll('[data-spec-key]').forEach((input,i) => { input.value = (cache.get(type) || cache.get(templateType(type)))?.[i] || ''; });
      form.querySelector('[data-create-label]').textContent = form.elements.boughtOut.checked ? 'Save bought-out equipment' : 'Save equipment & technical sheet';
    } else if (event.target.matches('[data-equipment]')) {
      selectedEquipment = event.target.value;
      render();
    } else if (event.target.matches('[data-production]')) {
      const checkbox = event.target;
      const done = checkbox.checked;
      checkbox.checked = !done;
      save({ action:'production', equipmentId:selectedEquipment, key:checkbox.dataset.production, done });
    }
  });

  host.addEventListener('submit', async event => {
    const form = event.target;
    if (!form.dataset.form) return;
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(form);
    const action = form.dataset.form;
    const payload = { action, equipmentId:selectedEquipment };
    if (action === 'specs') {
      payload.fields = Object.fromEntries([...fields].filter(([key]) => key !== 'sheetFile'));
      const file = fields.get('sheetFile');
      if (file?.size) {
        if (file.size > 15 * 1024 * 1024) return setStatus('Choose a technical-sheet file under 15 MB.');
        try {
          payload.file = {name:file.name,data:await fileDataUrl(file)};
        } catch { return setStatus('The technical-sheet file could not be read.'); }
      }
    }
    else if (action === 'add') Object.assign(payload, {number:fields.get('number'), type:fields.get('type'), boughtOut:fields.has('boughtOut'),draftFields:Object.fromEntries([...form.querySelectorAll('[data-spec-key]')].map(input => [input.dataset.specKey,input.value]))});
    else if (action === 'kickoff' || action === 'time' || action === 'discussion') Object.assign(payload, Object.fromEntries(fields));
    else {
      payload.action = event.submitter?.value;
      if (!payload.action) return;
      payload.note = fields.get('note');
      payload.designer = fields.get('designer');
      const file = fields.get('file');
      if (file?.size) {
        if (file.size > 15 * 1024 * 1024) return setStatus('Choose a file under 15 MB.');
        try { payload.file = {name:file.name, data:await fileDataUrl(file)}; }
        catch { return setStatus('The attachment could not be read.'); }
      }
    }
    save(payload);
  });

  function fileDataUrl(file) {
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  host.addEventListener('input', event => {
    if (event.target.closest('form[data-form]')) unsavedChanges = true;
  });

  if (canProject) {
    const refreshVisibleWorkflow = () => {
      if (document.visibilityState !== 'visible' || unsavedChanges) return;
      reload().catch(error => setStatus(error.message));
    };
    window.setInterval(refreshVisibleWorkflow, 30000);
    document.addEventListener('visibilitychange', refreshVisibleWorkflow);
  }

  render();
  setStatus('Loading project workflow…');
  try {
    const response = await fetch('/shared/project-templates.json');
    if (!response.ok) throw new Error('Technical templates unavailable.');
    catalog = await response.json();
    await reload();
    if (project()) selectProject(projectId);
    else if (projectId) setStatus('Project unavailable. Return to the tracker and select a project.');
    if (canProject) document.addEventListener('project-list-updated', () => { if (!project()) reload().catch(() => {}); });
  } catch (error) {
    setStatus(error.message);
  }
}
