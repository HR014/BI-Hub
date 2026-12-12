(function (root) {
  function today() {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth()+1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-');
  }
  function priority(project, date = today()) {
    const state = String(project.statusOverride || project.status || '').trim().toUpperCase();
    if (['DISPATCHED','DELIVERED','COMPLETED'].includes(state) || project.workflowPhase === 'Closed')
      return {label:'Done', rank:5, detail:'Dispatch complete'};
    const due = String(project.expectedDelivery || '').slice(0,10);
    const target = Date.parse(due);
    if (!Number.isFinite(target) || new Date(target).toISOString().slice(0,10) !== due)
      return {label:'No date', rank:4, detail:'Set the expected dispatch date'};
    const days = Math.round((target - Date.parse(date)) / 86400000);
    const detail = days === 0 ? 'Due today' : Math.abs(days) + (Math.abs(days) === 1 ? ' day' : ' days') +
      (days < 0 ? ' overdue' : ' to dispatch');
    if (days <= 7) return {label:'High', rank:1, detail};
    if (days <= 14) return {label:'Med', rank:2, detail};
    return {label:'Low', rank:3, detail};
  }
  const api = {today, priority};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ProjectPriority = api;
})(globalThis);
