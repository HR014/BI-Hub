const { randomUUID } = require('node:crypto');
const { normalize } = require('../frontend/shared/product-categories');
const { templates, matrix } = require('../frontend/shared/project-templates.json');

const stages = {
  specification: { label: 'Technical sheet', owner: 'projects', next: { 'Send to Design': 'ga_design' } },
  ga_design: { label: 'GA drawing', owner: 'design', next: { 'Submit GA for internal approval': 'ga_review' } },
  ga_review: { label: 'Internal GA review', owner: 'projects', next: { 'Request GA revision': 'ga_design', 'Approve GA internally': 'ga_send' } },
  ga_send: { label: 'GA ready for customer', owner: 'projects', next: { 'Record sent to customer': 'customer' } },
  customer: { label: 'Customer GA approval', owner: null, next: { 'Record customer changes': 'ga_design', 'Record customer approval': 'assign_drawing' } },
  assign_drawing: { label: 'Assign manufacturing drawing', owner: 'projects', next: { 'Assign to Design': 'drawing_design' } },
  drawing_design: { label: 'Manufacturing drawing', owner: 'design', next: { 'Submit manufacturing drawing': 'drawing_review' } },
  drawing_review: { label: 'Manufacturing drawing review', owner: 'projects', next: { 'Request drawing revision': 'drawing_design', 'Approve manufacturing drawing': 'production' } },
  production: { label: 'In Production', owner: 'projects', next: { 'Mark ready for delivery': 'complete' } },
  procurement: { label: 'Bought-out procurement', owner: 'projects', next: { 'Mark ready for delivery': 'complete' } },
  complete: { label: 'Ready for delivery', owner: null, next: {} }
};

const notesRequired = new Set(['Request GA revision', 'Record customer changes', 'Request drawing revision']);
const newDrawingRequired = new Set(['Submit GA for internal approval', 'Submit manufacturing drawing']);
const text = (value, limit = 2000) => String(value ?? '').trim().slice(0, limit);
const templateKey = type => ['DGEOT', 'SGEOT'].includes(type) ? 'EOT Crane' : type;
const fallback = ['Capacity', 'Dimensions', 'Duty / application', 'Controls and supply', 'Installation requirements']
  .map((label, i) => ({ key: String(i + 1), group: 'Specifications', label }));
const specifications = type => [
  { key: 'site', group: 'Handover', label: 'Shipping address / site' },
  { key: 'scope', group: 'Handover', label: 'Scope of supply and exclusions' },
  ...(templates[templateKey(type)] || fallback)
];

function reject(message, statusCode = 400) { throw Object.assign(new Error(message), { statusCode }); }
function can(actor, role) { return actor.admin || actor.pages.includes(role); }

function summary(project, now = Date.now()) {
  const workflow = project.workflow || {};
  const equipment = (workflow.equipment || []).map(item => {
    const state = stages[item.stage];
    const elapsed = { projects: 0, design: 0 };
    for (const [index, event] of item.history.entries()) {
      const team = stages[event.stage].owner;
      const until = item.history[index + 1]?.at || workflow.closedAt || now;
      if (team) elapsed[team] += Math.max(0, new Date(until).getTime() - Date.parse(event.at));
    }
    const minutes = { projects: 0, design: 0 };
    for (const entry of item.time) minutes[entry.team] += entry.minutes;
    const end = item.stage === 'complete' ? Date.parse(item.history.at(-1).at) : now;
    const totalElapsed = Math.max(0, end - Date.parse(item.history[0].at));
    return { ...item, label: state.label, actions: Object.keys(state.next), elapsed, totalElapsed, minutes };
  });
  const phase = workflow.closedAt ? 'Closed'
    : equipment.some(item => ['ga_design','ga_review','ga_send','customer','assign_drawing','drawing_design','drawing_review'].includes(item.stage)) ? 'In Design'
    : equipment.some(item => item.stage === 'production') ? 'In Production'
    : equipment.length && equipment.every(item => item.stage === 'complete') ? 'Ready for Delivery'
    : (equipment.length ? equipment.every(item => item.boughtOut) : project.boughtOut) ? 'Bought-out' : 'Open';
  return { equipment, phase, discussion: workflow.discussion || [], kickoff: workflow.kickoff || null, closedAt: workflow.closedAt || null };
}

