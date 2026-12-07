const fs = require('fs');
const path = require('path');

const PROJECTS_FILE = path.join(__dirname, 'data', 'projects.json');
const PROJ_ATTACH_DIR = path.join(__dirname, 'data', 'project_attachments');
if (!fs.existsSync(PROJ_ATTACH_DIR)) fs.mkdirSync(PROJ_ATTACH_DIR, { recursive: true });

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
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeProjects(list) {
  fs.writeFileSync(PROJECTS_FILE, JSON.stringify(list, null, 2), 'utf8');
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

function listProjects() {
  const list = readProjects();
  return list.map(p => ({
    ...p,
    progress: calcProgress(p.activities)
  }));
}

function createProject(payload = {}) {
  const list = readProjects();
  if (payload.poDocId) {
    const existing = list.find(p => p.poDocId === payload.poDocId);
    if (existing) {
      return { existed: true, project: { ...existing, progress: calcProgress(existing.activities) } };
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
    clientName: String(payload.clientName || '').trim(),
    productType: String(payload.productType || 'EOT Crane').trim(),
    state: String(payload.state || '').trim(),
    assignedTeam: String(payload.assignedTeam || 'Project Execution Team').trim(),
    assignedBy: String(payload.assignedBy || 'Sales Team').trim(),
    source: String(payload.source || (payload.poDocId ? 'Sales PO' : 'Direct')).trim(),
    startDate: String(payload.startDate || now.slice(0, 10)),
    expectedDelivery: String(payload.expectedDelivery || ''),
    status: String(payload.status || 'Design Phase'),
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

  const allowed = ['projectName', 'clientName', 'productType', 'state', 'assignedTeam', 'startDate', 'expectedDelivery', 'status', 'notes', 'poNo', 'quoteRef'];
  allowed.forEach(k => {
    if (patch[k] !== undefined) {
      list[idx][k] = patch[k];
    }
  });
  list[idx].updatedAt = new Date().toISOString();
  list[idx].progress = calcProgress(list[idx].activities);
  writeProjects(list);
  return list[idx];
}

function deleteProject(id) {
  const list = readProjects();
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
  return { ...p };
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
  return { ...p };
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
  return { ...p };
}

function attachProjectFile(projectId, fileName, base64Data) {
  const list = readProjects();
  const p = list.find(x => x.id === projectId);
  if (!p) return null;
  const safeName = `${projectId}_${Date.now()}_${String(fileName || 'ref.png').replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const cleanB64 = String(base64Data || '').replace(/^data:[^;]+;base64,/, '');
  fs.writeFileSync(path.join(PROJ_ATTACH_DIR, safeName), Buffer.from(cleanB64, 'base64'));
  p.attachmentFile = safeName;
  p.attachmentName = fileName || safeName;
  p.updatedAt = new Date().toISOString();
  writeProjects(list);
  return { ...p, progress: calcProgress(p.activities) };
}

function getProjectAttachmentPath(projectId) {
  const list = readProjects();
  const p = list.find(x => x.id === projectId);
  if (!p || !p.attachmentFile) return null;
  const fp = path.join(PROJ_ATTACH_DIR, p.attachmentFile);
  return fs.existsSync(fp) ? { path: fp, name: p.attachmentName || p.attachmentFile } : null;
}

module.exports = {
  listProjects,
  createProject,
  updateProject,
  deleteProject,
  addActivity,
  updateActivity,
  deleteActivity,
  attachProjectFile,
  getProjectAttachmentPath
};
