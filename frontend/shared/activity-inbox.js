const categories = {
  po: 'Purchase Orders',
  invoice: 'Invoices',
  rfq: 'RFQs',
  lead: 'Leads & Quotations',
  project: 'Projects'
};

function sourceList(pages) {
  const sources = [];
  if (pages.includes('sales')) {
    sources.push({
      label: 'Sales',
      url: '/api/sales/docs',
      events: data => data.items.map(doc => {
        const type = doc.docType === 'INVOICE' ? 'invoice' : 'po';
        const label = type === 'invoice' ? 'Invoice' : 'PO';
        return {
          id: doc.id,
          type,
          timestamp: doc.updatedAt || doc.createdAt,
          title: `${label} ${doc.docNo || ''}`.trim(),
          detail: [doc.customer, type === 'po' ? doc.poStatus : doc.invoiceStatus].filter(Boolean).join(' · '),
          href: `/sales.html?${new URLSearchParams({tab: type, doc: doc.docNo || ''})}`
        };
      })
    });
  }
  if (pages.includes('rfq')) {
    sources.push({
      label: 'RFQs',
      url: '/api/rfqs/all',
      events: data => data.items.map(rfq => ({
        id: rfq.id,
        type: 'rfq',
        timestamp: rfq.updatedAt || rfq.movedAt || rfq.createdAt,
        title: rfq['Company Name'] || 'RFQ',
        detail: [rfq['Product Type'], rfq.status].filter(Boolean).join(' · '),
        href: `/rfq.html?${new URLSearchParams({activitySearch: rfq['Company Name'] || ''})}`
      }))
    });
  }
  const leadPage = pages.includes('lead-register') ? 'lead-register' : (pages.includes('leads') ? 'leads' : '');
  if (leadPage) {
    sources.push({
      label: 'Leads & Quotations',
      url: '/api/leads?year=all',
      events: data => data.source === 'sample' ? [] : data.data.map(lead => ({
        id: lead.id || lead['Sr. No.'] || lead['Sr No'],
        type: 'lead',
        timestamp: lead.updatedAt,
        title: lead['Company Name'] || 'Lead',
        detail: [lead['Inquiry Status'], lead['Quotation No']].filter(Boolean).join(' · '),
        href: leadPage === 'lead-register'
          ? `/lead-register.html?${new URLSearchParams({activitySearch: lead['Company Name'] || '', fy: lead.FY || ''})}`
          : '/leads.html'
      }))
    });
  }
  if (pages.includes('projects')) {
    sources.push({
      label: 'Projects',
      url: '/api/projects',
      events: data => data.items.map(project => ({
        id: project.id,
        type: 'project',
        timestamp: project.updatedAt || project.createdAt,
        title: project.projectName || project.id || 'Project',
        detail: [project.clientName, project.status].filter(Boolean).join(' · '),
        href: `/projects.html?${new URLSearchParams({projectId: project.id || ''})}`
      }))
    });
  }
  return sources;
}

export async function loadActivity(pages, request = fetch) {
  const sources = sourceList(pages);
  const results = await Promise.allSettled(sources.map(async source => {
    const response = await request(source.url, {cache: 'no-store'});
    if (!response.ok) throw new Error(source.label);
    return source.events(await response.json());
  }));
  const rows = new Map();
  const unavailable = [];
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      unavailable.push(sources[index].label);
      return;
    }
    for (const item of result.value) {
      const time = Date.parse(item.timestamp);
      if (!Number.isFinite(time)) continue;
      const key = JSON.stringify([item.type, item.id || item.title, time]);
      rows.set(key, {...item, time, key});
    }
  });
  return { rows: [...rows.values()].sort((a, b) => b.time - a.time), unavailable };
}

const dateFormat = new Intl.DateTimeFormat('en-IN', {dateStyle: 'medium', timeStyle: 'short'});
const feeds = new Map();
const watching = new WeakSet();
let currentDialog;

function getFeed(pages) {
  const key = JSON.stringify([...new Set(pages)].sort());
  if (!feeds.has(key)) feeds.set(key, {snapshot: null, pending: null});
  return feeds.get(key);
}