function apply(project, payload, actor, file, now = new Date().toISOString()) {
  const w = project.workflow ||= { equipment: [] };
  const action = payload.action;
  if (action === 'reopen' || action === 'close') {
    if (!can(actor, 'projects')) reject('Only Projects can change project closure.', 403);
    if (action === 'close' && (w.closedAt || w.equipment.some(item => item.stage !== 'complete'))) reject('Finish open equipment before closing.', 409);
    w.closedAt = action === 'close' ? now : null;
    return;
  }
  if (w.closedAt) reject('Reopen the project before making changes.', 409);
  if (action === 'discussion') {
    if (!can(actor, 'projects')) reject('Projects access required.',403);
    const note = text(payload.note);
    if (!note) reject('Enter a project note.');
    (w.discussion ||= []).push({note, by:actor.name, at:now});
    return;
  }
  if (action === 'kickoff') {
    if (!can(actor, 'projects')) reject('Only Projects can record kickoff minutes.', 403);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.date || '')) reject('Enter the kickoff date.');
    w.kickoff = { date: payload.date, participants: text(payload.participants, 400), notes: text(payload.notes), by: actor.name };
    return;
  }
  if (action === 'add') {
    if (!can(actor, 'projects')) reject('Only Projects can add equipment.', 403);
    const number = text(payload.number, 60);
    const type = normalize(payload.type);
    if (!number) reject('Enter the equipment number.');
    if (w.equipment.some(item => item.number.toLowerCase() === number.toLowerCase())) reject('This equipment number is already in the project.', 409);
    const boughtOut = payload.boughtOut === true;
    const stage = boughtOut ? 'procurement' : 'specification';
    w.equipment.push({ id: randomUUID(), number, type, boughtOut, stage, fields: {}, files: [], time: [], production: {},
      history: [{ at: now, stage, by: actor.name, action: 'Equipment added' }] });
    return;
  }
  const item = w.equipment.find(row => row.id === payload.equipmentId);
  if (!item) reject('Equipment not found.', 404);
  if (!can(actor, 'projects') && !item.history.some(event => event.stage === 'ga_design')) reject('This equipment has not been handed to Design.', 403);
  const designAction = stages[item.stage].owner === 'design';
  const team = actor.admin ? (designAction ? 'design' : 'projects') : (can(actor, 'projects') ? 'projects' : 'design');
  if (action === 'time') {
    const minutes = Number(payload.minutes);
    if (!can(actor, team) || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) reject('Enter between 1 and 1,440 minutes.');
    item.time.push({ at: now, team, minutes, by: actor.name, note: text(payload.note) });
    return;
  }
  if (action === 'specs') {
    if (!can(actor, 'projects') || (item.stage !== 'specification' && !(item.boughtOut && item.stage === 'procurement'))) reject('The technical sheet has already been handed to Design.', 409);
    const fields = specifications(item.type).map(field => [field.key, text(payload.fields?.[field.key])]);
    item.fields = Object.fromEntries(fields);
    if (file) item.files.push({ ...file, stage: item.stage, by: actor.name, at: now, note: 'Technical sheet' });
    return;
  }
  if (action === 'production') {
    if (!can(actor, 'projects') || (item.stage !== 'production' && !(item.boughtOut && item.stage === 'procurement'))) reject('Checklist tracking is available during production or bought-out procurement.', 409);
    const keys = (matrix[templateKey(item.type)] || []).map(field => field.key);
    if (!keys.includes(String(payload.key))) reject('Production task not found.');
    item.production[payload.key] = { done: payload.done === true, at: now, by: actor.name };
    return;
  }
  if (action === 'attachment') {
    if (!file) reject('Choose a file.');
    if (!can(actor, 'projects') && !can(actor, 'design')) reject('Projects or Design access required.', 403);
    item.files.push({ ...file, stage: item.stage, by: actor.name, at: now, note: text(payload.note) });
    return;
  }
  const next = Object.hasOwn(stages[item.stage].next, action) ? stages[item.stage].next[action] : null;
  if (!next) reject('This action is no longer available. Refresh the project.', 409);
  if (!can(actor, designAction ? 'design' : 'projects')) reject('This action belongs to the other team.', 403);
  const note = text(payload.note);
  if (notesRequired.has(action) && !note && !file) reject('Add a change note or attach the marked-up drawing.');
  if (action === 'Send to Design' && !Object.values(item.fields).some(Boolean) && !item.files.length && !file) reject('Fill the technical sheet or attach a specification before handover.');
  if (action === 'Record customer approval' && !note && !file) reject('Enter the customer approval reference or attach evidence.');
  const since = item.history.at(-1).at;
  if (newDrawingRequired.has(action) && !file && !item.files.some(entry => entry.stage === item.stage && entry.at >= since)) reject('Attach the drawing for this review.');
  if (file) item.files.push({ ...file, stage: item.stage, by: actor.name, at: now, note });
  if (['Send to Design','Assign to Design'].includes(action) && text(payload.designer, 100)) {
    item.designer = text(payload.designer, 100);
  }
  item.stage = next;
  item.history.push({ at: now, stage: next, by: actor.name, action, note });
}

module.exports = { apply, summary };
