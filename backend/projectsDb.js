const fs = require('fs');
const path = require('path');
const { randomUUID } = require('node:crypto');
const workflow = require('./projectWorkflow');
const products = require('../frontend/shared/product-categories');

const PROJECTS_FILE = path.join(__dirname, 'data', 'projects.json');
const PROJ_ATTACH_DIR = path.join(__dirname, 'data', 'project_attachments');
const PROJECT_DISPATCH_LEAD_DAYS = 56;
if (!fs.existsSync(PROJ_ATTACH_DIR)) fs.mkdirSync(PROJ_ATTACH_DIR, { recursive: true });
const projectFileTypes = new Set(['.pdf','.png','.jpg','.jpeg','.webp','.xlsx','.xlsm','.xls','.doc','.docx','.csv','.txt','.dwg','.dxf','.step','.stp','.zip']);
const projectStatuses = new Set([
  'IN_DESIGN','DESIGN. GA DWG.','PROD. DWG PEND.','INTER. APPR. PEND','UNDER APPROVAL',
  'DESIGN ISSUE','IN_PURCHASE','IN_PRODUCTION','DETAILS PENDING','NO UPDATE','CUSTOMER DELAY',
  'ON HOLD','READY FOR DISPATCH','DISPATCHED','IN_SERVICE','COMPLETED','CRITICAL'
]);
const projectPriorities = new Set(['LOW','NORMAL','HIGH','URGENT']);
const projectStatusAliases = new Map([
  ['DESIGN PHASE','IN_DESIGN'],['IN PROGRESS','IN_PRODUCTION'],['DELAYED','CUSTOMER DELAY'],
  ['DELIVERED','COMPLETED']
]);

function invalidProjectInput(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

function normalizeExpectedDelivery(value) {
  const date = String(value || '').trim();
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00.000Z`) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw invalidProjectInput('Expected delivery date is required for every project.');
  }
  return date;
}

function normalizeOptionalProjectDate(value, label) {
  const date = String(value || '').trim();
  if (!date) return '';
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00.000Z`) : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw invalidProjectInput(`${label} must be a valid date.`);
  }
  return date;
}

function calculateDispatchDate(poDate) {
  const normalized = normalizeOptionalProjectDate(poDate, 'PO date');
  if (!normalized) return '';
  const dispatchDate = new Date(`${normalized}T00:00:00.000Z`);
  dispatchDate.setUTCDate(dispatchDate.getUTCDate() + PROJECT_DISPATCH_LEAD_DAYS);
  return dispatchDate.toISOString().slice(0, 10);
}

function normalizeDeliveryDateSource(value) {
  const source = String(value || 'MANUAL').trim().toUpperCase();
  if (source === 'AUTO' || source === 'MANUAL') return source;
  throw invalidProjectInput('Dispatch date source must be AUTO or MANUAL.');
}

function normalizeProjectStatus(value, current) {
  const status = String(value || '').trim();
  const normalized = projectStatusAliases.get(status.toUpperCase()) || status.toUpperCase();
  if (projectStatuses.has(normalized)) return normalized;
  if (status && status === current) return status;
  throw invalidProjectInput('Choose a valid project execution status.');
}

function normalizeProjectPriority(value) {
  const priority = String(value || 'NORMAL').trim().toUpperCase();
  if (!projectPriorities.has(priority)) throw invalidProjectInput('Choose a valid project priority.');
  return priority;
}

function normalizeClientName(value) {
  return String(value || '').trim().toUpperCase();
}

const DEFAULT_EXECUTION_ACTIVITIES = [
  { title: 'PO Review & Kickoff Handover (Sales → Engineering)', stage: 'Handover' },
  { title: 'GA Drawing & Structural Design Submission', stage: 'Design' },
  { title: 'Client Drawing Approval', stage: 'Design' },
  { title: 'Material Procurement (Steel, Hoist, Motors, Panels)', stage: 'Procurement' },
  { title: 'Girder & End-Carriage Fabrication', stage: 'Fabrication' },
  { title: 'Electrical Panel Assembly & Wiring', stage: 'Electrical' },
  { title: 'Shop Floor Trial, Load Test & QC Inspection', stage: 'QC & Testing' },
  { title: 'Dispatch, Packing & E-Way Bill', stage: 'Dispatch' },
  { title: 'Site Erection, Testing & Commissioning', stage: 'Site' },
  { title: 'Final Handover & Client Sign-Off', stage: 'Closure' }
];