function readSeen(user) {
  try {
    const stored = JSON.parse(localStorage.getItem(`mg_activity_seen:${user}`) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

function refreshFeed(pages) {
  const feed = getFeed(pages);
  if (!feed.pending) {
    feed.pending = loadActivity(pages).then(snapshot => {
      feed.snapshot = snapshot;
      window.dispatchEvent(new Event('hub-activity-change'));
      return snapshot;
    }).finally(() => { feed.pending = null; });
  }
  return feed.pending;
}

export function watchActivityBadge(button, user, pages) {
  const feed = getFeed(pages);
  function paint() {
    const countEl = button.querySelector('.hub-activity-count');
    if (!feed.snapshot || !countEl) return;
    const read = new Set(readSeen(user));
    const count = feed.snapshot.rows.filter(row => !read.has(row.key)).length;
    const label = count ? `Activity Inbox, ${count} unread` : 'Activity Inbox, no unread notifications';
    const unavailable = feed.snapshot.unavailable.length > 0;
    countEl.textContent = count.toLocaleString('en-IN');
    countEl.hidden = count === 0;
    button.setAttribute('aria-label', unavailable ? `${label}. Some modules could not load.` : label);
    button.title = button.getAttribute('aria-label');
  }
  paint();
  if (watching.has(button)) return;
  watching.add(button);
  window.addEventListener('hub-activity-change', paint);
  window.addEventListener('storage', event => {
    if (event.key === `mg_activity_seen:${user}`) paint();
  });
  const refresh = () => {
    if (!document.hidden && !currentDialog?.open) refreshFeed(pages);
  };
  document.addEventListener('visibilitychange', refresh);
  window.setInterval(refresh, 60000);
  refresh();
}

export function openActivityInbox(user, pages) {
  if (currentDialog?.open) return;
  currentDialog?.remove();
  const dialog = document.createElement('dialog');
  currentDialog = dialog;
  dialog.className = 'hub-activity';
  dialog.setAttribute('aria-labelledby', 'hubActivityTitle');
  dialog.innerHTML = `
    <header class="hub-activity-head">
      <h2 id="hubActivityTitle">Activity Inbox</h2>
      <button class="btn-sm" type="button" data-action="close">Close</button>
    </header>
    <div class="hub-activity-controls">
      <label>Module <select data-role="filter"><option value="">All modules</option></select></label>
      <button class="btn-sm" type="button" data-action="refresh">Refresh</button>
      <button class="btn-sm" type="button" data-action="seen">Mark this view as seen</button>
    </div>
    <p class="hub-activity-status" data-role="status" role="status"></p>
    <ol class="hub-activity-list" data-role="list"></ol>`;
  document.body.append(dialog);

  const filter = dialog.querySelector('[data-role="filter"]');
  const status = dialog.querySelector('[data-role="status"]');
  const list = dialog.querySelector('[data-role="list"]');
  const refreshButton = dialog.querySelector('[data-action="refresh"]');
  const seenButton = dialog.querySelector('[data-action="seen"]');
  const storageKey = `mg_activity_seen:${user}`;
  const availableTypes = [
    ...(pages.includes('sales') ? ['po', 'invoice'] : []),
    ...(pages.includes('rfq') ? ['rfq'] : []),
    ...(pages.some(page => page === 'leads' || page === 'lead-register') ? ['lead'] : []),
    ...(pages.includes('projects') ? ['project'] : [])
  ];
  for (const type of availableTypes) filter.add(new Option(categories[type], type));

  let seen = new Set();
  let rows = [];
  let unavailable = [];
  let loading = false;

  function syncSeen() {
    readSeen(user).forEach(key => seen.add(key));
  }

  function markSeen(entries) {
    syncSeen();
    for (const entry of entries) seen.add(entry.key);
    try { localStorage.setItem(storageKey, JSON.stringify([...seen])); } catch {}
    window.dispatchEvent(new Event('hub-activity-change'));
  }

  function visibleEntries() {
    return rows.filter(item => !seen.has(item.key) && (!filter.value || item.type === filter.value)).slice(0, 75);
  }

  function render() {
    const entries = visibleEntries();
    seenButton.disabled = entries.length === 0;
    const summary = entries.length
      ? `${entries.length} new ${entries.length === 1 ? 'update' : 'updates'}`
      : 'No new activity in this view.';
    status.textContent = unavailable.length ? `${summary} Could not load ${unavailable.join(', ')}.` : summary;
    list.replaceChildren(...entries.map(item => {
      const row = document.createElement('li');
      const link = document.createElement('a');
      link.href = item.href;
      const title = document.createElement('strong');
      title.textContent = item.title;
      const detail = document.createElement('span');
      detail.textContent = [categories[item.type], item.detail].filter(Boolean).join(' · ');
      const time = document.createElement('time');
      time.dateTime = new Date(item.time).toISOString();
      time.textContent = dateFormat.format(item.time);
      row.classList.add('is-unseen');
      const openEntry = () => {
        markSeen([item]);
        window.setTimeout(() => { if (dialog.open) render(); }, 0);
      };
      link.addEventListener('click', openEntry);
      link.addEventListener('auxclick', event => { if (event.button === 1) openEntry(); });
      link.append(title, detail, time);
      row.append(link);
      return row;
    }));
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    refreshButton.disabled = true;
    status.textContent = 'Checking for updates…';
    try {
      ({rows, unavailable} = await refreshFeed(pages));
      syncSeen();
      if (dialog.open) render();
    } finally {
      loading = false;
      refreshButton.disabled = false;
    }
  }

  dialog.querySelector('[data-action="close"]').addEventListener('click', () => dialog.close());
  filter.addEventListener('change', render);
  refreshButton.addEventListener('click', refresh);
  seenButton.addEventListener('click', () => {
    markSeen(visibleEntries());
    render();
  });
  const handleStorage = (event) => {
    if (event.key !== storageKey) return;
    syncSeen();
    if (!loading) render();
  };
  window.addEventListener('storage', handleStorage);
  dialog.showModal();
  refresh();
  const refreshTimer = window.setInterval(refresh, 60000);
  dialog.addEventListener('close', () => {
    window.clearInterval(refreshTimer);
    window.removeEventListener('storage', handleStorage);
  }, {once: true});
}