function readProjects() {
  try {
    if (!fs.existsSync(PROJECTS_FILE)) return [];
    const raw = JSON.parse(fs.readFileSync(PROJECTS_FILE, 'utf8'));
    if (!Array.isArray(raw)) throw new Error('Invalid project format.');
    return raw;
  } catch (error) {
    throw new Error('Project storage could not be read.', { cause: error });
  }
}

function writeProjects(list) {
  const temporary = `${PROJECTS_FILE}.${randomUUID()}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(list, null, 2), 'utf8');
  try {
    fs.renameSync(temporary, PROJECTS_FILE);
  } catch (error) {
    fs.unlinkSync(temporary);
    throw error;
  }
}

function calcProgress(activities) {
  if (!Array.isArray(activities) || activities.length === 0) return 0;
  const done = activities.filter(a => String(a.status || '').toUpperCase() === 'DONE').length;
  return Math.round((done / activities.length) * 100);
}

function nextProjectCode(list) {
  let maxNum = 0;
  list.forEach(p => {
    const m = /^P-(\d+)$/i.exec(String(p.id || ''));
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  });
  return 'P-' + String(maxNum + 1).padStart(3, '0');
}

function listProjects(withValues = false) {
  return readProjects().map(project => {
    const row = legacyProject(project);
    if (withValues) row.recordedValueInr = project.projectValueInr ?? null;
    return row;
  });
}

function workflowProjectStatus(project) {
  const saved = project.workflow;
  if (!saved) return project.status;
  if (saved.closedAt) return 'COMPLETED';
  if (project.statusOverride) return project.statusOverride;
  const stages = (saved.equipment || []).map(item => item.stage);
  if (!stages.length) return project.status;
  if (stages.every(stage => stage === 'complete')) return 'READY FOR DISPATCH';
  if (stages.includes('production')) return 'IN_PRODUCTION';
  if (stages.some(stage => ['ga_review','ga_send','customer','drawing_review'].includes(stage))) return 'UNDER APPROVAL';
  if (stages.some(stage => ['ga_design','drawing_design'].includes(stage))) return 'IN_DESIGN';
  if (stages.includes('assign_drawing')) return 'PROD. DWG PEND.';
  if (stages.includes('procurement')) return 'IN_PURCHASE';
  return project.status;
}

function legacyProject({ workflow: savedWorkflow, projectValueInr, ...p }) {
  return {
    ...p,
    clientName: normalizeClientName(p.clientName),
    productType: products.normalize(p.productType),
    status: workflowProjectStatus({ ...p, workflow: savedWorkflow }),
    priority: projectPriorities.has(String(p.priority || '').toUpperCase()) ? String(p.priority).toUpperCase() : 'NORMAL',
    workflowDepartments: [...new Set((savedWorkflow?.equipment || []).map(item => ({
      specification:'Projects',ga_design:'Design',ga_review:'Projects',ga_send:'Projects',customer:'Customer',
      assign_drawing:'Projects',drawing_design:'Design',drawing_review:'Projects',production:'Production',
      procurement:'Purchase',complete:'Dispatch'
    })[item.stage]).filter(Boolean))],
    workflowPhase: savedWorkflow ? workflow.summary({ workflow: savedWorkflow }).phase : '',
    progress: calcProgress(p.activities)
  };
}

function createProject(payload = {}) {
  const poDate = normalizeOptionalProjectDate(payload.poDate, 'PO date');
  const requestedDeliverySource = normalizeDeliveryDateSource(
    payload.expectedDeliverySource || (payload.expectedDelivery ? 'MANUAL' : 'AUTO')
  );
  if (requestedDeliverySource === 'AUTO' && !poDate) {
    throw invalidProjectInput('Enter a PO date or provide an expected delivery date.');
  }
  const expectedDeliverySource = requestedDeliverySource;
  const expectedDelivery = normalizeExpectedDelivery(
    expectedDeliverySource === 'AUTO' ? calculateDispatchDate(poDate) : payload.expectedDelivery
  );
  const list = readProjects();
  if (payload.poDocId) {
    const existing = list.find(p => p.poDocId === payload.poDocId);
    if (existing) {
      return { existed: true, project: legacyProject(existing) };
    }
  }

  const id = nextProjectCode(list);
  const now = new Date().toISOString();
  const baseActs = Array.isArray(payload.activities) && payload.activities.length > 0
    ? payload.activities
    : DEFAULT_EXECUTION_ACTIVITIES;

  const activities = baseActs.map((a, idx) => ({
    id: `${id}-ACT-${idx + 1}`,
    title: String(a.title || '').trim() || `Activity ${idx + 1}`,
    stage: String(a.stage || 'Execution'),
    owner: String(a.owner || payload.assignedTeam || 'Project Team'),
    dueDate: String(a.dueDate || ''),
    status: String(a.status || (idx === 0 ? 'Done' : 'Pending')),
    remarks: String(a.remarks || ''),
    updatedAt: now
  }));

  const project = {
    id,
    poDocId: payload.poDocId || null,
    poNo: String(payload.poNo || '').trim(),
    quoteRef: String(payload.quoteRef || '').trim(),
    projectName: String(payload.projectName || 'New Crane / Engineering Project').trim(),
    clientName: normalizeClientName(payload.clientName),
    customerEmail: String(payload.customerEmail || '').trim(),
    productType: products.normalize(payload.productType || 'EOT Crane'),
    boughtOut: payload.boughtOut === true,
    state: String(payload.state || '').trim(),
    assignedTeam: String(payload.assignedTeam || 'Project Execution Team').trim(),
    projectOwner: String(payload.projectOwner || '').trim(),
    projectValueInr: normalizeProjectValue(payload.projectValueInr),
    assignedBy: String(payload.assignedBy || 'Sales Team').trim(),
    source: String(payload.source || (payload.poDocId ? 'Sales PO' : 'Direct')).trim(),
    startDate: String(payload.startDate || now.slice(0, 10)),
    poDate,
    expectedDelivery,
    expectedDeliverySource,
    status: normalizeProjectStatus(payload.status || 'IN_DESIGN'),
    priority: normalizeProjectPriority(payload.priority),
    notes: String(payload.notes || '').trim(),
    attachmentFile: null,
    attachmentName: null,
    activities,
    createdAt: now,
    updatedAt: now
  };
  project.progress = calcProgress(project.activities);

  list.unshift(project);
  writeProjects(list);
  return { existed: false, project };
}

function updateProject(id, patch = {}) {
  const list = readProjects();
  const idx = list.findIndex(p => p.id === id);
  if (idx === -1) return null;

  const poDate = normalizeOptionalProjectDate(
    Object.hasOwn(patch, 'poDate') ? patch.poDate : list[idx].poDate,
    'PO date'
  );
  let expectedDeliverySource = normalizeDeliveryDateSource(
    patch.expectedDeliverySource || list[idx].expectedDeliverySource || 'MANUAL'
  );
  if (expectedDeliverySource === 'AUTO' && !poDate) expectedDeliverySource = 'MANUAL';
  const deliveryValue = expectedDeliverySource === 'AUTO'
    ? calculateDispatchDate(poDate)
    : Object.hasOwn(patch, 'expectedDelivery') ? patch.expectedDelivery : list[idx].expectedDelivery;
  list[idx].poDate = poDate;
  list[idx].expectedDelivery = normalizeExpectedDelivery(deliveryValue);
  list[idx].expectedDeliverySource = expectedDeliverySource;
  if (!projectPriorities.has(String(list[idx].priority || '').toUpperCase())) list[idx].priority = 'NORMAL';
  const allowed = ['projectName', 'clientName', 'customerEmail', 'productType', 'boughtOut', 'state', 'assignedTeam', 'projectOwner', 'startDate', 'notes', 'poNo', 'quoteRef'];
  allowed.forEach(k => {
    if (patch[k] !== undefined) {
      list[idx][k] = k === 'productType'
        ? products.normalize(patch[k])
        : k === 'clientName'
          ? normalizeClientName(patch[k])
          : k === 'boughtOut' ? patch[k] === true : patch[k];
    }
  });
  if (patch.status !== undefined) {
    list[idx].status = normalizeProjectStatus(patch.status, list[idx].status);
    if (list[idx].workflow) list[idx].statusOverride = list[idx].status;
  }
  if (patch.priority !== undefined) list[idx].priority = normalizeProjectPriority(patch.priority);
  if (Object.hasOwn(patch,'projectValueInr')) list[idx].projectValueInr = normalizeProjectValue(patch.projectValueInr);
  list[idx].updatedAt = new Date().toISOString();
  list[idx].progress = calcProgress(list[idx].activities);
  writeProjects(list);
  return legacyProject(list[idx]);
}

function normalizeProjectValue(value) {
  if (value === '' || value == null) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) throw new Error('Project value must be a non-negative amount.');
  return number;
}

function deleteProject(id, mayDeleteWorkflow = false) {
  const list = readProjects();
  if (!mayDeleteWorkflow && list.some(p => p.id === id && p.workflow)) {
    throw Object.assign(new Error('Sign in to Projects to delete a project with approvals.'), { statusCode: 403 });
  }
  const next = list.filter(p => p.id !== id);
  if (next.length === list.length) return false;
  writeProjects(next);
  return true;
}

function addActivity(projectId, act = {}) {
  const list = readProjects();
  const p = list.find(x => x.id === projectId);
  if (!p) return null;
  if (!Array.isArray(p.activities)) p.activities = [];
  const now = new Date().toISOString();
  const item = {
    id: `${projectId}-ACT-${Date.now()}`,
    title: String(act.title || 'Execution Activity').trim(),
    stage: String(act.stage || 'Execution').trim(),
    owner: String(act.owner || p.assignedTeam || 'Project Team').trim(),
    dueDate: String(act.dueDate || ''),
    status: String(act.status || 'Pending'),
    remarks: String(act.remarks || '').trim(),
    updatedAt: now
  };
  p.activities.push(item);
  p.updatedAt = now;
  p.progress = calcProgress(p.activities);
  writeProjects(list);
  return legacyProject(p);
}

function updateActivity(projectId, actId, patch = {}) {
  const list = readProjects();
  const p = list.find(x => x.id === projectId);
  if (!p || !Array.isArray(p.activities)) return null;
  const act = p.activities.find(a => a.id === actId);
  if (!act) return null;

  ['title', 'stage', 'owner', 'dueDate', 'status', 'remarks'].forEach(k => {
    if (patch[k] !== undefined) act[k] = patch[k];
  });
  const now = new Date().toISOString();
  act.updatedAt = now;
  p.updatedAt = now;
  p.progress = calcProgress(p.activities);
  if (p.progress === 100 && p.status !== 'Delivered') {
    p.status = 'Delivered';
  } else if (p.progress > 10 && p.status === 'Design Phase') {
    p.status = 'In Progress';
  }
  writeProjects(list);
  return legacyProject(p);
}

function deleteActivity(projectId, actId) {
  const list = readProjects();
  const p = list.find(x => x.id === projectId);
  if (!p || !Array.isArray(p.activities)) return null;
  const before = p.activities.length;
  p.activities = p.activities.filter(a => a.id !== actId);
  if (p.activities.length === before) return null;
  p.updatedAt = new Date().toISOString();
  p.progress = calcProgress(p.activities);
  writeProjects(list);
  return legacyProject(p);
}

function attachProjectFile(projectId, fileName, base64Data) {
  const list = readProjects();
  const p = list.find(x => x.id === projectId);
  if (!p) return null;
  if (!projectFileTypes.has(path.extname(String(fileName || '')).toLowerCase())) {
    throw Object.assign(new Error('Choose a supported project file.'), {statusCode:400});
  }
  const safeName = `${projectId}_${Date.now()}_${String(fileName || 'ref.png').replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const cleanB64 = String(base64Data || '').replace(/^data:[^;]+;base64,/, '');
  const buffer = Buffer.from(cleanB64, 'base64');
  if (!buffer.length || buffer.length > 15 * 1024 * 1024) {
    throw Object.assign(new Error('Choose a project file under 15 MB.'), {statusCode:400});
  }
  fs.writeFileSync(path.join(PROJ_ATTACH_DIR, safeName), buffer);
  p.attachmentFile = safeName;
  p.attachmentName = fileName || safeName;
  p.updatedAt = new Date().toISOString();
  writeProjects(list);
  return legacyProject(p);
}

function getProjectAttachmentPath(projectId) {
  const list = readProjects();
  const p = list.find(x => x.id === projectId);
  if (!p || !p.attachmentFile) return null;
  const fp = path.join(PROJ_ATTACH_DIR, p.attachmentFile);
  return fs.existsSync(fp) ? { path: fp, name: p.attachmentName || p.attachmentFile } : null;
}

function workflowView(project, actor) {
  const current = workflow.summary(project);
  if (!actor.admin && !actor.pages.includes('projects')) {
    delete current.discussion;
    current.equipment = current.equipment.filter(item => item.history.some(event => event.stage === 'ga_design'));
  }
  return {
    id: project.id, projectName: project.projectName, clientName: normalizeClientName(project.clientName), customerEmail: project.customerEmail,
    assignedTeam: project.assignedTeam, projectOwner: project.projectOwner, poNo: project.poNo, quoteRef: project.quoteRef,
    startDate: project.startDate, expectedDelivery: project.expectedDelivery,
    productType: products.normalize(project.productType), boughtOut: project.boughtOut === true, ...current
  };
}

function listWorkflowProjects(actor) {
  const all = readProjects().map(project => workflowView(project, actor));
  return actor.admin || actor.pages.includes('projects') ? all : all.filter(project => project.equipment.length);
}

function saveWorkflowAction(id, payload, actor) {
  const list = readProjects();
  const project = list.find(item => item.id === id);
  if (!project) return null;
  const now = new Date().toISOString();
  let file;
  let contents;
  if (payload.file) {
    if (['add', 'time', 'discussion', 'kickoff', 'production', 'close', 'reopen'].includes(payload.action)) {
      throw Object.assign(new Error('Files must be attached to the equipment or to a review.'), {statusCode: 400});
    }
    const name = path.basename(String(payload.file.name || '')).slice(0, 180);
    const ext = path.extname(name).toLowerCase();
    if (!projectFileTypes.has(ext)) {
      throw Object.assign(new Error('File type not supported.'), {statusCode: 400});
    }
    const data = String(payload.file.data || '').match(/^data:[^;]*;base64,([A-Za-z0-9+/=]+)$/);
    contents = data && Buffer.from(data[1], 'base64');
    if (!contents?.length || contents.length > 15 * 1024 * 1024) {
      throw Object.assign(new Error('Choose a file under 15 MB.'), {statusCode: 400});
    }
    file = { id: randomUUID(), name, ext };
  }
  const stagesBefore = JSON.stringify((project.workflow?.equipment || []).map(item => [item.id, item.stage]));
  const closedBefore = project.workflow?.closedAt || null;
  workflow.apply(project, payload, actor, file, now);
  const stagesAfter = JSON.stringify((project.workflow?.equipment || []).map(item => [item.id, item.stage]));
  if (stagesBefore !== stagesAfter || closedBefore !== (project.workflow?.closedAt || null)) {
    delete project.statusOverride;
  }
  const target = file ? path.join(PROJ_ATTACH_DIR, file.id + file.ext) : null;
  if (target) fs.writeFileSync(target, contents, {flag: 'wx'});
  project.updatedAt = now;
  try {
    writeProjects(list);
  } catch (error) {
    if (target) fs.unlinkSync(target);
    throw error;
  }
  return workflowView(project, actor);
}

function workflowFile(id, fileId, actor) {
  const project = readProjects().find(item => item.id === id);
  const file = project && workflowView(project, actor).equipment.flatMap(item => item.files).find(item => item.id === fileId);
  if (!file) return null;
  return { name: file.name, path: path.join(PROJ_ATTACH_DIR, file.id + file.ext) };
}

module.exports = {
  listProjects,
  createProject,
  calculateDispatchDate,
  updateProject,
  deleteProject,
  addActivity,
  updateActivity,
  deleteActivity,
  attachProjectFile,
  getProjectAttachmentPath,
  listWorkflowProjects,
  saveWorkflowAction,
  workflowFile
};
