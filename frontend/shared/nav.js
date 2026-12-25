/* ═══════════════════════════════════════════════════
   MALGUDI CRANES — Shared Navigation, Auth & Helpers
   v2.0 — backend Excel integration
   ═══════════════════════════════════════════════════ */

const MALGUDI = {
  API: `${window.location.origin}/api`,

  // ── GOOGLE SHEETS CONFIG ──────────────────────────
  // Step 1: Open your Google Sheet
  // Step 2: File → Share → Publish to web → Sheet: "Lead Tracker" → CSV
  // Leads load from backend/data/Lead Tracker.xlsx by default.
  GSHEET_URL: 'https://docs.google.com/spreadsheets/d/1T3EUC1JTjE9WGfoWqACtXKCjq5OAWvbI1kKcAe8BOnc/gviz/tq?tqx=out:csv&sheet=Lead%20Tracker',
  SALES_SHEET_ID: '1K3OJfyovT8gOgN785XHsRWaxJSVpZxN4P-28V-0zsIA',
  USE_GSHEETS: false,
  LEAD_SHEETS: {
    '2024-2025': '2024-2025',
    '2025-2026': '2025-2026',
    '2026-2027': '2026-2027'
  },
  GSHEET_INTERVAL: 30, // refresh every 30 seconds
  // ─────────────────────────────────────────────────

  USERS: {
    admin:     { email: 'admin@malgudicranes.com',     leadOwner: 'SALES',   role: 'Admin (All Access)',     pages: ['home', 'leads', 'lead-register', 'rfq', 'sales', 'projects', 'services', 'design', 'accounts'] },
    sales:     { email: 'sales@malgudicranes.com',     leadOwner: 'SALES',   role: 'Sales & Marketing',      pages: ['home', 'leads', 'lead-register', 'rfq', 'sales'] },
    sales_1:   { email: 'sales1@malgudicranes.com',    leadOwner: 'SALES_1', role: 'Marketing & Sales 1',    pages: ['home', 'lead-register', 'rfq'] },
    sales_2:   { email: 'sales2@malgudicranes.com',    leadOwner: 'SALES_2', role: 'Marketing & Sales 2',    pages: ['home', 'lead-register', 'rfq'] },
    marketing: { email: 'marketing@malgudicranes.com', leadOwner: 'SALES',   role: 'Marketing & Leads',      pages: ['home', 'leads', 'lead-register', 'rfq'] },
    manager:   { email: 'manager@malgudicranes.com',   leadOwner: 'SALES',   role: 'Sales Manager',          pages: ['home', 'leads', 'lead-register', 'rfq', 'sales', 'projects'] },
    projects:  { role: 'Projects Dept',          pages: ['home', 'sales', 'projects'] },
    services:  { role: 'Services & AMC',         pages: ['home', 'services'] },
    design:    { role: 'Design Dept',            pages: ['home', 'design'] },
    accounts:  { role: 'Accounts Dept',          pages: ['home', 'accounts'] }
  },
  COLORS: ['#3b82f6','#10b981','#f59e0b','#ef4444','#a855f7','#06b6d4','#6366f1','#f97316','#ec4899','#14b8a6','#84cc16','#f43f5e'],
  REFRESH: 30,

  PAGES: [
    { id:'home',     label:'Home',         icon:'🏠', file:'index.html',    color:'#3b82f6' },
    { id:'leads',         label:'Lead Tracker',  icon:'📊', file:'leads.html',         color:'#6366f1' },
    { id:'lead-register', label:'Lead Register', icon:'📋', file:'lead-register.html', color:'#f59e0b' },
    { id:'rfq',           label:'RFQ Sheet',     icon:'📝', file:'rfq.html',           color:'#3b82f6' },
    { id:'sales',    label:'Sales',        icon:'💹', file:'sales.html',    color:'#10b981' },
    { id:'projects', label:'Projects',     icon:'🔧', file:'projects.html', color:'#f59e0b' },
    { id:'services', label:'Services',     icon:'⚙️', file:'services.html', color:'#06b6d4' },
    { id:'design',   label:'Design',       icon:'📐', file:'design.html',   color:'#a855f7' },
    { id:'accounts', label:'Accounts',     icon:'🏦', file:'accounts.html', color:'#f43f5e' },
  ]
};

// When the Hub login has ended (12 hours, or the Hub was restarted), go back to the sign-in page
(function watchForEndedLogin() {
  const send = window.fetch.bind(window);
  window.fetch = async (input, options) => {
    const response = await send(input, options);
    if (response.status === 401) {
      const url = new URL(input?.url || input, location.href);
      const user = sessionStorage.getItem('mg_user');
      const staff = user && !sessionStorage.getItem('mg_customer');
      if (staff && url.origin === location.origin && url.pathname.startsWith('/api/') && url.pathname !== '/api/hub/login') {
        sessionStorage.removeItem('mg_user');
        location.href = 'login.html?expired=1';
      }
    }
    return response;
  };
})();

function rememberStaffLogin(data) {
  if (data.user) {
    const {pass, ...profile} = data.user;
    MALGUDI.USERS[data.username] = profile;
    try { localStorage.setItem('mg_hub_users_cache', JSON.stringify(MALGUDI.USERS)); } catch {}
  }
  return data.username;
}

(function syncHubUsersFromServer() {
  const safeUsers = users => Object.fromEntries(Object.entries(users).map(([name, {pass, ...user}]) => [name, user]));
  try {
    const cached = localStorage.getItem('mg_hub_users_cache');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed === 'object') {
        MALGUDI.USERS = safeUsers(parsed);
        localStorage.setItem('mg_hub_users_cache', JSON.stringify(MALGUDI.USERS));
      }
    }
  } catch {}
  if (typeof fetch === 'function') {
    fetch('/api/hub/users').then(r => r.json()).then(d => {
      if (d && d.success && d.users) {
        MALGUDI.USERS = safeUsers(d.users);
        try { localStorage.setItem('mg_hub_users_cache', JSON.stringify(MALGUDI.USERS)); } catch {}
      }
    }).catch(() => {});
  }
})();

// ══════════════════════════════════
// AUTH & CUSTOMER PORTAL
// ══════════════════════════════════
function getAllowedPages(u) {
  if (!u) u = sessionStorage.getItem('mg_user');
  if (u && MALGUDI.USERS[u]) return MALGUDI.USERS[u].pages;
  return ['home'];
}
window.getAllowedPages = getAllowedPages;

function isStaffUser() {
  const u = sessionStorage.getItem('mg_user');
  return !!(u && MALGUDI.USERS[u]);
}
window.isStaffUser = isStaffUser;

function getLoggedInLeadOwner() {
  const u = sessionStorage.getItem('mg_user');
  return (u && MALGUDI.USERS[u] && MALGUDI.USERS[u].leadOwner) ? MALGUDI.USERS[u].leadOwner : 'SALES';
}
window.getLoggedInLeadOwner = getLoggedInLeadOwner;

function getUser() {
  const u = sessionStorage.getItem('mg_user');
  if (u && (MALGUDI.USERS[u] || u.startsWith('cust_') || sessionStorage.getItem('mg_customer'))) {
    return u;
  }
  return null;
}

function checkAuth(redirectOnFail = true) {
  const u = getUser();
  if (!u) {
    if (redirectOnFail) {
      window.location.href = 'login.html';
    }
    return null;
  }
  return u;
}

const isPhoneNav = () => window.matchMedia('(max-width: 768px)').matches;
function setMobileNav(open) {
  document.body.classList.toggle('mnav-open', !!open);
  const btn = document.getElementById('mnavBtn');
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
window.openMobileNav = () => setMobileNav(true);
window.closeMobileNav = () => setMobileNav(false);
function setupMobileNav(sidebar) {
  const header = document.querySelector('header.header');
  if (header && !document.getElementById('mnavBtn')) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'mnavBtn';
    btn.className = 'mnav-btn';
    btn.setAttribute('aria-label', 'Open menu');
    btn.setAttribute('aria-controls', 'leftSidebarNav');
    btn.setAttribute('aria-expanded', 'false');
    btn.textContent = '\u2630';
    btn.addEventListener('click', () => setMobileNav(!document.body.classList.contains('mnav-open')));
    header.insertBefore(btn, header.firstChild);
  }
  if (!document.querySelector('.mnav-backdrop')) {
    const bd = document.createElement('div');
    bd.className = 'mnav-backdrop';
    bd.addEventListener('click', () => setMobileNav(false));
    document.body.appendChild(bd);
  }
  if (!sidebar.dataset.mnav) {
    sidebar.dataset.mnav = '1';
    // Close the drawer once a page link is chosen; group headings only expand.
    sidebar.addEventListener('click', e => {
      if (e.target.closest('a.ls-link')) setMobileNav(false);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') setMobileNav(false); });
    window.matchMedia('(max-width: 768px)').addEventListener('change', e => { if (!e.matches) setMobileNav(false); });
  }
}

function toggleLeftSidebar() {
  if (isPhoneNav()) { setMobileNav(false); return; }
  document.body.classList.toggle('left-nav-collapsed');
  localStorage.setItem('mg_nav_collapsed', document.body.classList.contains('left-nav-collapsed') ? '1' : '0');
}
window.toggleLeftSidebar = toggleLeftSidebar;

function doLogout() {
  if (!confirm('Sign out of Malgudi Cranes Hub?')) return;
  fetch('/api/hub/logout', {method: 'POST', keepalive: true}).catch(() => {});
  sessionStorage.removeItem('mg_user');
  sessionStorage.removeItem('mg_customer');
  sessionStorage.removeItem('mg_cust_name');
  sessionStorage.removeItem('mg_cust_company');
  window.location.href = 'index.html';
}

// ══════════════════════════════════
// NAVIGATION
// ══════════════════════════════════
function buildNav(activePage) {
  const isHomePage = (activePage === 'home');
  const user = checkAuth(!isHomePage);
  const isStaff = isStaffUser();

  const navEl = document.getElementById('mainNav');
  const userAv = document.getElementById('userAv');
  const userNm = document.getElementById('userNm');
  const userPill = document.getElementById('userPill') || (userAv ? userAv.closest('.user-pill') : null);
  const authBtns = document.getElementById('authBtnsGroup');

  if (isStaff) {
    const userObj = MALGUDI.USERS[user];
    const allowed = userObj.pages || ['home'];

    // Enforce department boundary if user navigates directly to unauthorized page
    if (activePage && !allowed.includes(activePage)) {
      alert('⛔ Access Restricted: Your "' + userObj.role + '" account only has access to Home and your assigned department.');
      const fallbackPage = MALGUDI.PAGES.find(p => p.id !== 'home' && allowed.includes(p.id));
      window.location.href = fallbackPage ? fallbackPage.file : 'index.html';
      return;
    }

    if (userPill) userPill.style.display = 'flex';
    if (authBtns) authBtns.style.display = 'none';

    if (userAv) userAv.textContent = user[0].toUpperCase();
    if (userNm) userNm.textContent = user + ' · ' + userObj.role.split(' ')[0];

    if (navEl) navEl.innerHTML = '';

    // Render Tab Switcher on the LEFT sidebar
    document.body.classList.add('has-left-nav');
    if (localStorage.getItem('mg_nav_collapsed') === '1') {
      document.body.classList.add('left-nav-collapsed');
    }
    let sidebar = document.getElementById('leftSidebarNav');
    if (!sidebar) {
      sidebar = document.createElement('aside');
      sidebar.id = 'leftSidebarNav';
      sidebar.className = 'left-sidebar';
      document.body.appendChild(sidebar);
    }
    setupMobileNav(sidebar);
    const mkOpen = localStorage.getItem('mg_grp_mkt') !== '0';
    const slOpen = localStorage.getItem('mg_grp_sales') !== '0';
    const mkLink = (file, ico, lbl, color, active, isSub = false) => `
      <a href="${file}" class="ls-link ${active ? 'active' : ''}" style="--link-color:${color};${isSub ? 'padding-left:26px;font-size:.79rem;opacity:.93;' : ''}" title="${lbl}">
        <span class="dot"></span>
        <span class="ls-ico">${ico}</span>
        <span class="ls-lbl">${lbl}</span>
      </a>`;

    const hasMkt = allowed.includes('rfq') || allowed.includes('lead-register');
    const hasSalesGrp = allowed.includes('sales');
    const deptPages = MALGUDI.PAGES.filter(p => ['projects', 'services', 'design', 'accounts'].includes(p.id) && allowed.includes(p.id));

    sidebar.innerHTML = `
      <div class="ls-top">
        <span class="ls-title">MODULES</span>
        <button type="button" class="ls-toggle" onclick="toggleLeftSidebar()" title="Collapse / Expand Sidebar">⇄</button>
      </div>
      <nav class="ls-links">
        ${allowed.includes('home') ? mkLink('index.html', '🏠', 'Home', '#3b82f6', activePage === 'home') : ''}

        ${hasMkt ? `
          <div class="ls-group">
            <button type="button" class="ls-link ls-grp-btn" title="Marketing" aria-label="Marketing" onclick="toggleSidebarGroup('mkt')" style="--link-color:#f59e0b;width:100%;border:none;background:transparent;text-align:left;cursor:pointer;justify-content:space-between;">
              <span style="display:flex;align-items:center;gap:10px;"><span class="dot"></span><span class="ls-ico">📣</span><span class="ls-lbl" style="font-weight:700;">Marketing</span></span>
              <span class="ls-lbl" id="grpArrow_mkt" style="font-size:.7rem;opacity:.7;">${mkOpen ? '▾' : '▸'}</span>
            </button>
            <div id="grpBody_mkt" style="display:${mkOpen ? 'block' : 'none'};">
              ${allowed.includes('rfq') ? mkLink('rfq.html', '📝', 'RFQ Sheet', '#3b82f6', activePage === 'rfq', true) : ''}
              ${allowed.includes('lead-register') ? mkLink('lead-register.html', '📋', 'Lead Register', '#f59e0b', activePage === 'lead-register', true) : ''}
            </div>
          </div>` : ''}

        ${hasSalesGrp ? `
          <div class="ls-group">
            <button type="button" class="ls-link ls-grp-btn" title="Sales" aria-label="Sales" onclick="toggleSidebarGroup('sales')" style="--link-color:#10b981;width:100%;border:none;background:transparent;text-align:left;cursor:pointer;justify-content:space-between;">
              <span style="display:flex;align-items:center;gap:10px;"><span class="dot"></span><span class="ls-ico">💹</span><span class="ls-lbl" style="font-weight:700;">Sales</span></span>
              <span class="ls-lbl" id="grpArrow_sales" style="font-size:.7rem;opacity:.7;">${slOpen ? '▾' : '▸'}</span>
            </button>
            <div id="grpBody_sales" style="display:${slOpen ? 'block' : 'none'};">
              ${allowed.includes('sales') ? `<a href="sales.html" onclick="return handleSidebarSalesTab(event,'overview')" data-salestab="overview" class="ls-link ${activePage === 'sales' ? 'active' : ''}" style="--link-color:#10b981;padding-left:26px;font-size:.79rem;opacity:.93;" title="Sales Overview"><span class="dot"></span><span class="ls-ico">💹</span><span class="ls-lbl">Sales Overview</span></a>` : ''}
              ${allowed.includes('leads') ? mkLink('leads.html', '📊', 'Lead Tracker', '#6366f1', activePage === 'leads', true) : ''}
              ${allowed.includes('lead-register') ? mkLink('lead-register.html', '📋', 'Lead Register', '#f59e0b', activePage === 'lead-register', true) : ''}
              ${allowed.includes('rfq') ? mkLink('rfq.html', '📝', 'RFQ Sheet', '#3b82f6', activePage === 'rfq', true) : ''}
              ${(allowed.includes('leads') || allowed.includes('rfq') || user === 'admin') ? `<a href="/api/erp/open" target="_blank" rel="noopener" class="ls-link" style="--link-color:#3b82f6;padding-left:26px;font-size:.79rem;opacity:.93;" title="Launch Malgudi ERP System in new tab"><span class="dot"></span><span class="ls-ico">🏭</span><span class="ls-lbl">ERP System</span></a>` : ''}
              <a id="erpRegisterLink" href="#erp-register" onclick="openErpRegisterModal(event)" class="ls-link" style="display:none;--link-color:#8b5cf6;padding-left:26px;font-size:.77rem;opacity:.88;" title="Register a company for the separate ERP Quotation System"><span class="dot"></span><span class="ls-ico">🏢</span><span class="ls-lbl">Register for ERP</span></a>
            </div>
          </div>` : ''}

        ${deptPages.map(p => p.id !== 'projects'
          ? mkLink(p.file, p.icon, p.label, p.color, activePage === p.id)
          : mkLink(p.file, p.icon, 'Projects', '#b4232b', activePage === p.id)
        ).join('')}
        <a href="#change-password" onclick="openHubChangePasswordModal(event)" class="ls-link" style="--link-color:#10b981;" title="Change Your Password"><span class="dot"></span><span class="ls-ico">🔑</span><span class="ls-lbl">Change Password</span></a>
        ${user === 'admin' ? `<a href="#admin-users" onclick="openHubAdminUsersModal(event)" class="ls-link" style="--link-color:#ec4899;" title="Manage BI Hub Users & Passwords"><span class="dot"></span><span class="ls-ico">🛡️</span><span class="ls-lbl">Admin Users</span></a>` : ''}
      </nav>
    `;
    if (!allowed.includes('leads')) {
      document.querySelectorAll('a[href="leads.html"], .staff-hero-btn').forEach(el => {
        el.style.display = 'none';
      });
    }
  } else {
    // Public visitor OR registered customer
    const isCustomer = user && (user.startsWith('cust_') || !!sessionStorage.getItem('mg_customer'));
    if (isCustomer) {
      if (userPill) userPill.style.display = 'flex';
      if (authBtns) authBtns.style.display = 'none';
      const custName = sessionStorage.getItem('mg_cust_name') || 'Customer';
      if (userAv) userAv.textContent = custName[0].toUpperCase();
      if (userNm) userNm.textContent = custName + ' (Client)';
    } else {
      if (userPill) userPill.style.display = 'none';
      if (authBtns) authBtns.style.display = 'flex';
    }

    if (navEl) {
      navEl.innerHTML = `
        <a href="index.html" class="nav-link active" style="--link-color:#3b82f6"><span class="dot"></span>🏠 Home</a>
        <a href="#craneCatalogSection" class="nav-link" style="--link-color:#10b981"><span class="dot"></span>🏗️ Crane Products</a>
        <a href="#hoistShowcaseSection" class="nav-link" style="--link-color:#06b6d4"><span class="dot"></span>⛓️ Hoists</a>
        <a href="#customerRfqSection" class="nav-link" style="--link-color:#f59e0b"><span class="dot"></span>📝 Request a Quote</a>
        <a href="javascript:void(0)" onclick="openAuthModal('login')" class="nav-link" style="--link-color:#6366f1;opacity:0.85;" title="Sign in to access your department dashboard"><span class="dot"></span>🔒 Staff Portal</a>
      `;
    }
  }

  ensureAuthModalsInDOM();
  if (document.getElementById('erpRegisterLink')) refreshErpRegistrationLink();

  const headerControls = document.querySelector('.hdr-right');
  const isDemoPort = location.port === '4310';
  if (isStaff && headerControls && ['localhost','127.0.0.1'].includes(location.hostname)) {
    headerControls.insertAdjacentHTML(
      'afterbegin',
      isDemoPort
        ? '<span class="btn-sm" style="font-size:.7rem;padding:3px 8px;font-weight:700;background:rgba(245,158,11,0.14);color:var(--amber,#f59e0b);border:1px solid rgba(245,158,11,0.45);cursor:default;" title="Isolated Fictional Demo Mode (Port 4310)">🧪<span class="btn-txt"> DEMO MODE</span></span>'
        : '<a class="btn-sm" href="/api/demo/open" target="_blank" rel="noopener noreferrer" style="font-size:.7rem;padding:3px 7px;opacity:.7;font-weight:500;">Demo ↗</a>'
    );
  }
  const openActivity = new URLSearchParams(window.location.search).get('activity') === '1';
  if (isStaff && headerControls) {
    const bell = document.getElementById('hubActivityBell') || document.createElement('button');
    bell.id = 'hubActivityBell';
    bell.type = 'button';
    bell.className = 'hub-activity-bell';
    bell.title = 'Activity Inbox';
    bell.setAttribute('aria-label', 'Activity Inbox');
    bell.innerHTML = '<span aria-hidden="true">🔔</span><span class="hub-activity-count" hidden></span>';
    headerControls.prepend(bell);
    const activity = import('/shared/activity-inbox.js?v=20261212-recent');
    activity.then(({ watchActivityBadge }) => watchActivityBadge(bell, user, getAllowedPages(user))).catch(() => {});
    const showActivity = async () => {
      try {
        const { openActivityInbox } = await activity;
        openActivityInbox(user, getAllowedPages(user));
      } catch {
        alert('The Activity Inbox could not open. Refresh the page and try again.');
      }
    };
    bell.onclick = showActivity;
    if (openActivity) showActivity();
  } else if (openActivity && isHomePage) {
    openAuthModal('login');
  }
}

// ══════════════════════════════════
// MODAL DIALOGS: AUTH & CUSTOMER RFQ
// ══════════════════════════════════
function ensureAuthModalsInDOM() {
  if (document.getElementById('authModalOverlay')) return;

  const modalHtml = `
    <!-- AUTH MODAL (LOGIN / SIGN UP) -->
    <div class="auth-modal-overlay" id="authModalOverlay" onclick="if(event.target===this)closeAuthModal()">
      <div class="auth-modal-card">
        <div class="auth-modal-hdr">
          <div class="auth-modal-title">
            <img src="shared/malgudi_logo.jpg" alt="Logo" style="height:26px;background:#fff;border-radius:4px;padding:2px 5px;box-shadow:0 1px 4px rgba(0,0,0,0.15);"> <span id="authModalHeaderTitle">Sign In to Malgudi Hub</span>
          </div>
          <button class="auth-modal-close" onclick="closeAuthModal()" title="Close">&times;</button>
        </div>
        <div class="auth-tabs">
          <button class="auth-tab-btn active" id="tabBtnLogin" onclick="switchAuthTab('login')">🔑 Sign In</button>
          <button class="auth-tab-btn" id="tabBtnSignup" onclick="switchAuthTab('signup')">✨ Sign Up (Customer)</button>
        </div>
        <div class="auth-modal-body">
          <!-- LOGIN TAB -->
          <div id="authLoginPanel">
            <div class="auth-err-msg" id="modalLoginErr">❌ Invalid username or password</div>
            <div class="auth-form-group">
              <label>Username / Email</label>
              <input type="text" id="modalUsername" class="auth-input" placeholder="Enter username or email">
            </div>
            <div class="auth-form-group">
              <label>Password</label>
              <input type="password" id="modalPassword" class="auth-input" placeholder="••••••••">
            </div>
            <button class="auth-btn-submit" onclick="submitModalLogin()">Sign In →</button>
            <button type="button" onclick="sendModalOtp()" style="width:100%;margin-top:8px;padding:9px;background:var(--s2);color:var(--txt);border:1px solid var(--bdr2);border-radius:9px;font-weight:700;font-size:.8rem;cursor:pointer;">📧 Sign In with Free Email OTP</button>
            <div id="modalOtpSection" style="display:none;margin-top:10px;padding:10px;background:rgba(59,130,246,0.08);border:1px solid rgba(59,130,246,0.3);border-radius:9px;">
              <label style="display:block;font-size:.73rem;font-weight:700;color:var(--link-ink, #2563eb);margin-bottom:6px;">Enter 6-digit OTP sent to your email:</label>
              <div style="display:flex;gap:8px;">
                <input type="text" id="modalOtpInput" maxlength="6" placeholder="123456" class="auth-input" style="flex:1;letter-spacing:3px;text-align:center;font-family:var(--mono);">
                <button type="button" onclick="verifyModalOtp()" style="padding:8px 14px;background:#10b981;color:#0b141a;border:none;border-radius:8px;font-weight:800;cursor:pointer;">Verify ✓</button>
              </div>
            </div>
            <div style="text-align:center; margin-top:14px; font-size:0.8rem; color:var(--txt3);">
              Are you a client? <a href="javascript:void(0)" onclick="switchAuthTab('signup')" style="color:var(--link-ink, #2563eb); font-weight:700;">Sign up as a customer</a>
            </div>
          </div>

          <!-- SIGN UP TAB -->
          <div id="authSignupPanel" style="display:none;">
            <div class="auth-err-msg" id="modalSignupErr"></div>
            <div class="auth-success-msg" id="modalSignupSuccess"></div>
            <p style="font-size:0.82rem; color:var(--txt2); margin-bottom:14px;">
              Create your customer account to submit quotation inquiries, track technical offers, and receive direct updates.
            </p>
            <div class="auth-form-group">
              <label>Contact Person Name *</label>
              <input type="text" id="suName" class="auth-input" placeholder="e.g. Aarav Mehta">
            </div>
            <div class="auth-form-group">
              <label>Company / Plant Name *</label>
              <input type="text" id="suCompany" class="auth-input" placeholder="e.g. Apex Heavy Engineering Pvt Ltd">
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
              <div class="auth-form-group">
                <label>Phone / WhatsApp *</label>
                <input type="tel" id="suPhone" class="auth-input" placeholder="e.g. 9876543210">
              </div>
              <div class="auth-form-group">
                <label>Email Address *</label>
                <input type="email" id="suEmail" class="auth-input" placeholder="name@company.com">
              </div>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
              <div class="auth-form-group">
                <label>City</label>
                <input type="text" id="suCity" class="auth-input" placeholder="e.g. Pune">
              </div>
              <div class="auth-form-group" style="position:relative;">
                <label>State</label>
                <input type="text" id="suState" class="auth-input" autocomplete="off" placeholder="e.g. Maharashtra"
                  onfocus="onStateInputSuggest('suState','suState_suggestBox',true)"
                  oninput="onStateInputSuggest('suState','suState_suggestBox',true)"
                  onkeydown="onStateInputKeydown(event,'suState','suState_suggestBox')"
                  onblur="setTimeout(function(){hideStateSuggestBox('suState_suggestBox');},150)">
                <div id="suState_suggestBox" class="rfq-suggest-box"></div>
              </div>
            </div>
            <div class="auth-form-group">
              <label>Crane Product Requirement</label>
              <select id="suProduct" class="auth-select">
                <option value="Single Girder EOT Crane">Single Girder EOT Crane</option>
                <option value="Double Girder EOT Crane">Double Girder EOT Crane</option>
                <option value="Gantry / Semi-Gantry Crane">Portable Gantry Crane</option>
                <option value="Jib Crane">Jib Crane (Pillar / Wall mounted)</option>
                <option value="Electric Wire Rope Hoist">Electric Wire Rope Hoist</option>
                <option value="AMC / Crane Overhauling">AMC / Crane Overhauling</option>
              </select>
            </div>
            <div class="auth-form-group">
              <label>Capacity & Specifications (Optional)</label>
              <input type="text" id="suSpecs" class="auth-input" placeholder="e.g. 10 Ton, 22.5m Span, 9m Lift">
            </div>
            <button class="auth-btn-submit" onclick="submitCustomerSignup()">✨ Register & Inquire →</button>
          </div>
        </div>
      </div>
    </div>

    
    <!-- CONTACT DIRECTORY & ESCALATION MATRIX MODAL -->
    <div class="auth-modal-overlay" id="contactDirectoryModalOverlay" onclick="if(event.target===this)closeContactDirectoryModal()">
      <div class="auth-modal-card" style="max-width:640px;">
        <div class="auth-modal-hdr">
          <div class="auth-modal-title">
            <img src="shared/malgudi_logo.jpg" alt="Logo" style="height:26px;background:#fff;border-radius:4px;padding:2px 5px;box-shadow:0 1px 4px rgba(0,0,0,0.15);"> <span>Contact Directory &amp; Support</span>
          </div>
          <button class="auth-modal-close" onclick="closeContactDirectoryModal()" title="Close">&times;</button>
        </div>
        <div class="auth-modal-body" style="padding:20px;">
          <p style="font-size:0.8rem;color:var(--txt2);margin-bottom:14px;">
            Reach our Sales, Engineering, Accounts, or Leadership teams directly via Phone, WhatsApp, or Email.
          </p>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <!-- SALES -->
            <div style="background:var(--s2);border:1px solid var(--bdr2);border-left:3px solid var(--blue);border-radius:10px;padding:12px 14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                <div>
                  <div style="font-size:0.68rem;font-weight:800;color:var(--link-ink, #2563eb);text-transform:uppercase;">Sales Department</div>
                  <div style="font-weight:800;font-size:0.9rem;color:var(--txt);">New Inquiries &amp; Quotations</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <a href="tel:+918956947817" class="btn-sm" style="background:var(--s1);border:1px solid var(--bdr2);text-decoration:none;">📞 +91 89569 47817</a>
                  <a href="https://wa.me/918956947817" target="_blank" class="btn-sm" style="background:#25D366;color:#0b141a;border:none;font-weight:700;text-decoration:none;">💬 WhatsApp</a>
                </div>
              </div>
              <div style="font-size:0.76rem;color:var(--txt3);margin-top:4px;">✉️ <a href="mailto:sales@malgudicranes.com" style="color:var(--link-ink, #2563eb);">sales@malgudicranes.com</a></div>
            </div>

            <!-- SALES ENGINEER -->
            <div style="background:var(--s2);border:1px solid var(--bdr2);border-left:3px solid var(--green);border-radius:10px;padding:12px 14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                <div>
                  <div style="font-size:0.68rem;font-weight:800;color:var(--green);text-transform:uppercase;">Sales Engineering</div>
                  <div style="font-weight:800;font-size:0.9rem;color:var(--txt);">Technical Specs &amp; GA Drawings</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <a href="tel:+918380000859" class="btn-sm" style="background:var(--s1);border:1px solid var(--bdr2);text-decoration:none;">📞 +91 83800 00859</a>
                  <a href="tel:+918380065171" class="btn-sm" style="background:var(--s1);border:1px solid var(--bdr2);text-decoration:none;">📞 +91 83800 65171</a>
                </div>
              </div>
              <div style="font-size:0.76rem;color:var(--txt3);margin-top:4px;">
                ✉️ <a href="mailto:sales1@malgudicranes.com" style="color:var(--link-ink, #2563eb);">sales1@malgudicranes.com</a> &nbsp;|&nbsp;
                <a href="mailto:sales2@malgudicranes.com" style="color:var(--link-ink, #2563eb);">sales2@malgudicranes.com</a>
              </div>
            </div>

            <!-- ACCOUNTS -->
            <div style="background:var(--s2);border:1px solid var(--bdr2);border-left:3px solid var(--purple);border-radius:10px;padding:12px 14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                <div>
                  <div style="font-size:0.68rem;font-weight:800;color:var(--purple);text-transform:uppercase;">Accounts &amp; Billing</div>
                  <div style="font-weight:800;font-size:0.9rem;color:var(--txt);">Pritee Kemnaik</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <a href="tel:+919175294166" class="btn-sm" style="background:var(--s1);border:1px solid var(--bdr2);text-decoration:none;">📞 +91 91752 94166</a>
                  <a href="tel:+918237089255" class="btn-sm" style="background:var(--s1);border:1px solid var(--bdr2);text-decoration:none;">📞 +91 82370 89255</a>
                </div>
              </div>
              <div style="font-size:0.76rem;color:var(--txt3);margin-top:4px;">✉️ <a href="mailto:account@malgudicranes.com" style="color:var(--link-ink, #2563eb);">account@malgudicranes.com</a></div>
            </div>

            <!-- LEVEL 1 ESCALATION -->
            <div style="background:var(--s2);border:1px solid var(--bdr2);border-left:3px solid var(--amber);border-radius:10px;padding:12px 14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                <div>
                  <div style="font-size:0.68rem;font-weight:800;color:var(--amber);text-transform:uppercase;">Escalation Level 1 · Director</div>
                  <div style="font-weight:800;font-size:0.9rem;color:var(--txt);">Ravi M. K.</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <a href="tel:+918237089252" class="btn-sm" style="background:var(--s1);border:1px solid var(--bdr2);text-decoration:none;">📞 +91 82370 89252</a>
                  <a href="https://wa.me/918237089252" target="_blank" class="btn-sm" style="background:#25D366;color:#0b141a;border:none;font-weight:700;text-decoration:none;">💬 WhatsApp</a>
                </div>
              </div>
              <div style="font-size:0.76rem;color:var(--txt3);margin-top:4px;">✉️ <a href="mailto:ravikumar@malgudicranes.com" style="color:var(--link-ink, #2563eb);">ravikumar@malgudicranes.com</a></div>
            </div>

            <!-- LEVEL 2 ESCALATION -->
            <div style="background:var(--s2);border:1px solid var(--bdr2);border-left:3px solid #dc2626;border-radius:10px;padding:12px 14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                <div>
                  <div style="font-size:0.68rem;font-weight:800;color:var(--negative-ink);text-transform:uppercase;">Escalation Level 2 · Managing Director</div>
                  <div style="font-weight:800;font-size:0.9rem;color:var(--txt);">Mallesh B. K.</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <a href="tel:+919422512489" class="btn-sm" style="background:var(--s1);border:1px solid var(--bdr2);text-decoration:none;">📞 +91 94225 12489</a>
                  <a href="https://wa.me/919422512489" target="_blank" class="btn-sm" style="background:#25D366;color:#0b141a;border:none;font-weight:700;text-decoration:none;">💬 WhatsApp</a>
                </div>
              </div>
              <div style="font-size:0.76rem;color:var(--txt3);margin-top:4px;">✉️ <a href="mailto:mallesh@malgudicranes.com" style="color:var(--link-ink, #2563eb);">mallesh@malgudicranes.com</a></div>
            </div>

            <div style="font-size:0.74rem;color:var(--txt3);text-align:center;margin-top:4px;">
              📍 <strong>Works:</strong> Plot No. 238, Sector No. 7, PCNTDA, Bhosari, Pune - 411026, Maharashtra
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- CUSTOMER RFQ INQUIRY MODAL -->
    <div class="auth-modal-overlay" id="customerRfqModalOverlay" onclick="if(event.target===this)closeCustomerRfqModal()">
      <div class="auth-modal-card" style="max-width:680px;">
        <div class="auth-modal-hdr">
          <div class="auth-modal-title">
            <img src="shared/malgudi_logo.jpg" alt="Logo" style="height:26px;background:#fff;border-radius:4px;padding:2px 5px;box-shadow:0 1px 4px rgba(0,0,0,0.15);"> <span>Request a Technical Quotation (RFQ)</span>
          </div>
          <button class="auth-modal-close" onclick="closeCustomerRfqModal()" title="Close">&times;</button>
        </div>
        <div class="auth-modal-body" id="modalRfqDynamicBody">
          ${buildTailoredRfqHtml('modal', 'eot')}
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function openAuthModal(tab) {
  if (!tab) tab = 'login';
  ensureAuthModalsInDOM();
  const overlay = document.getElementById('authModalOverlay');
  if (overlay) overlay.classList.add('open');
  switchAuthTab(tab);
}

function closeAuthModal() {
  const overlay = document.getElementById('authModalOverlay');
  if (overlay) overlay.classList.remove('open');
}

function switchAuthTab(tab) {
  const pLogin = document.getElementById('authLoginPanel');
  const pSignup = document.getElementById('authSignupPanel');
  const bLogin = document.getElementById('tabBtnLogin');
  const bSignup = document.getElementById('tabBtnSignup');
  const hdrTitle = document.getElementById('authModalHeaderTitle');

  if (tab === 'login') {
    if (pLogin) pLogin.style.display = 'block';
    if (pSignup) pSignup.style.display = 'none';
    if (bLogin) bLogin.classList.add('active');
    if (bSignup) bSignup.classList.remove('active');
    if (hdrTitle) hdrTitle.textContent = 'Sign In to Malgudi Hub';
  } else {
    if (pLogin) pLogin.style.display = 'none';
    if (pSignup) pSignup.style.display = 'block';
    if (bSignup) bSignup.classList.add('active');
    if (bLogin) bLogin.classList.remove('active');
    if (hdrTitle) hdrTitle.textContent = 'Create Customer Account & Inquire';
  }
}

function findStaffUserKey(rawInput) {
  const rawU = String(rawInput || '').trim().toLowerCase();
  return Object.keys(MALGUDI.USERS).find(k =>
    k.toLowerCase() === rawU || (MALGUDI.USERS[k].email && MALGUDI.USERS[k].email.toLowerCase() === rawU)
  );
}

async function submitModalLogin() {
  const rawU = (document.getElementById('modalUsername').value || '').trim();
  const p = (document.getElementById('modalPassword').value || '').trim();
  const err = document.getElementById('modalLoginErr');
  try {
    const username = await signInHubStaff(rawU, p);
    sessionStorage.setItem('mg_user', username);
    sessionStorage.removeItem('mg_customer');
    closeAuthModal();
    window.location.reload();
  } catch (error) {
    if (err) {
      err.textContent = error.message;
      err.style.display = 'block';
    }
  }
}

async function signInHubStaff(username, password) {
  const response = await fetch('/api/hub/login', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({username,password})
  });
  const data = await response.json();
  if (!response.ok || !data.username) throw new Error(data.message || 'Sign-in failed.');
  return rememberStaffLogin(data);
}

let _modalOtpEmail = null;

async function sendModalOtp() {
  const rawU = (document.getElementById('modalUsername').value || '').trim();
  const err = document.getElementById('modalLoginErr');
  if (err) err.style.display = 'none';
  _modalOtpEmail = MALGUDI.USERS[findStaffUserKey(rawU)]?.email || rawU;
  try {
    const res = await fetch(`${MALGUDI.API}/auth/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: _modalOtpEmail })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      if (err) { err.textContent = '❌ ' + (data.error || 'Failed to send OTP'); err.style.display = 'block'; }
      return;
    }
    const sec = document.getElementById('modalOtpSection');
    if (sec) sec.style.display = 'block';
    const inp = document.getElementById('modalOtpInput');
    if (inp) inp.focus();
    alert('📧 6-digit OTP sent to ' + (data.email || _modalOtpEmail));
  } catch (e) {
    if (err) { err.textContent = '❌ ' + e.message; err.style.display = 'block'; }
  }
}

async function verifyModalOtp() {
  const otp = (document.getElementById('modalOtpInput').value || '').trim();
  const err = document.getElementById('modalLoginErr');
  if (!_modalOtpEmail || !otp) return;
  const res = await fetch(`${MALGUDI.API}/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: _modalOtpEmail, otp })
  });
  const data = await res.json();
  if (res.ok && data.verified) {
    sessionStorage.setItem('mg_user', rememberStaffLogin(data) || findStaffUserKey(_modalOtpEmail));
    sessionStorage.removeItem('mg_customer');
    closeAuthModal();
    window.location.reload();
  } else if (err) {
    err.textContent = '❌ ' + (data.error || 'Invalid OTP');
    err.style.display = 'block';
  }
}

async function submitCustomerSignup() {
  const name = (document.getElementById('suName').value || '').trim();
  const company = (document.getElementById('suCompany').value || '').trim();
  const phone = (document.getElementById('suPhone').value || '').trim();
  const email = (document.getElementById('suEmail').value || '').trim();
  const city = (document.getElementById('suCity').value || '').trim();
  const state = (document.getElementById('suState').value || '').trim();
  const prod = document.getElementById('suProduct').value;
  const specs = (document.getElementById('suSpecs').value || '').trim();

  const err = document.getElementById('modalSignupErr');
  const succ = document.getElementById('modalSignupSuccess');

  if (!name || !company || !phone) {
    if (err) {
      err.textContent = '⚠️ Please fill in Name, Company, and Phone number.';
      err.style.display = 'block';
    }
    return;
  }

  try {
    const payload = {
      'Company Name': company,
      'Contact Person': name,
      Phone: phone,
      Email: email,
      'Product Type': prod,
      'Capacity / Specs': specs || (prod + ' inquiry from portal signup'),
      Location: city,
      State: state,
      Date: new Date().toISOString().slice(0, 10),
      'Inquiry Status': 'QUOTATION REQ.',
      'Quotation Date': '',
      'Lead Source': 'PORTAL SIGNUP',
      'Lead Owner': 'SALES TEAM',
      Remarks: 'Customer registered via Website Portal on ' + new Date().toLocaleDateString('en-IN')
    };

    fetch(MALGUDI.API + '/rfq', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).catch(e => console.warn('RFQ save notification:', e));

    sessionStorage.setItem('mg_user', 'cust_' + name.toLowerCase().replace(/[^a-z0-9]/g, ''));
    sessionStorage.setItem('mg_customer', 'true');
    sessionStorage.setItem('mg_cust_name', name);
    sessionStorage.setItem('mg_cust_company', company);

    if (succ) {
      succ.innerHTML = '🎉 <strong>Welcome, ' + name + '!</strong><br>Your customer account has been created and your quotation request for <strong>' + company + '</strong> has been received by our engineering team!';
      succ.style.display = 'block';
    }
    if (err) err.style.display = 'none';

    setTimeout(() => {
      closeAuthModal();
      window.location.reload();
    }, 1800);
  } catch(e) {
    if (err) {
      err.textContent = 'Error creating account: ' + e.message;
      err.style.display = 'block';
    }
  }
}

function openCustomerRfqModal(prod) {
  ensureAuthModalsInDOM();
  const overlay = document.getElementById('customerRfqModalOverlay');
  if (overlay) overlay.classList.add('open');
  const p = (prod || '').toLowerCase();
  let targetType = 'eot';
  if (p.includes('kbk') || p.includes('light crane') || p.includes('lcs')) targetType = 'kbk';
  else if (p.includes('monorail') || p.includes('manipulator')) targetType = 'monorail';
  else if (p.includes('jib')) targetType = 'jib';
  else if (p.includes('hoist')) targetType = 'hoist';
  switchRfqEquipType('modal', targetType);
  if (targetType === 'eot' && prod) {
    const sel = document.getElementById('modal_eot_subtype');
    if (sel) {
      for (let i = 0; i < sel.options.length; i++) {
        if (sel.options[i].value.toLowerCase().includes(p) || p.includes(sel.options[i].value.toLowerCase())) {
          sel.selectedIndex = i;
          break;
        }
      }
    }
  }
}

function closeCustomerRfqModal() {
  const overlay = document.getElementById('customerRfqModalOverlay');
  if (overlay) overlay.classList.remove('open');
}

async function submitCustomerRfq() {
  const company = (document.getElementById('rfqCompany').value || '').trim();
  const contact = (document.getElementById('rfqContact').value || '').trim();
  const phone = (document.getElementById('rfqPhone').value || '').trim();
  const email = (document.getElementById('rfqEmail').value || '').trim();
  const prod = document.getElementById('rfqProductType').value;
  const specs = (document.getElementById('rfqSpecs').value || '').trim();
  const loc = (document.getElementById('rfqLocation').value || '').trim();
  const state = (document.getElementById('rfqState').value || '').trim();
  const remarks = (document.getElementById('rfqRemarks').value || '').trim();

  const err = document.getElementById('rfqModalErr');
  const succ = document.getElementById('rfqModalSuccess');

  if (!company || !phone) {
    if (err) {
      err.textContent = '⚠️ Company Name and Phone number are required.';
      err.style.display = 'block';
    }
    return;
  }

  try {
    const payload = {
      'Company Name': company,
      'Contact Person': contact,
      Phone: phone,
      Email: email,
      'Product Type': prod,
      'Capacity / Specs': specs || prod,
      Location: loc,
      State: state,
      Date: new Date().toISOString().slice(0, 10),
      'Inquiry Status': 'QUOTATION REQ.',
      'Quotation Date': '',
      'Lead Source': 'WEBSITE RFQ',
      'Lead Owner': 'SALES TEAM',
      Remarks: remarks || ('Customer submitted RFQ via Home Page on ' + new Date().toLocaleDateString('en-IN'))
    };

    const res = await fetch(MALGUDI.API + '/rfq', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (res.ok) {
      closeCustomerRfqModal();
      const srLabel = result.rfq && result.rfq['Sr no'] ? ('Sr #' + result.rfq['Sr no']) : 'Registered';
      showRfqStatusPopup({
        title: `Quotation Request Registered [${srLabel}]!`,
        subtitle: `Thank you, ${contact || company}. Malgudi engineering team will analyze your requirements and contact you at ${phone} promptly.`,
        company,
        product: prod,
        specs: specs || prod
      });
    } else if (err) {
      err.textContent = 'Failed to submit RFQ: ' + (result.error || 'Server error');
      err.style.display = 'block';
    }
  } catch(e) {
    if (err) {
      err.textContent = 'Failed to submit RFQ: ' + e.message;
      err.style.display = 'block';
    }
  }
}

/**
 * Centralized Tab/Entity Switching Logic
 * Handles .active toggling for buttons and visibility for panels.
 * Accessible globally as switchTab() or switchSalesEntity().
 */
function switchTab(id) {
  if (!id) return;

  // Update global state variables if the current page uses them
  if (typeof window.CURRENT_ENTITY !== 'undefined') window.CURRENT_ENTITY = id;
  if (typeof window.CURRENT_TAB !== 'undefined') window.CURRENT_TAB = id;
  if (typeof window.CURRENT_SALES_ENTITY !== 'undefined') window.CURRENT_SALES_ENTITY = id;

  // Toggle 'active' class on any element with matching data-tab or data-ent
  document.querySelectorAll('[data-tab], [data-ent], [data-sales-entity]').forEach(el => {
    const val = el.dataset.tab || el.dataset.ent || el.dataset.salesEntity;
    el.classList.toggle('active', val === id);
  });

  // Toggle visibility for elements with .tab-panel class or data-panel attribute
  document.querySelectorAll('.tab-panel, [data-panel]').forEach(panel => {
    const isMatch = panel.id === `${id}-panel` || panel.dataset.panel === id;
    panel.classList.toggle('active', isMatch);
    if (panel.classList.contains('tab-panel')) {
      panel.style.display = isMatch ? 'block' : 'none';
    }
  });

  // Trigger page-specific refresh functions if they exist
  if (typeof updateAll === 'function') updateAll();
  if (typeof renderCharts === 'function') renderCharts();
}

// Expose globally for both JS access and HTML onclick handlers
window.switchTab = switchTab;
window.switchSalesEntity = switchTab;

function applyFilters() {}

function resetFilters() {
  ['fFrom','fTo','tblSearch'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  ['fState','fProd','fOwner','fSrc','fStatus'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  if (typeof renderCharts === 'function') renderCharts();
  if (typeof renderTable === 'function') renderTable();
}

// Global delegated click handler for tab buttons
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tab], [data-ent], [data-sales-entity]');
  // Only trigger if it's a tab button (and doesn't have an href)
  if (btn && !btn.getAttribute('href')) {
    e.preventDefault();
    const id = btn.dataset.tab || btn.dataset.ent || btn.dataset.salesEntity;
    switchTab(id);
  }
});

// ══════════════════════════════════
// THEME
// ══════════════════════════════════
// Header buttons like "⬇ Export": keep the icon on phones and hide the words (CSS .btn-txt).
function compactHeaderButtons() {
  document.querySelectorAll('.header .hdr-right button.btn-sm:not(#themeBtn)').forEach(btn => {
    if (btn.dataset.compact || btn.children.length) return;
    const m = btn.textContent.trim().match(/^([^\p{L}\p{N}\s]+)\s+(.+)$/u);
    if (!m) return;
    btn.dataset.compact = '1';
    if (!btn.title) btn.title = m[2];
    btn.setAttribute('aria-label', m[2]);
    btn.textContent = m[1];
    const t = document.createElement('span');
    t.className = 'btn-txt';
    t.textContent = ' ' + m[2];
    btn.appendChild(t);
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', compactHeaderButtons);
else compactHeaderButtons();

function initTheme() {
  const light = document.documentElement.dataset.theme === 'light';
  const button = document.getElementById('themeBtn');
  if (button) {
    button.innerHTML = light ? '🌙<span class="btn-txt"> Dark</span>' : '☀️<span class="btn-txt"> Light</span>';
    button.setAttribute('aria-label', light ? 'Dark mode' : 'Light mode');
    button.title = light ? 'Switch to dark mode' : 'Switch to light mode';
  }
  if (typeof Chart !== 'undefined') Chart.defaults.color = light ? '#475569' : '#cbd5e1';
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initTheme);
else initTheme();

function toggleTheme() { window.toggleClockTheme(); }

window.addEventListener('clockthemechange', () => {
  initTheme();
  if (typeof redrawCharts === 'function') redrawCharts();
  else if (typeof Chart !== 'undefined') {
    for (const chart of Object.values(Chart.instances)) chart.update('none');
  }
});

/**
 * Returns the current Financial Year string (e.g., "2025-2026")
 */
function getCurrentFY() {
  const now = new Date();
  const year = now.getFullYear();
  // April (month 3) starts the FY in India
  return (now.getMonth() >= 3) ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}
window.getCurrentFY = getCurrentFY; // Expose for page-level initialization

// ══════════════════════════════════
// DATA FETCHING — API + Google Sheets
// ══════════════════════════════════
async function fetchData(endpoint, query = '') {
  const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query);

  // Prefer Google Sheets for leads when enabled, then fall back to API/sample data.
  if (MALGUDI.USE_GSHEETS && endpoint === 'leads') {
    const year = params.get('year') || getCurrentFY();
    const sheetData = await fetchGSheets(year);
    if (sheetData) return sheetData;
  }

  try {
    // If fetching leads and no year is specified, default to current FY
    if (endpoint === 'leads' && !params.has('year')) {
      params.set('year', getCurrentFY());
    }
    params.set('_', Date.now());
    const r = await fetch(`${MALGUDI.API}/${endpoint}?${params.toString()}`, { cache: 'no-store' });
    if (r.ok) {
      const d = await r.json();
      if (d) {
        if (MALGUDI.USE_GSHEETS && endpoint === 'leads') d.sheetFallback = true;
        return d;
      }
    }
  } catch(e) {}
  return null;
}

async function fetchGSheets(year) {
  try {
    let csv = '';
    let lastStatus = '';
    const sheetName = MALGUDI.LEAD_SHEETS[year] || 'Lead Tracker';

    for (const url of getSheetCsvUrls(MALGUDI.GSHEET_URL, sheetName)) {
      const bust = url.includes('?') ? '&' : '?';
      const proxiedUrl = `${MALGUDI.API}/sheet-csv?url=${encodeURIComponent(`${url}${bust}_=${Date.now()}`)}`;
      const r = await fetch(proxiedUrl);
      lastStatus = `${r.status} ${r.statusText}`;
      if (r.ok) {
        csv = await r.text();
        break;
      }
    }
    if (!csv) throw new Error(`Sheet CSV not accessible (${lastStatus})`);
    const rows = parseCSVRows(csv.trim());
    const headers = parseCSVRow(rows[0]).map(cleanHeader);
    const data = rows.slice(1).filter(r => r.trim()).map(row => {
      const vals = parseCSVRow(row);
      const obj = {};
      headers.forEach((h, i) => { if (h) obj[h] = cleanCell(vals[i]); });
      return normalizeLeadRow(obj);
    }).filter(row => row.Sr || row.Date || row['Company Name']);
    return { total: data.length, data, source: 'gsheets' };
  } catch(e) {
    console.warn('Google Sheets fetch failed:', e.message);
    return null;
  }
}

function getSheetCsvUrls(url, sheetName = 'Lead Tracker') {
  const raw = String(url || '').trim();
  const match = raw.match(/\/spreadsheets\/d\/([^/]+)/);
  if (!match) return [raw];
  const gid = (raw.match(/[?&]gid=(\d+)/) || [null, '0'])[1];
  const id = match[1];
  return [
    raw.replace(/sheet=[^&]+/, `sheet=${encodeURIComponent(sheetName)}`),
    `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&gid=${gid}`,
    `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}`,
    `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`,
    `https://docs.google.com/spreadsheets/d/${id}/pub?gid=${gid}&single=true&output=csv`
  ];
}

function cleanHeader(value) {
  return String(value || '').replace(/"/g, '').replace(/\s+/g, ' ').trim();
}

function cleanCell(value) {
  return String(value || '').replace(/^"|"$/g, '').trim();
}

function normalizeLeadRow(row) {
  const compact = {};
  Object.entries(row).forEach(([key, value]) => {
    compact[cleanHeader(key).toLowerCase()] = value;
  });
  const pick = (...keys) => keys.map(k => compact[cleanHeader(k).toLowerCase()]).find(v => v !== undefined && v !== null && String(v).trim() !== '') || '';
  const normalized = { ...row };

  normalized.Sr = pick('Sr', 'Sr no', 'Sr No', 'SR NO', 'S.No', 'S No', 'Serial No') || normalized.Sr;
  normalized.Date = normalizeDate(pick('Date', 'Lead Date', 'Inquiry Date'));
  normalized['Company Name'] = pick('Company Name', 'Company', 'Customer Name', 'Client Name');
  normalized.Location = pick('Location', 'City', 'Place');
  normalized.State = pick('State', 'States', 'Others', 'STATE');
  normalized['Product Type'] = pick('Product Type', 'Product', 'Product/Service');
  normalized['Capacity / Specs'] = pick('Capacity / Specs', 'Capacity', 'Specs', 'Requirement');
  normalized.Phone = pick('Phone', 'Mobile', 'Contact No', 'Contact Number');
  normalized.Email = pick('Email', 'Mail');
  normalized['Inquiry Status'] = pick('Inquiry Status', 'Status', 'Lead Status');
  normalized['Lead Source'] = pick('Lead Source', 'Source', 'Channel');
  normalized['Lead Owner'] = pick('Lead Owner', 'Owner', 'Sales Person', 'Salesperson');
  normalized['Contact Person'] = pick('Contact Person', 'Contact', 'Person');
  normalized['Quotation No'] = pick('Quotation No', 'Quote No', 'Quotation Number');
  normalized['Quotation Date'] = normalizeDate(pick('Quotation Date', 'Quote Date'));
  normalized['PO Date'] = normalizeDate(pick('PO Date', 'PO DATE', 'PO DAT', 'Purchase Order Date', 'Order Date'));
  normalized['Expected Order Value'] = pick('Expected Order Value', 'Order Value', 'Value', 'Amount');
  normalized['Quotation Status'] = pick('Quotation Status', 'Quote Status');
  normalized['Order Loss Analysis'] = pick('Order Loss Analysis', 'Order loss Analysis', 'Loss Analysis', 'Order Loss');
  normalized.Remarks = pick('Remarks', 'Remark', 'Notes');

  return normalized;
}

function normalizeDate(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  if (/^\d{5}(?:\.\d+)?$/.test(raw)) {
    const dt = new Date(Math.round((Number(raw) - 25569) * 86400 * 1000));
    return isNaN(dt) ? '' : dt.toISOString().slice(0, 10);
  }
  const m = raw.match(/^(\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\d{2,4})$/);
  if (m) {
    const months = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
    const month = months[m[2].slice(0,3).toLowerCase()];
    const year = Number(m[3].length === 2 ? `20${m[3]}` : m[3]);
    if (month !== undefined) {
      const dt = new Date(Date.UTC(year, month, Number(m[1])));
      return dt.toISOString().slice(0, 10);
    }
  }
  const dt = new Date(raw);
  return isNaN(dt) ? raw : dt.toISOString().slice(0, 10);
}

function parseCSVRow(row) {
  const result = []; let cur = ''; let inQ = false;
  for (let i = 0; i < row.length; i++) {
    if (row[i] === '"' && row[i + 1] === '"') { cur += '"'; i++; }
    else if (row[i] === '"') inQ = !inQ;
    else if (row[i] === ',' && !inQ) { result.push(cur); cur = ''; }
    else cur += row[i];
  }
  result.push(cur);
  return result;
}

function parseCSVRows(csv) {
  const rows = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (ch === '"' && csv[i + 1] === '"') { cur += '""'; i++; }
    else if (ch === '"') { inQ = !inQ; cur += ch; }
    else if ((ch === '\n' || ch === '\r') && !inQ) {
      if (cur.trim()) rows.push(cur);
      cur = '';
      if (ch === '\r' && csv[i + 1] === '\n') i++;
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) rows.push(cur);
  return rows;
}

// Show Google Sheets sync status in header
function updateSyncStatus(source) {
  const el = document.getElementById('syncStatus');
  if (!el) return;
  if (source === 'gsheets') {
    el.innerHTML = `<span class="gsync-dot live"></span> Google Sheets Live`;
    el.style.color = 'var(--green)';
  } else if (source === 'api-fallback') {
    el.innerHTML = `<span class="gsync-dot offline"></span> Sheet Failed - API Fallback`;
    el.style.color = 'var(--amber)';
  } else if (source === 'local' || source === 'json_db' || source === 'api') {
    el.innerHTML = `<span class="gsync-dot live"></span> Local DB Live`;
    el.style.color = 'var(--green)';
  } else if (source === 'local-unavailable') {
    el.innerHTML = `<span class="gsync-dot offline"></span> Local DB Unavailable`;
    el.style.color = 'var(--amber)';
  } else if (source === 'local-archive' || source === 'archive-unavailable') {
    el.textContent = source === 'local-archive' ? 'Local Sales Archive' : 'Sales Archive Unavailable';
    el.style.color = source === 'local-archive' ? 'var(--green)' : 'var(--amber)';
  } else {
    el.innerHTML = `<span class="gsync-dot offline"></span> Sample Data`;
    el.style.color = 'var(--amber)';
  }
}

// ══════════════════════════════════
// HELPERS
// ══════════════════════════════════
function fmtDateLabel(d) {
  if (!d) return '-';
  const raw = String(d).trim();
  if (!raw || /^req\s*date$/i.test(raw)) return '-';
  const dt = /^\d{5}(?:\.\d+)?$/.test(raw)
    ? new Date(Math.round((Number(raw) - 25569) * 86400 * 1000))
    : new Date(raw);
  if (isNaN(dt.getTime())) return raw;
  const day = String(dt.getDate()).padStart(2, '0');
  const mon = dt.toLocaleString('en-IN', { month: 'short' }).replace('.', '');
  return `${day}-${mon}-${dt.getFullYear()}`;
}
function fmtINR(n) {
  n = parseFloat(n) || 0;
  if (n >= 1e7) return '₹' + (n/1e7).toFixed(2) + ' Cr';
  if (n >= 1e5) return '₹' + (n/1e5).toFixed(1) + ' L';
  if (n >= 1000) return '₹' + (n/1000).toFixed(1) + ' K';
  return '₹' + n.toFixed(0);
}
function parseVal(v) { return parseFloat(String(v||'0').replace(/[^0-9.-]/g,''))||0; }
function groupBy(arr, key) { return arr.reduce((a,i)=>{ const k=i[key]||'Unknown'; a[k]=(a[k]||0)+1; return a; },{}); }
function sumByKey(arr,kG,kS) { return arr.reduce((a,i)=>{ const k=i[kG]||'Unknown'; a[k]=(a[k]||0)+parseVal(i[kS]); return a; },{}); }
function setV(id,val) { const el=document.getElementById(id); if(el) el.textContent=val; }
function getChartOpts() {
  const L = document.documentElement.getAttribute('data-theme')==='light';
  return {
    tt:{ backgroundColor:L?'#ffffff':'#1a2235', titleColor:L?'#475569':'#94a3b8',
         bodyColor:L?'#0f172a':'#f1f5f9', borderColor:L?'#e2e8f0':'rgba(255,255,255,.1)',
         borderWidth:1, padding:10, cornerRadius:8 },
    grid: L?'rgba(0,0,0,.06)':'rgba(255,255,255,.04)'
  };
}
function startCountdown(seconds, onTick, onRefresh) {
  let count = seconds;
  return setInterval(()=>{ count--; onTick(count); if(count<=0){ count=seconds; onRefresh(); } }, 1000);
}
const CH = {};
function ensureChartBox(el, baseHeight) {
  let box = el.parentElement;
  if (!box || !box.classList.contains('chart-box')) {
    box = document.createElement('div');
    box.className = 'chart-box';
    el.parentNode.insertBefore(box, el);
    box.appendChild(el);
  }
  box.style.position = 'relative';
  box.style.width = '100%';
  box.style.height = `${baseHeight}px`;
  box.style.minHeight = `${baseHeight}px`;
  return box;
}
function mkChart(id, cfg) {
  if (typeof Chart === 'undefined') return;
  if (CH[id]) { CH[id].destroy(); delete CH[id]; }
  const el = document.getElementById(id);
  if (!el) return;
  const baseHeight = parseInt(el.getAttribute('height') || '220', 10);
  ensureChartBox(el, baseHeight);
  el.removeAttribute('height');
  el.style.display = 'block';
  el.style.position = 'absolute';
  el.style.inset = '0';
  el.style.width = '100%';
  el.style.height = '100%';
  el.style.maxWidth = '100%';
  el.style.maxHeight = '100%';
  CH[id] = new Chart(el, cfg);
  CH[id].resize();
  return CH[id];
}
function sortMonths(obj) {
  const mo=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return Object.fromEntries(Object.entries(obj).sort((a,b)=>{
    const [ma,ya]=a[0].split(' '); const [mb,yb]=b[0].split(' ');
    return ya!==yb?ya-yb:mo.indexOf(ma)-mo.indexOf(mb);
  }));
}
function monthKey(d) {
  const dt=new Date(d); if(isNaN(dt)) return null;
  return dt.toLocaleString('en-US',{month:'short'})+' '+dt.getFullYear();
}


// ════════════════════════════════════════════════════════════════
// TAILORED RFQ FORM BUILDER (EOT CRANE | JIB CRANE | HOIST)
// ════════════════════════════════════════════════════════════════
const HOIST_MAKE_OPTIONS_HTML = `
  <option value="Malgudi Make">Malgudi Make</option>
  <option value="Carl Stahl Craftsman Make">Carl Stahl Craftsman Make</option>
  <option value="Quote Both (Malgudi & Carl Stahl Craftsman)">Quote Both (Malgudi &amp; Carl Stahl Craftsman)</option>
  <option value="Other / Customer Specified">Other / Customer Specified</option>
`;

function renderScopeSelectCell(id, label, defaultScope = 'Vendor Scope') {
  const isCust = defaultScope === 'Customer Scope';
  return `<div><label style="font-size:0.68rem;color:var(--txt3);">${label}</label><select id="${id}" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Vendor Scope" ${isCust ? '' : 'selected'}>Vendor Scope</option><option value="Customer Scope" ${isCust ? 'selected' : ''}>Customer Scope</option></select></div>`;
}

const RFQ_PRODUCT_GALLERY = {
  eot: [
    { src: 'shared/sgeot_cad.jpg', title: 'Single Girder EOT Crane (SGEOT)' },
    { src: 'shared/rfq_dg_eot_1.jpg', title: 'Malgudi Twin Double Girder EOT Cranes' },
    { src: 'shared/rfq_dg_eot_2.png', title: 'Malgudi Double Girder EOT Load Handling' },
    { src: 'shared/rfq_dg_eot_3.png', title: 'Malgudi Dual-Bay Double Girder EOT System' },
    { src: 'shared/overhead_crane.jpg', title: 'Heavy Duty Double Girder EOT Crane' },
    { src: 'shared/single_girder_crane.jpg', title: 'Single Girder EOT Crane' },
    { src: 'shared/gantry_crane.jpg', title: 'Portable Gantry Crane / Goliath' },
    { src: 'shared/dgeot_cad.png', title: 'Double Girder Goliath Crane' }
  ],
  jib: [
    { src: 'shared/jib_manual.png', title: 'Manual Slewing Pillar Jib Crane' },
    { src: 'shared/jib_motorized.png', title: 'Motorized Slewing Pillar Jib Crane' },
    { src: 'shared/jib_crane.jpg', title: 'Pillar & Wall Mounted JIB Crane' }
  ],
  hoist: [
    { src: 'shared/hoists/carlstahl_es_chain_hoist.jpg', title: 'Carl Stahl Craftsman ES3 & ES2 Chain Hoists' },
    { src: 'shared/hoists/malgudi_swl5t_hoist.jpg', title: 'Malgudi SWL-5T Electric Wire Rope Hoist' },
    { src: 'shared/hoists/carlstahl_chain_hoist.jpg', title: 'Carl Stahl Craftsman Electric Chain Hoist' },
    { src: 'shared/hoists/carlstahl_st_wire_rope.jpg', title: 'Carl Stahl ST Series Wire Rope Hoist' },
    { src: 'shared/hoists/malgudi_dg_crab.jpg', title: 'Malgudi Double Girder Wire Rope Crab' }
  ],
  monorail: [
    { src: 'shared/rfq_monorail_2.jpg', title: '5 Ton Straight I-Beam Monorail System with Portal Frame' },
    { src: 'shared/rfq_monorail_1.jpg', title: 'Curved Monorail Overhead Track System with Electric Hoist' }
  ],
  kbk: [
    { src: 'shared/rfq_kbk_1.png', title: 'LCS Modular Workstation Overhead System' },
    { src: 'shared/rfq_kbk_2.jpg', title: 'LCS Enclosed Track & Chain Hoist' },
    { src: 'shared/kbk_crane.jpg', title: 'LCS Multi-Bridge Shopfloor Installation' }
  ]
};
const _rfqSliderState = {};
const _rfqSliderTimers = {};

function renderRfqGallerySlide(prefix, type, slideIdx = 0) {
  const slides = RFQ_PRODUCT_GALLERY[type] || RFQ_PRODUCT_GALLERY.eot;
  const idx = ((slideIdx % slides.length) + slides.length) % slides.length;
  const item = slides[idx];
  _rfqSliderState[prefix] = { type, idx, src: item.src };

  const imgEl = document.getElementById(prefix + '_sliderImg');
  const titleEl = document.getElementById(prefix + '_sliderTitle');
  const badgeEl = document.getElementById(prefix + '_sliderBadge');
  const countEl = document.getElementById(prefix + '_sliderCount');
  const prevBtn = document.getElementById(prefix + '_sliderPrev');
  const nextBtn = document.getElementById(prefix + '_sliderNext');

  if (imgEl) imgEl.src = item.src;
  if (titleEl) titleEl.textContent = item.title;
  if (badgeEl) badgeEl.textContent = type.toUpperCase() + ' SHOWCASE';
  if (countEl) countEl.textContent = `${idx + 1} / ${slides.length}`;
  if (prevBtn) prevBtn.style.visibility = slides.length > 1 ? 'visible' : 'hidden';
  if (nextBtn) nextBtn.style.visibility = slides.length > 1 ? 'visible' : 'hidden';

  if (_rfqSliderTimers[prefix]) clearInterval(_rfqSliderTimers[prefix]);
  if (slides.length > 1 && typeof setInterval === 'function') {
    _rfqSliderTimers[prefix] = setInterval(() => {
      if (!document.getElementById(prefix + '_sliderImg')) {
        clearInterval(_rfqSliderTimers[prefix]);
        return;
      }
      stepRfqGallery(prefix, 1);
    }, 3500);
  }
}

function stepRfqGallery(prefix, delta) {
  const st = _rfqSliderState[prefix] || { type: 'eot', idx: 0 };
  const hidden = document.getElementById(prefix + '_equipType');
  const activeType = (hidden && hidden.value) ? hidden.value : st.type;
  renderRfqGallerySlide(prefix, activeType, st.idx + delta);
}

function syncKbkHoistFromCt(prefix) {
  const ctEl = document.getElementById(prefix + '_kbk_ct_count');
  const hstEl = document.getElementById(prefix + '_kbk_hoist_count');
  if (!ctEl || !hstEl || hstEl.dataset.manual === '1') return;
  hstEl.value = ctEl.value;
}

function syncEotStructureScope(prefix, structVal) {
  const s = String(structVal || '').toLowerCase();
  const hasComplete = s.includes('complete structure');
  const hasGantry = hasComplete || s.includes('gantry');
  const hasBusbar = hasComplete || s.includes('bus bar');
  const hasRail = hasComplete || s.includes('rail');
  const setSc = (key, included) => {
    const el = document.getElementById(`${prefix}_eot_sc_${key}`);
    if (el) el.value = included ? 'Vendor Scope' : 'Customer Scope';
  };
  setSc('crane', true);
  setSc('busbar', hasBusbar);
  setSc('rail', hasRail);
  setSc('gantry', hasGantry);
}

function buildTailoredRfqHtml(prefix, defaultType, opts = {}) {
  if (!defaultType) defaultType = 'eot';
  const staffMode = !!opts.staffMode;
  const hideSubmit = !!opts.hideSubmit;
  const reqStar = staffMode ? '' : ' *';
  const companyInputAttr = staffMode
    ? `autocomplete="off" oninput="lookupStaffRfqCompany('${prefix}', this.value)"`
    : '';
  const todayIso = new Date().toISOString().slice(0, 10);
  const defaultOwner = (typeof getLoggedInLeadOwner === 'function' ? getLoggedInLeadOwner() : 'SALES') || 'SALES';

  const staffFieldsHtml = staffMode ? `
    <div class="rfq-form-grid" style="margin-top:0;margin-bottom:14px;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;">
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Inquiry Date</label>
        <input type="date" id="${prefix}_date" class="auth-input" value="${todayIso}" style="padding:8px 10px;font-size:0.8rem;">
      </div>
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Inquiry Status</label>
        <select id="${prefix}_status" class="auth-select" style="padding:8px 10px;font-size:0.8rem;">
          <option value="NEW">NEW</option>
          <option value="CONTACTED">CONTACTED</option>
          <option value="SITE VISIT REQ.">SITE VISIT REQ.</option>
          <option value="QUOTATION REQ." selected>QUOTATION REQ.</option>
          <option value="QUOTATION SHARED">QUOTATION SHARED</option>
          <option value="PO EXPECTED">PO EXPECTED</option>
          <option value="WIN">WIN</option>
          <option value="LOST">LOST</option>
          <option value="CLOSED">CLOSED</option>
          <option value="FAKE">FAKE</option>
          <option value="IRRELEVANT">IRRELEVANT</option>
        </select>
      </div>
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Lead Owner</label>
        <select id="${prefix}_owner" class="auth-select" style="padding:8px 10px;font-size:0.8rem;" onchange="var w=document.getElementById('${prefix}_ownerOtherWrap');if(w)w.style.display=this.value==='OTHER'?'block':'none';">
          <option value="SALES TEAM" ${(defaultOwner==='SALES TEAM'||defaultOwner==='SALES')?'selected':''}>SALES TEAM</option>
          <option value="MALLESH" ${defaultOwner==='MALLESH'?'selected':''}>MALLESH</option>
          <option value="RAVI" ${defaultOwner==='RAVI'?'selected':''}>RAVI</option>
          <option value="SALES_1" ${defaultOwner==='SALES_1'?'selected':''}>SALES_1</option>
          <option value="SALES_2" ${defaultOwner==='SALES_2'?'selected':''}>SALES_2</option>
          <option value="OTHER">OTHER (Specify)...</option>
        </select>
        <div id="${prefix}_ownerOtherWrap" style="display:none;margin-top:6px;">
          <input id="${prefix}_ownerOther" type="text" class="auth-input" placeholder="Owner name..." style="padding:7px 10px;font-size:0.8rem;">
        </div>
      </div>
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Lead Source</label>
        <select id="${prefix}_source" class="auth-select" style="padding:8px 10px;font-size:0.8rem;">
          <option value="MAIL" selected>MAIL / Direct Email</option>
          <option value="INDIAMART">INDIAMART</option>
          <option value="TRADEINDIA">TRADEINDIA</option>
          <option value="REFERENCE">REFERENCE</option>
          <option value="EXISTING CUS.">EXISTING CUSTOMER</option>
          <option value="DIRECT">DIRECT</option>
          <option value="WHATSAPP">WHATSAPP</option>
          <option value="PHONE">PHONE CALL</option>
          <option value="WEBSITE RFQ">WEBSITE RFQ</option>
          <option value="WEBSITE HOME RFQ">WEBSITE HOME RFQ</option>
          <option value="PORTAL SIGNUP">PORTAL SIGNUP</option>
        </select>
      </div>
    </div>
  ` : '';

  const submitBtnHtml = hideSubmit
    ? ''
    : `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;">
         <button type="button" class="auth-btn-submit" style="flex:1;margin-top:0;min-width:220px;" onclick="submitEquipmentRfq('${prefix}')">🚀 Submit Technical RFQ &amp; Generate Confirmation</button>
         <button type="button" class="btn-sm" style="background:rgba(59,130,246,0.14);color:var(--link-ink, #2563eb);border:1px solid rgba(59,130,246,0.4);font-weight:700;padding:10px 16px;" onclick="downloadTailoredRfqPdf('${prefix}', false)">📥 Download RFQ PDF</button>
       </div>`;

  return `
    <div style="margin-bottom:14px;">
      <label style="display:block;font-size:0.72rem;font-weight:800;color:var(--txt3);text-transform:uppercase;letter-spacing:0.6px;margin-bottom:8px;">
        1. Select Equipment Requirement Type
      </label>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;" id="${prefix}_typeTabs">
        <button type="button" onclick="switchRfqEquipType('${prefix}','eot')" id="${prefix}_tab_eot" class="auth-tab-btn ${defaultType==='eot'?'active':''}" style="border:1px solid var(--bdr2);border-radius:8px;padding:10px 8px;font-size:0.8rem;">
          🏗️ EOT / Gantry
        </button>
        <button type="button" onclick="switchRfqEquipType('${prefix}','jib')" id="${prefix}_tab_jib" class="auth-tab-btn ${defaultType==='jib'?'active':''}" style="border:1px solid var(--bdr2);border-radius:8px;padding:10px 8px;font-size:0.8rem;">
          🔄 JIB Crane
        </button>
        <button type="button" onclick="switchRfqEquipType('${prefix}','hoist')" id="${prefix}_tab_hoist" class="auth-tab-btn ${defaultType==='hoist'?'active':''}" style="border:1px solid var(--bdr2);border-radius:8px;padding:10px 8px;font-size:0.8rem;">
          ⛓️ Electric Hoist
        </button>
        <button type="button" onclick="switchRfqEquipType('${prefix}','monorail')" id="${prefix}_tab_monorail" class="auth-tab-btn ${defaultType==='monorail'?'active':''}" style="border:1px solid var(--bdr2);border-radius:8px;padding:10px 8px;font-size:0.8rem;">
          🚋 Monorail System
        </button>
        <button type="button" onclick="switchRfqEquipType('${prefix}','kbk')" id="${prefix}_tab_kbk" class="auth-tab-btn ${defaultType==='kbk'?'active':''}" style="border:1px solid var(--bdr2);border-radius:8px;padding:10px 8px;font-size:0.8rem;">
          📐 LCS
        </button>
        <button type="button" onclick="switchRfqEquipType('${prefix}','other')" id="${prefix}_tab_other" class="auth-tab-btn ${defaultType==='other'?'active':''}" style="border:1px solid var(--bdr2);border-radius:8px;padding:10px 8px;font-size:0.8rem;">
          ⚙️ Other / Spares
        </button>
      </div>
      <input type="hidden" id="${prefix}_equipType" value="${defaultType}">
    </div>

    <!-- TOP SLIDING PRODUCT SHOWCASE -->
    <div class="rfq-product-slider" id="${prefix}_productSlider">
      <div class="rfq-slider-thumb">
        <img id="${prefix}_sliderImg" src="${(RFQ_PRODUCT_GALLERY[defaultType] || RFQ_PRODUCT_GALLERY.eot)[0].src}" alt="Product Preview">
      </div>
      <div class="rfq-slider-meta">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:3px;flex-wrap:wrap;">
          <span id="${prefix}_sliderBadge" style="font-size:0.65rem;font-weight:800;letter-spacing:0.6px;padding:2px 8px;border-radius:12px;background:rgba(59,130,246,0.18);color:var(--link-ink);border:1px solid rgba(59,130,246,0.35);">${defaultType.toUpperCase()} SHOWCASE</span>
          <span id="${prefix}_sliderCount" style="font-size:0.7rem;color:var(--txt3);font-family:var(--mono);">1 / ${(RFQ_PRODUCT_GALLERY[defaultType] || RFQ_PRODUCT_GALLERY.eot).length}</span>
        </div>
        <div id="${prefix}_sliderTitle" style="font-size:0.9rem;font-weight:800;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${(RFQ_PRODUCT_GALLERY[defaultType] || RFQ_PRODUCT_GALLERY.eot)[0].title}</div>
        <div style="font-size:0.72rem;color:var(--txt2);margin-top:2px;">Small product image &amp; Malgudi letterhead are included automatically when you download RFQ PDF.</div>
      </div>
      <div class="rfq-slider-nav">
        <button type="button" id="${prefix}_sliderPrev" class="rfq-slide-arrow" onclick="stepRfqGallery('${prefix}',-1)" title="Previous Image">‹</button>
        <button type="button" id="${prefix}_sliderNext" class="rfq-slide-arrow" onclick="stepRfqGallery('${prefix}',1)" title="Next Image">›</button>
      </div>
    </div>

    <!-- CONTACT & SITE DETAILS -->
    <div class="rfq-form-grid" style="margin-top:0;margin-bottom:14px;">
      <div class="auth-form-group" style="margin-bottom:0;position:relative;">
        <label>Company Name *</label>
        <input type="text" id="${prefix}_company" class="auth-input" ${companyInputAttr} placeholder="e.g. Apex Heavy Engineering / Zenith Logistics">
        ${staffMode ? `<div id="${prefix}_suggestBox" class="rfq-suggest-box"></div><div id="${prefix}_historyNote" style="display:none;font-size:0.7rem;color:#10b981;font-weight:600;margin-top:4px;"></div>` : ''}
      </div>
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Contact Person${reqStar}</label>
        <input type="text" id="${prefix}_contact" class="auth-input" placeholder="Your Name / Contact Person">
      </div>
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Phone / WhatsApp${reqStar}</label>
        <input type="tel" id="${prefix}_phone" class="auth-input" placeholder="+91 98XXXXXXXX">
      </div>
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Email Address</label>
        <input type="email" id="${prefix}_email" class="auth-input" placeholder="engineer@company.com">
      </div>
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Location (Site / City)${reqStar}</label>
        <input type="text" id="${prefix}_location" class="auth-input" placeholder="e.g. Chakan, Pune">
      </div>
      <div class="auth-form-group" style="margin-bottom:0;position:relative;">
        <label>State</label>
        <input type="text" id="${prefix}_state" class="auth-input" autocomplete="off" placeholder="e.g. Maharashtra"
          onfocus="onStateInputSuggest('${prefix}_state','${prefix}_stateSuggestBox',true)"
          oninput="onStateInputSuggest('${prefix}_state','${prefix}_stateSuggestBox',true)"
          onkeydown="onStateInputKeydown(event,'${prefix}_state','${prefix}_stateSuggestBox')"
          onblur="setTimeout(function(){hideStateSuggestBox('${prefix}_stateSuggestBox');},150)">
        <div id="${prefix}_stateSuggestBox" class="rfq-suggest-box"></div>
      </div>
    </div>

    ${staffFieldsHtml}

    <!-- PANEL A: EOT CRANE DETAILS -->
    <div id="${prefix}_panel_eot" style="display:${defaultType==='eot'?'block':'none'};background:var(--s2);border:1px solid var(--bdr);border-radius:10px;padding:14px;margin-bottom:14px;">
      <div style="font-size:0.75rem;font-weight:800;color:var(--link-ink, #2563eb);text-transform:uppercase;letter-spacing:0.6px;margin-bottom:10px;">
        🏗️ EOT / Gantry Crane Technical Specifications
      </div>
      <div class="rfq-form-grid" style="margin-top:0;gap:10px;">
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>Crane Type</label>
          <select id="${prefix}_eot_subtype" class="auth-select" onchange="syncEotImageBySubtype('${prefix}')">
            <option value="Single Girder EOT Crane">Single Girder EOT Crane</option>
            <option value="Double Girder EOT Crane">Double Girder EOT Crane</option>
            <option value="Portable Gantry Crane">Portable Gantry Crane</option>
            <option value="Goliath">Goliath</option>
            <option value="Underslung Crane">Underslung Crane</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>1. SWL (Capacity in Tons) *</label>
          <input type="text" id="${prefix}_eot_swl" class="auth-input" placeholder="e.g. 10 Ton">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>1b. Qty (Nos.)</label>
          <input type="text" id="${prefix}_eot_qty" class="auth-input" placeholder="e.g. 1 / 2 Nos.">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>2. Span (Meters)</label>
          <input type="text" id="${prefix}_eot_span" class="auth-input" placeholder="e.g. 22.5 m">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>3. Travel Length (Meters)</label>
          <input type="text" id="${prefix}_eot_travel" class="auth-input" placeholder="e.g. 40 m">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>4. Height of Lift (HOL, m)</label>
          <input type="text" id="${prefix}_eot_hol" class="auth-input" placeholder="e.g. 9 m">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>5. Duty Class (IS/ISO Standard)</label>
          <select id="${prefix}_eot_duty" class="auth-select">
            <option value="Class II / M5 (Medium Duty)">Class II / M5 (Medium Duty)</option>
            <option value="Class I / M3 (Light Duty)">Class I / M3 (Light Duty)</option>
            <option value="Class III / M6 (Heavy Duty)">Class III / M6 (Heavy Duty)</option>
            <option value="Class IV / M7-M8 (Extra Heavy)">Class IV / M7-M8 (Extra Heavy)</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>6. Supply Scope (Structure)</label>
          <select id="${prefix}_eot_struct" class="auth-select" onchange="syncEotStructureScope('${prefix}', this.value)">
            <option value="Crane">Crane</option>
            <option value="Crane, Bus bar, Rail, Gantry">Crane, Bus bar, Rail, Gantry</option>
            <option value="Crane, Bus bar">Crane, Bus bar</option>
            <option value="Crane, Rail">Crane, Rail</option>
            <option value="Crane with Complete Structure">Crane with Complete Structure</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>6b. Hoist Make</label>
          <select id="${prefix}_eot_hoist_make" class="auth-select">
            ${HOIST_MAKE_OPTIONS_HTML}
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>7. Control Type</label>
          <select id="${prefix}_eot_ctrl" class="auth-select">
            <option value="Pendant + Radio Remote">Pendant + Radio Remote</option>
            <option value="Pendant Control">Pendant Control</option>
            <option value="Radio Remote Control">Radio Remote Control</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>8a. Bay: Multiple Cranes?</label>
          <select id="${prefix}_eot_bay_multi" class="auth-select">
            <option value="No (Single Crane in Bay)">No (Single Crane in Bay)</option>
            <option value="Yes (Multiple Cranes in Bay - Anti-collision req.)">Yes (Anti-Collision Required)</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>8b. Future Crane Provision?</label>
          <select id="${prefix}_eot_bay_future" class="auth-select">
            <option value="No">No</option>
            <option value="Yes (Future provision planned - Anti-collision)">Yes (Anti-Collision Provision)</option>
          </select>
        </div>
      </div>
      <div style="font-size:0.72rem;font-weight:700;color:var(--txt3);text-transform:uppercase;margin:12px 0 6px;">Scope of Supply (Full Breakdown)</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;">
        ${renderScopeSelectCell(prefix + '_eot_sc_crane', 'Crane', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_eot_sc_hoist', 'Hoist', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_eot_sc_busbar', 'Bus bar', 'Customer Scope')}
        ${renderScopeSelectCell(prefix + '_eot_sc_rail', 'Rail', 'Customer Scope')}
        ${renderScopeSelectCell(prefix + '_eot_sc_gantry', 'Gantry / Structure', 'Customer Scope')}
        ${renderScopeSelectCell(prefix + '_eot_sc_trans', 'Transportation', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_eot_sc_inst', 'Installation', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_eot_sc_hydra', 'Forklift / Hydra / Unloading', 'Customer Scope')}
      </div>
    </div>

    <!-- PANEL B: JIB CRANE DETAILS -->
    <div id="${prefix}_panel_jib" style="display:${defaultType==='jib'?'block':'none'};background:var(--s2);border:1px solid var(--bdr);border-radius:10px;padding:14px;margin-bottom:14px;">
      <div style="font-size:0.75rem;font-weight:800;color:var(--purple);text-transform:uppercase;letter-spacing:0.6px;margin-bottom:10px;">
        🔄 JIB Crane Technical Specifications
      </div>
      <div class="rfq-form-grid" style="margin-top:0;gap:10px;">
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>1. SWL (Capacity in Tons) *</label>
          <input type="text" id="${prefix}_jib_swl" class="auth-input" placeholder="e.g. 0.5 Ton / 2 Ton">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>1b. Qty (Nos.)</label>
          <input type="text" id="${prefix}_jib_qty" class="auth-input" placeholder="e.g. 1 / 2 Nos.">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>2. Jib Arm Span (m) (Rail / I-Beam)</label>
          <input type="text" id="${prefix}_jib_span" class="auth-input" placeholder="e.g. 4 m">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>3. Height of Lift (HOL, m)</label>
          <input type="text" id="${prefix}_jib_hol" class="auth-input" placeholder="e.g. 4.5 m">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>4. Rotation Angle (°)</label>
          <select id="${prefix}_jib_angle" class="auth-select">
            <option value="360°">360° Full Slewing</option>
            <option value="270°">270° Slewing</option>
            <option value="180°">180° Slewing</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>5. Rotation Type</label>
          <select id="${prefix}_jib_rot" class="auth-select" onchange="syncJibImageByRotation('${prefix}')">
            <option value="Manual">Manual Slewing</option>
            <option value="Motorized">Motorized Slewing</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>6. Control Type</label>
          <select id="${prefix}_jib_ctrl" class="auth-select">
            <option value="Pendant">Pendant Control</option>
            <option value="Radio Remote">Radio Remote Control</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>7. Type of JIB Crane</label>
          <select id="${prefix}_jib_mount" class="auth-select">
            <option value="Pillar Mounted Jib Crane">Pillar Mounted Jib Crane</option>
            <option value="Wall Mounted Jib Crane">Wall Mounted Jib Crane</option>
            <option value="Wall Travelling Jib Crane">Wall Travelling Jib Crane</option>
            <option value="Articulating Jib Crane">Articulating Jib Crane</option>
            <option value="Portable Jib Crane">Portable Jib Crane</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>8. Hoist Trolley</label>
          <select id="${prefix}_jib_trolley" class="auth-select">
            <option value="Power Trolley">Power Trolley</option>
            <option value="Manual">Manual Push/Pull</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>8b. Hoist Make</label>
          <select id="${prefix}_jib_hoist_make" class="auth-select">
            ${HOIST_MAKE_OPTIONS_HTML}
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>9. Operating Environment</label>
          <select id="${prefix}_jib_env" class="auth-select">
            <option value="Indoor">Indoor</option>
            <option value="Outdoor">Outdoor</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>10. Ship / Delivery Location</label>
          <input type="text" id="${prefix}_jib_ship" class="auth-input" placeholder="e.g. Bhosari MIDC, Pune">
        </div>
      </div>
      <div style="font-size:0.72rem;font-weight:700;color:var(--txt3);text-transform:uppercase;margin:12px 0 6px;">Scope of Supply (Full Breakdown)</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;">
        ${renderScopeSelectCell(prefix + '_jib_sc_crane', 'Crane / Pillar / Arm', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_jib_sc_hoist', 'Hoist', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_jib_sc_trans', 'Transportation', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_jib_sc_inst', 'Installation', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_jib_sc_hydra', 'Forklift / Hydra / Unloading', 'Customer Scope')}
      </div>
    </div>

    <!-- PANEL C: HOIST DETAILS -->
    <div id="${prefix}_panel_hoist" style="display:${defaultType==='hoist'?'block':'none'};background:var(--s2);border:1px solid var(--bdr);border-radius:10px;padding:14px;margin-bottom:14px;">
      <div style="font-size:0.75rem;font-weight:800;color:var(--green);text-transform:uppercase;letter-spacing:0.6px;margin-bottom:10px;">
        ⛓️ Electric Hoist Technical Specifications
      </div>
      <div class="rfq-form-grid" style="margin-top:0;gap:10px;">
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>1. SWL (Capacity in Tons) *</label>
          <input type="text" id="${prefix}_hst_swl" class="auth-input" placeholder="e.g. 2 Ton / 5 Ton">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>1b. Qty (Nos.)</label>
          <input type="text" id="${prefix}_hst_qty" class="auth-input" placeholder="e.g. 1 / 2 Nos.">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>2. Height of Lift (HOL, m)</label>
          <input type="text" id="${prefix}_hst_hol" class="auth-input" placeholder="e.g. 6 m">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>3. Hoist Type</label>
          <select id="${prefix}_hst_type" class="auth-select" onchange="syncHoistTrolleyDefault('${prefix}')">
            <option value="Electric Wire Rope Hoist">Electric Wire Rope Hoist</option>
            <option value="Electric Chain Hoist">Electric Chain Hoist</option>
            <option value="Other">Other</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>3b. Hoist Make</label>
          <select id="${prefix}_hst_make" class="auth-select" onchange="syncHoistTrolleyDefault('${prefix}')">
            ${HOIST_MAKE_OPTIONS_HTML}
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>4. Right/Left Movement (Trolley)</label>
          <select id="${prefix}_hst_trolley" class="auth-select">
            <option value="Power Trolley">Power Trolley (Motorized)</option>
            <option value="Manual Push/Pull">Manual Push / Pull Trolley</option>
            <option value="N/A">N/A</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>5. Beam Type</label>
          <select id="${prefix}_hst_beam" class="auth-select" onchange="syncHoistTrolleyDefault('${prefix}')">
            <option value="ISMB Beam">ISMB Beam (Specify Flange Width)</option>
            <option value="No ISMB (Other Support Structure)">No ISMB (Other Support Structure)</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>ISMB Flange Width (mm) / Support Note</label>
          <input type="text" id="${prefix}_hst_beam_mm" class="auth-input" placeholder="e.g. ISMB 250 / 125mm width">
        </div>
      </div>
      <div style="font-size:0.72rem;font-weight:700;color:var(--txt3);text-transform:uppercase;margin:12px 0 6px;">Scope of Supply (Full Breakdown)</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;">
        ${renderScopeSelectCell(prefix + '_hst_sc_hoist', 'Hoist', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_hst_sc_busbar', 'Festoon / Power Supply', 'Customer Scope')}
        ${renderScopeSelectCell(prefix + '_hst_sc_trans', 'Transportation', 'Customer Scope')}
        ${renderScopeSelectCell(prefix + '_hst_sc_inst', 'Installation', 'Customer Scope')}
        ${renderScopeSelectCell(prefix + '_hst_sc_hydra', 'Forklift / Hydra / Unloading', 'Customer Scope')}
      </div>
    </div>

    <!-- PANEL D: MONORAIL SYSTEM DETAILS -->
    <div id="${prefix}_panel_monorail" style="display:${defaultType==='monorail'?'block':'none'};background:var(--s2);border:1px solid var(--bdr);border-radius:10px;padding:14px;margin-bottom:14px;">
      <div style="font-size:0.75rem;font-weight:800;color:var(--amber);text-transform:uppercase;letter-spacing:0.6px;margin-bottom:10px;">
        🚋 Monorail System Technical Specifications
      </div>
      <div class="rfq-form-grid" style="margin-top:0;gap:10px;">
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>1. Type</label>
          <select id="${prefix}_mono_subtype" class="auth-select">
            <option value="Monorail System">Monorail System</option>
            <option value="Straight Monorail System">Straight Monorail System</option>
            <option value="Curved Monorail System">Curved Monorail System</option>
            <option value="Underslung Monorail System">Underslung Monorail System</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>2. Capacity (KG / Tons) *</label>
          <input type="text" id="${prefix}_mono_swl" class="auth-input" placeholder="e.g. 5000KG / 5 Ton">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>3. Hoists Make</label>
          <select id="${prefix}_mono_hoist_make" class="auth-select">
            ${HOIST_MAKE_OPTIONS_HTML}
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>4. Hoist Scope</label>
          <select id="${prefix}_mono_sc_hoist" class="auth-select">
            <option value="Vendor Scope" selected>Vendor Scope</option>
            <option value="Customer Scope">Customer Scope</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>5. Lifting Height (HOL, Mtr)</label>
          <input type="text" id="${prefix}_mono_hol" class="auth-input" placeholder="e.g. 4 Mtr">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>6. Bay Length (Mtr)</label>
          <input type="text" id="${prefix}_mono_bay" class="auth-input" placeholder="e.g. 12 Mtr">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>7. QTY (Nos.)</label>
          <input type="text" id="${prefix}_mono_qty" class="auth-input" placeholder="e.g. 1 Nos.">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>8. No. of Columns</label>
          <input type="text" id="${prefix}_mono_cols" class="auth-input" placeholder="e.g. 4 Nos. / Not Req.">
        </div>
      </div>
      <div style="font-size:0.72rem;font-weight:700;color:var(--txt3);text-transform:uppercase;margin:12px 0 6px;">Scope of Supply (Monorail)</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;">
        ${renderScopeSelectCell(prefix + '_mono_sc_beam', 'Beam / Track', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_mono_sc_cols', 'Columns / Structure', 'Customer Scope')}
        ${renderScopeSelectCell(prefix + '_mono_sc_busbar', 'Bus bar / Festoon', 'Customer Scope')}
        ${renderScopeSelectCell(prefix + '_mono_sc_trans', 'Transportation', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_mono_sc_inst', 'Installation', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_mono_sc_hydra', 'Forklift / Hydra / Unloading', 'Customer Scope')}
      </div>
    </div>

    <!-- PANEL E: LCS LIGHT CRANE SYSTEM -->
    <div id="${prefix}_panel_kbk" style="display:${defaultType==='kbk'?'block':'none'};background:var(--s2);border:1px solid var(--bdr);border-radius:10px;padding:14px;margin-bottom:14px;">
      <div style="font-size:0.75rem;font-weight:800;color:#22d3ee;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:10px;">
        📐 LCS Light Crane System Technical Specifications
      </div>
      <div class="rfq-form-grid" style="margin-top:0;gap:10px;">
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>1. Type Of Crane</label>
          <select id="${prefix}_kbk_subtype" class="auth-select">
            <option value="LCS">LCS</option>
            <option value="LCS Single Girder">LCS Single Girder</option>
            <option value="LCS Double Girder">LCS Double Girder</option>
            <option value="LCS Monorail">LCS Monorail</option>
            <option value="LCS Light Crane System">LCS Light Crane System</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>2. Crane Capacity (SWL) *</label>
          <input type="text" id="${prefix}_kbk_swl" class="auth-input" placeholder="e.g. 1000KG / 1 Ton">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>3. Span / Width (Mtr)</label>
          <input type="text" id="${prefix}_kbk_span" class="auth-input" placeholder="e.g. 6 MTR">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>4. Height (Mtr)</label>
          <input type="text" id="${prefix}_kbk_height" class="auth-input" placeholder="e.g. 4 MTR">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>5. Bay Length (Mtr)</label>
          <input type="text" id="${prefix}_kbk_bay" class="auth-input" placeholder="e.g. 60 MTR">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>6. Operation (Control)</label>
          <select id="${prefix}_kbk_op" class="auth-select">
            <option value="Pendant Push Button Control">Pendant Push Button Control</option>
            <option value="Radio Remote Control (RRC)">Radio Remote Control (RRC)</option>
            <option value="Pendant Push Button Control / RRC">Pendant Push Button Control / RRC</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>7. Location</label>
          <select id="${prefix}_kbk_loc" class="auth-select">
            <option value="Indoor">Indoor</option>
            <option value="Outdoor">Outdoor</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>8. Number of CT</label>
          <input type="text" id="${prefix}_kbk_ct_count" class="auth-input" oninput="syncKbkHoistFromCt('${prefix}')" placeholder="e.g. 3 Nos.">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label style="display:flex;justify-content:space-between;align-items:center;">
            <span>9. Number of Hoist</span>
            <button type="button" onclick="var h=document.getElementById('${prefix}_kbk_hoist_count'),c=document.getElementById('${prefix}_kbk_ct_count');if(h&&c){h.dataset.manual='';h.value=c.value;}" style="background:none;border:none;color:var(--link-ink, #2563eb);font-size:0.66rem;font-weight:700;cursor:pointer;padding:0;" title="Reset Number of Hoist equal to Number of CT">↺ = No. of CT</button>
          </label>
          <input type="text" id="${prefix}_kbk_hoist_count" class="auth-input" oninput="this.dataset.manual=this.value.trim()?'1':'';" placeholder="Auto = No. of CT (or type manually)">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>9b. Hoist Make</label>
          <select id="${prefix}_kbk_hoist_make" class="auth-select">
            ${HOIST_MAKE_OPTIONS_HTML}
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>10. Long Travel</label>
          <select id="${prefix}_kbk_lt" class="auth-select">
            <option value="Manual">Manual</option>
            <option value="Motorized">Motorized</option>
            <option value="Manual / Motorized">Manual / Motorized</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>11. Cross Travel</label>
          <select id="${prefix}_kbk_ct" class="auth-select">
            <option value="Manual">Manual</option>
            <option value="Motorized">Motorized</option>
            <option value="Manual / Motorized">Manual / Motorized</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>12. Qty (Nos.)</label>
          <input type="text" id="${prefix}_kbk_qty" class="auth-input" placeholder="e.g. 1 Nos.">
        </div>
      </div>
      <div style="font-size:0.72rem;font-weight:700;color:var(--txt3);text-transform:uppercase;margin:12px 0 6px;">LCS Crane Structure (Scope of Supply)</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;">
        ${renderScopeSelectCell(prefix + '_kbk_sc_col', 'Column', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_kbk_sc_crossbeam', 'Cross Support Beam', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_kbk_sc_runway', 'Runway Support Beam', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_kbk_sc_hardware', 'Hardware', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_kbk_sc_surface', 'Surface Treatment', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_kbk_sc_trans', 'Transportation', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_kbk_sc_inst', 'Installation', 'Vendor Scope')}
        ${renderScopeSelectCell(prefix + '_kbk_sc_hydra', 'Forklift / Hydra / Unloading', 'Customer Scope')}
      </div>
    </div>

    <!-- SECTION: OTHER / SPARES / CUSTOM REQUIREMENT -->
    <div id="${prefix}_panel_other" style="display:${defaultType==='other'?'block':'none'};">
      <div class="auth-section-lbl" style="margin:6px 0 8px;">2. Other / Custom Requirement Details</div>
      <div class="auth-grid" style="margin-bottom:10px;">
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>Item / Requirement Title *</label>
          <input id="${prefix}_other_title" type="text" class="auth-input" placeholder="e.g. Foundation Bolts, Nuts &amp; Templates / Wheels / AMC">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>Category</label>
          <select id="${prefix}_other_cat" class="auth-select">
            <option value="Spares &amp; Components">Spares &amp; Components</option>
            <option value="Foundation Bolts / Hardware">Foundation Bolts / Hardware</option>
            <option value="Service / AMC / Repair">Service / AMC / Repair</option>
            <option value="Rail / Gantry / DSL Busbar">Rail / Gantry / DSL Busbar</option>
            <option value="Crane Modification / Shifting">Crane Modification / Shifting</option>
            <option value="Other Custom Requirement">Other Custom Requirement</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>Quantity / UOM</label>
          <input id="${prefix}_other_qty" type="text" class="auth-input" placeholder="e.g. 2 Sets / 16 Nos">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>Delivery / Site Location</label>
          <input id="${prefix}_other_ship" type="text" class="auth-input" placeholder="e.g. Pune Plant / Engine Assembly">
        </div>
        <div class="auth-form-group span-full" style="margin-bottom:0;">
          <label>Technical Specifications / Drawing Reference</label>
          <textarea id="${prefix}_other_specs" class="auth-textarea" rows="2" placeholder="Describe exact requirement, drawing numbers, dimensions, material grade, etc."></textarea>
        </div>
      </div>
    </div>

    <div class="auth-form-group" style="margin-bottom:10px;">
      <label>${staffMode ? 'Custom Capacity / Additional Remarks (used directly if SWL/Span fields left blank)' : 'Additional Remarks / Timeline'}</label>
      <textarea id="${prefix}_remarks" class="auth-textarea" rows="2" placeholder="${staffMode ? 'Additional notes, delivery timeline, or full specs summary' : 'Any special site conditions, flameproof requirements, or priority timeline'}"></textarea>
    </div>
    ${submitBtnHtml}
    <div id="${prefix}_feedback" style="margin-top:12px;display:none;"></div>
  `;
}

function switchRfqEquipType(prefix, type) {
  const hidden = document.getElementById(prefix + '_equipType');
  if (hidden) hidden.value = type;
  ['eot', 'jib', 'hoist', 'monorail', 'kbk', 'other'].forEach(t => {
    const p = document.getElementById(prefix + '_panel_' + t);
    const b = document.getElementById(prefix + '_tab_' + t);
    if (p) p.style.display = (t === type) ? 'block' : 'none';
    if (b) b.classList.toggle('active', t === type);
  });
  let initialSlide = 0;
  if (type === 'eot') {
    const subEl = document.getElementById(prefix + '_eot_subtype');
    if (subEl && /double|dgeot/i.test(subEl.value || '')) initialSlide = 1;
  } else if (type === 'jib') {
    const rotEl = document.getElementById(prefix + '_jib_rot');
    if (rotEl && /motor/i.test(rotEl.value || '')) initialSlide = 1;
  }
  renderRfqGallerySlide(prefix, type, initialSlide);
}

function collectTailoredRfqData(prefix) {
  const getVal = (id) => {
    const el = document.getElementById(prefix + '_' + id);
    return el ? el.value.trim() : '';
  };

  const type = getVal('equipType') || 'eot';
  const company = getVal('company');
  const contact = getVal('contact');
  const phone = getVal('phone');
  const email = getVal('email');
  const location = getVal('location');
  const state = getVal('state');
  const userRemarks = getVal('remarks');
  const date = getVal('date') || new Date().toISOString().slice(0, 10);
  const status = getVal('status') || 'QUOTATION REQ.';
  const rawOwner = getVal('owner') || 'SALES';
  const owner = rawOwner === 'OTHER' ? (getVal('ownerOther').toUpperCase() || 'OTHER') : rawOwner;
  const source = getVal('source') || 'MAIL';

  let productType = '';
  let specsSummary = '';
  let scopeSummary = '';
  let waMessage = '';
  let hasTypedSpecs = false;
  let specRows = [];
  let scopeRows = [];
  let scopeTitle = 'SCOPE OF SUPPLY';

  if (type === 'eot') {
    productType = getVal('eot_subtype') || 'EOT Crane';
    const rawSwl = getVal('eot_swl'), rawQty = getVal('eot_qty'), rawSpan = getVal('eot_span'), rawTravel = getVal('eot_travel'), rawHol = getVal('eot_hol');
    hasTypedSpecs = !!(rawSwl || rawQty || rawSpan || rawTravel || rawHol);
    const swl = rawSwl || 'N/A', qty = rawQty || '1', span = rawSpan || 'N/A', travel = rawTravel || 'N/A', hol = rawHol || 'N/A';
    const duty = getVal('eot_duty');
    const struct = getVal('eot_struct');
    const hoistMake = getVal('eot_hoist_make') || 'Malgudi Make';
    const ctrl = getVal('eot_ctrl');
    const bayMulti = getVal('eot_bay_multi');
    const bayFuture = getVal('eot_bay_future');

    specsSummary = `${rawQty ? `Qty: ${qty} | ` : ''}SWL: ${swl} | Span: ${span} | Travel: ${travel} | HOL: ${hol} | Duty: ${duty} | Hoist Make: ${hoistMake} | Control: ${ctrl} | Supply: ${struct}`;
    scopeSummary = `Supply: ${struct} | Hoist Make: ${hoistMake} | Bay Multi: ${bayMulti}, Future: ${bayFuture} | Scope -> Crane(${getVal('eot_sc_crane')}), Hoist(${getVal('eot_sc_hoist')}), Bus bar(${getVal('eot_sc_busbar')}), Rail(${getVal('eot_sc_rail')}), Gantry(${getVal('eot_sc_gantry')}), Trans(${getVal('eot_sc_trans')}), Inst(${getVal('eot_sc_inst')}), Hydra(${getVal('eot_sc_hydra')})`;
    specRows = [
      { label: 'Crane Type', value: productType },
      { label: 'SWL (Capacity)', value: swl },
      { label: 'Qty (Nos.)', value: qty },
      { label: 'Span', value: span },
      { label: 'Travel Length', value: travel },
      { label: 'Height of Lift (HOL)', value: hol },
      { label: 'Duty Class', value: duty },
      { label: 'Supply Scope (Structure)', value: struct },
      { label: 'Hoist Make', value: hoistMake },
      { label: 'Control Type', value: ctrl },
      { label: 'Bay: Multiple Cranes', value: bayMulti },
      { label: 'Future Crane Provision', value: bayFuture }
    ];
    scopeRows = [
      { label: 'Crane', value: getVal('eot_sc_crane') },
      { label: 'Hoist', value: getVal('eot_sc_hoist') },
      { label: 'Bus bar', value: getVal('eot_sc_busbar') },
      { label: 'Rail', value: getVal('eot_sc_rail') },
      { label: 'Gantry / Structure', value: getVal('eot_sc_gantry') },
      { label: 'Transportation', value: getVal('eot_sc_trans') },
      { label: 'Installation', value: getVal('eot_sc_inst') },
      { label: 'Forklift / Hydra / Unloading', value: getVal('eot_sc_hydra') }
    ];

    waMessage = `*EOT CRANE RFQ - ${company}*\n` +
      `1. SWL: ${swl} | Qty: ${qty}\n2. Span: ${span}\n3. Travel Length: ${travel}\n4. HOL: ${hol}\n` +
      `5. Duty Class: ${duty}\n6. Location: ${location} (${state})\n` +
      `7. Supply Scope: ${struct}\n8. Hoist Make: ${hoistMake}\n9. Bay: ${bayMulti} | Future: ${bayFuture}\n10. Control: ${ctrl}\n` +
      `*Scope:* Crane(${getVal('eot_sc_crane')}), Hoist(${getVal('eot_sc_hoist')}), Bus bar(${getVal('eot_sc_busbar')}), Rail(${getVal('eot_sc_rail')}), Gantry(${getVal('eot_sc_gantry')}), Trans(${getVal('eot_sc_trans')}), Inst(${getVal('eot_sc_inst')}), Hydra(${getVal('eot_sc_hydra')})`;
  } else if (type === 'jib') {
    productType = 'Jib Crane';
    const rawSwl = getVal('jib_swl'), rawQty = getVal('jib_qty'), rawSpan = getVal('jib_span'), rawHol = getVal('jib_hol');
    hasTypedSpecs = !!(rawSwl || rawQty || rawSpan || rawHol);
    const swl = rawSwl || 'N/A', qty = rawQty || '1', span = rawSpan || 'N/A', hol = rawHol || 'N/A';
    const angle = getVal('jib_angle');
    const rot = getVal('jib_rot');
    const ctrl = getVal('jib_ctrl');
    const mount = getVal('jib_mount');
    const trolley = getVal('jib_trolley');
    const hoistMake = getVal('jib_hoist_make') || 'Malgudi Make';
    const env = getVal('jib_env');
    const ship = getVal('jib_ship') || location;

    specsSummary = `${rawQty ? `Qty: ${qty} | ` : ''}SWL: ${swl} | Arm Span: ${span} | HOL: ${hol} | Angle: ${angle} (${rot}) | Mount: ${mount} | Hoist Make: ${hoistMake} | Trolley: ${trolley} | Control: ${ctrl} | Env: ${env}`;
    scopeSummary = `Hoist Make: ${hoistMake} | Ship Loc: ${ship} | Scope -> Crane(${getVal('jib_sc_crane')}), Hoist(${getVal('jib_sc_hoist')}), Trans(${getVal('jib_sc_trans')}), Inst(${getVal('jib_sc_inst')}), Hydra(${getVal('jib_sc_hydra')})`;
    specRows = [
      { label: 'Crane Type', value: 'JIB Crane' },
      { label: 'SWL (Capacity)', value: swl },
      { label: 'Qty (Nos.)', value: qty },
      { label: 'Jib Arm Span', value: span },
      { label: 'Height of Lift (HOL)', value: hol },
      { label: 'Rotation Angle & Type', value: `${angle} (${rot})` },
      { label: 'JIB Crane Type', value: mount },
      { label: 'Hoist Trolley', value: trolley },
      { label: 'Hoist Make', value: hoistMake },
      { label: 'Control Type', value: ctrl },
      { label: 'Operating Environment', value: env },
      { label: 'Ship / Delivery Location', value: ship || '-' }
    ];
    scopeRows = [
      { label: 'Crane / Pillar / Arm', value: getVal('jib_sc_crane') },
      { label: 'Hoist', value: getVal('jib_sc_hoist') },
      { label: 'Transportation', value: getVal('jib_sc_trans') },
      { label: 'Installation', value: getVal('jib_sc_inst') },
      { label: 'Forklift / Hydra / Unloading', value: getVal('jib_sc_hydra') }
    ];

    waMessage = `*JIB CRANE RFQ - ${company}*\n` +
      `1. SWL: ${swl} | Qty: ${qty}\n2. Jib Arm Span: ${span}\n3. HOL: ${hol}\n4. Angle: ${angle} (${rot})\n` +
      `5. Control: ${ctrl}\n6. Type: ${mount}\n7. Hoist: ${trolley} (${hoistMake})\n8. Env: ${env}\n9. Ship Loc: ${ship}\n` +
      `*Scope:* Crane(${getVal('jib_sc_crane')}), Hoist(${getVal('jib_sc_hoist')}), Trans(${getVal('jib_sc_trans')}), Inst(${getVal('jib_sc_inst')}), Hydra(${getVal('jib_sc_hydra')})`;
  } else if (type === 'monorail') {
    productType = getVal('mono_subtype') || 'Monorail System';
    const rawSwl = getVal('mono_swl'), rawQty = getVal('mono_qty'), rawHol = getVal('mono_hol'), rawBay = getVal('mono_bay'), rawCols = getVal('mono_cols');
    hasTypedSpecs = !!(rawSwl || rawQty || rawHol || rawBay || rawCols);
    const swl = rawSwl || 'N/A', qty = rawQty || '1', hol = rawHol || 'N/A', bay = rawBay || 'N/A', cols = rawCols || 'N/A';
    const hoistMake = getVal('mono_hoist_make') || 'Malgudi Make';
    const hoistScope = getVal('mono_sc_hoist') || 'Vendor Scope';

    specsSummary = `${rawQty ? `Qty: ${qty} | ` : ''}Cap: ${swl} | Lifting Height: ${hol} | Bay Length: ${bay}${rawCols ? ` | Columns: ${cols}` : ''} | Hoist Make: ${hoistMake} | Hoist Scope: ${hoistScope}`;
    scopeSummary = `Hoist Make: ${hoistMake} | Hoist Scope: ${hoistScope} | Scope -> Beam/Track(${getVal('mono_sc_beam')}), Columns(${getVal('mono_sc_cols')}), Bus bar(${getVal('mono_sc_busbar')}), Trans(${getVal('mono_sc_trans')}), Inst(${getVal('mono_sc_inst')}), Hydra(${getVal('mono_sc_hydra')})`;
    specRows = [
      { label: 'Type', value: productType },
      { label: 'Capacity', value: swl },
      { label: 'Hoists Make', value: hoistMake },
      { label: 'Hoist Scope', value: hoistScope },
      { label: 'Lifting Height', value: hol },
      { label: 'Bay Length', value: bay },
      { label: 'QTY', value: qty },
      { label: 'No of Columns', value: cols }
    ];
    scopeRows = [
      { label: 'Hoist Scope', value: hoistScope },
      { label: 'Beam / Runway Track', value: getVal('mono_sc_beam') },
      { label: 'Columns / Structure', value: getVal('mono_sc_cols') },
      { label: 'Bus bar / Festoon', value: getVal('mono_sc_busbar') },
      { label: 'Transportation', value: getVal('mono_sc_trans') },
      { label: 'Installation', value: getVal('mono_sc_inst') },
      { label: 'Forklift / Hydra / Unloading', value: getVal('mono_sc_hydra') }
    ];

    waMessage = `*MONORAIL SYSTEM RFQ - ${company}*\n` +
      `1. Type: ${productType}\n2. Capacity: ${swl}\n3. Hoists Make: ${hoistMake}\n` +
      `4. Hoist Scope: ${hoistScope}\n5. Lifting Height: ${hol}\n6. Bay Length: ${bay}\n` +
      `7. QTY: ${qty}\n8. No of Columns: ${cols}\n9. Location: ${location}\n` +
      `*Scope:* Beam/Track(${getVal('mono_sc_beam')}), Columns(${getVal('mono_sc_cols')}), Bus bar(${getVal('mono_sc_busbar')}), Trans(${getVal('mono_sc_trans')}), Inst(${getVal('mono_sc_inst')}), Hydra(${getVal('mono_sc_hydra')})`;
  } else if (type === 'kbk') {
    productType = getVal('kbk_subtype') || 'LCS';
    const rawSwl = getVal('kbk_swl'), rawQty = getVal('kbk_qty'), rawSpan = getVal('kbk_span'), rawHeight = getVal('kbk_height'), rawBay = getVal('kbk_bay'), rawCtCount = getVal('kbk_ct_count'), rawHoistCount = getVal('kbk_hoist_count');
    hasTypedSpecs = !!(rawSwl || rawQty || rawSpan || rawHeight || rawBay || rawCtCount || rawHoistCount);
    const swl = rawSwl || 'N/A', qty = rawQty || '1', span = rawSpan || 'N/A', height = rawHeight || 'N/A', bay = rawBay || 'N/A';
    const ctCount = rawCtCount || '1 Nos.';
    const hoistCount = rawHoistCount || ctCount;
    const op = getVal('kbk_op');
    const loc = getVal('kbk_loc');
    const lt = getVal('kbk_lt');
    const ct = getVal('kbk_ct');
    const hoistMake = getVal('kbk_hoist_make') || 'Malgudi Make';

    specsSummary = `${rawQty ? `Qty: ${qty} | ` : ''}SWL: ${swl} | Span: ${span} | Height: ${height} | Bay: ${bay} | CT: ${ctCount} | Hoists: ${hoistCount} (${hoistMake}) | LT: ${lt} | CT Drive: ${ct} | Op: ${op} | Loc: ${loc}`;
    scopeSummary = `LCS Structure -> Column(${getVal('kbk_sc_col')}), Cross Beam(${getVal('kbk_sc_crossbeam')}), Runway Beam(${getVal('kbk_sc_runway')}), Hardware(${getVal('kbk_sc_hardware')}), Surface(${getVal('kbk_sc_surface')}), Trans(${getVal('kbk_sc_trans')}), Inst(${getVal('kbk_sc_inst')}), Hydra(${getVal('kbk_sc_hydra')})`;
    scopeTitle = 'LCS CRANE STRUCTURE (SCOPE OF SUPPLY)';
    specRows = [
      { label: 'Type Of Crane', value: productType },
      { label: 'Crane Capacity (SWL)', value: swl },
      { label: 'Span / Width', value: span },
      { label: 'Height', value: height },
      { label: 'Bay Length', value: bay },
      { label: 'Operation', value: op },
      { label: 'Location', value: loc },
      { label: 'Number of CT', value: ctCount },
      { label: 'Number of Hoist', value: `${hoistCount} (${hoistMake})` },
      { label: 'Long Travel', value: lt },
      { label: 'Cross Travel', value: ct },
      { label: 'Qty', value: qty }
    ];
    scopeRows = [
      { label: 'Column', value: getVal('kbk_sc_col') },
      { label: 'Cross Support Beam', value: getVal('kbk_sc_crossbeam') },
      { label: 'Runway Support Beam', value: getVal('kbk_sc_runway') },
      { label: 'Hardware', value: getVal('kbk_sc_hardware') },
      { label: 'Surface Treatment', value: getVal('kbk_sc_surface') },
      { label: 'Transportation', value: getVal('kbk_sc_trans') },
      { label: 'Installation', value: getVal('kbk_sc_inst') },
      { label: 'Forklift / Hydra / Unloading', value: getVal('kbk_sc_hydra') }
    ];

    waMessage = `*LCS CRANE RFQ - ${company}*\n` +
      `1. Type Of Crane: ${productType}\n2. SWL: ${swl}\n3. Span/Width: ${span}\n4. Height: ${height}\n5. Bay Length: ${bay}\n` +
      `6. Operation: ${op}\n7. Location: ${loc}\n8. Number of CT: ${ctCount} | Number of Hoist: ${hoistCount} (${hoistMake})\n` +
      `9. Long Travel: ${lt} | Cross Travel: ${ct}\n10. Qty: ${qty}\n` +
      `*LCS Structure:* Column(${getVal('kbk_sc_col')}), Cross Beam(${getVal('kbk_sc_crossbeam')}), Runway Beam(${getVal('kbk_sc_runway')}), Hardware(${getVal('kbk_sc_hardware')}), Surface(${getVal('kbk_sc_surface')}), Trans(${getVal('kbk_sc_trans')}), Inst(${getVal('kbk_sc_inst')}), Hydra(${getVal('kbk_sc_hydra')})`;
  } else {
    productType = getVal('hst_type') || 'Electric Hoist';
    const make = getVal('hst_make') || 'Malgudi Make';
    const rawSwl = getVal('hst_swl'), rawQty = getVal('hst_qty'), rawHol = getVal('hst_hol'), beamMm = getVal('hst_beam_mm');
    hasTypedSpecs = !!(rawSwl || rawQty || rawHol || beamMm);
    const swl = rawSwl || 'N/A', qty = rawQty || '1', hol = rawHol || 'N/A';
    const trolley = getVal('hst_trolley');
    const beam = getVal('hst_beam');

    specsSummary = `${productType} (${make}) | ${rawQty ? `Qty: ${qty} | ` : ''}SWL: ${swl} | HOL: ${hol} | Trolley: ${trolley} | Beam: ${beam} ${beamMm ? '('+beamMm+')' : ''}`;
    scopeSummary = `Hoist Make: ${make} | Scope -> Hoist(${getVal('hst_sc_hoist')}), Power/Festoon(${getVal('hst_sc_busbar')}), Trans(${getVal('hst_sc_trans')}), Inst(${getVal('hst_sc_inst')}), Hydra(${getVal('hst_sc_hydra')})`;
    specRows = [
      { label: 'Hoist Type', value: productType },
      { label: 'Hoist Make', value: make },
      { label: 'SWL (Capacity)', value: swl },
      { label: 'Qty (Nos.)', value: qty },
      { label: 'Height of Lift (HOL)', value: hol },
      { label: 'Right/Left Movement (Trolley)', value: trolley },
      { label: 'Beam Type / Support', value: `${beam}${beamMm ? ' (' + beamMm + ')' : ''}` }
    ];
    scopeRows = [
      { label: 'Hoist', value: getVal('hst_sc_hoist') },
      { label: 'Festoon / Power Supply', value: getVal('hst_sc_busbar') },
      { label: 'Transportation', value: getVal('hst_sc_trans') },
      { label: 'Installation', value: getVal('hst_sc_inst') },
      { label: 'Forklift / Hydra / Unloading', value: getVal('hst_sc_hydra') }
    ];

    waMessage = `*HOIST RFQ - ${company}*\n` +
      `1. SWL: ${swl} | Qty: ${qty}\n2. HOL: ${hol}\n3. Hoist Type: ${productType} (${make})\n` +
      `4. Movement: ${trolley}\n5. Beam: ${beam} ${beamMm}\n6. Location: ${location}\n` +
      `*Scope:* Hoist(${getVal('hst_sc_hoist')}), Power(${getVal('hst_sc_busbar')}), Trans(${getVal('hst_sc_trans')}), Inst(${getVal('hst_sc_inst')}), Hydra(${getVal('hst_sc_hydra')})`;
  }

  if (type === 'other') {
    const title = getVal('other_title') || 'Other Requirement';
    const cat = getVal('other_cat') || 'Other Custom Requirement';
    const qty = getVal('other_qty') || '1';
    const ship = getVal('other_ship') || location;
    const specs = getVal('other_specs');
    productType = title;
    hasTypedSpecs = Boolean(getVal('other_title') || specs || getVal('other_qty'));
    specsSummary = [cat, qty ? `Qty: ${qty}` : '', specs, ship ? `Site: ${ship}` : ''].filter(Boolean).join(' | ');
    pdfRows = [
      ['Requirement / Item', title],
      ['Category', cat],
      ['Quantity / UOM', qty],
      ['Delivery / Site', ship || 'Not specified'],
      ['Specifications / Drawings', specs || 'As per attached details']
    ];
    waMessage = `*OTHER / CUSTOM RFQ - ${company}*\n` +
      `1. Item: ${title}\n2. Category: ${cat}\n3. Qty: ${qty}\n4. Site: ${ship || location}\n5. Details: ${specs || 'N/A'}`;
  }

  if (!hasTypedSpecs && userRemarks) {
    specsSummary = userRemarks;
  }
  const fullRemarks = [scopeSummary, userRemarks].filter(Boolean).join(' | ');
  const rfqDetails = {
    equipType: type,
    other: {
      title: getVal('other_title'), cat: getVal('other_cat'), qty: getVal('other_qty'),
      ship: getVal('other_ship'), specs: getVal('other_specs')
    },
    eot: {
      subtype: getVal('eot_subtype'), swl: getVal('eot_swl'), qty: getVal('eot_qty'), span: getVal('eot_span'),
      travel: getVal('eot_travel'), hol: getVal('eot_hol'), duty: getVal('eot_duty'),
      struct: getVal('eot_struct'), hoistMake: getVal('eot_hoist_make'), ctrl: getVal('eot_ctrl'),
      bayMulti: getVal('eot_bay_multi'), bayFuture: getVal('eot_bay_future'),
      scope: {
        crane: getVal('eot_sc_crane'), hoist: getVal('eot_sc_hoist'),
        busbar: getVal('eot_sc_busbar'), rail: getVal('eot_sc_rail'), gantry: getVal('eot_sc_gantry'),
        trans: getVal('eot_sc_trans'), inst: getVal('eot_sc_inst'), hydra: getVal('eot_sc_hydra')
      }
    },
    jib: {
      swl: getVal('jib_swl'), qty: getVal('jib_qty'), span: getVal('jib_span'), hol: getVal('jib_hol'),
      angle: getVal('jib_angle'), rot: getVal('jib_rot'), ctrl: getVal('jib_ctrl'),
      mount: getVal('jib_mount'), trolley: getVal('jib_trolley'), hoistMake: getVal('jib_hoist_make'),
      env: getVal('jib_env'), ship: getVal('jib_ship'),
      scope: {
        crane: getVal('jib_sc_crane'), hoist: getVal('jib_sc_hoist'),
        trans: getVal('jib_sc_trans'), inst: getVal('jib_sc_inst'), hydra: getVal('jib_sc_hydra')
      }
    },
    hoist: {
      swl: getVal('hst_swl'), qty: getVal('hst_qty'), hol: getVal('hst_hol'), type: getVal('hst_type'),
      make: getVal('hst_make'), trolley: getVal('hst_trolley'), beam: getVal('hst_beam'),
      beamMm: getVal('hst_beam_mm'),
      scope: {
        hoist: getVal('hst_sc_hoist'), busbar: getVal('hst_sc_busbar'),
        trans: getVal('hst_sc_trans'), inst: getVal('hst_sc_inst'), hydra: getVal('hst_sc_hydra')
      }
    },
    kbk: {
      subtype: getVal('kbk_subtype'), swl: getVal('kbk_swl'), span: getVal('kbk_span'),
      height: getVal('kbk_height'), bay: getVal('kbk_bay'), op: getVal('kbk_op'),
      loc: getVal('kbk_loc'), ctCount: getVal('kbk_ct_count'), hoistCount: getVal('kbk_hoist_count'),
      hoistMake: getVal('kbk_hoist_make'), lt: getVal('kbk_lt'), ct: getVal('kbk_ct'), qty: getVal('kbk_qty'),
      scope: {
        col: getVal('kbk_sc_col'), crossbeam: getVal('kbk_sc_crossbeam'), runway: getVal('kbk_sc_runway'),
        hardware: getVal('kbk_sc_hardware'), surface: getVal('kbk_sc_surface'),
        trans: getVal('kbk_sc_trans'), inst: getVal('kbk_sc_inst'), hydra: getVal('kbk_sc_hydra')
      }
    },
    monorail: {
      subtype: getVal('mono_subtype'), swl: getVal('mono_swl'), qty: getVal('mono_qty'),
      hol: getVal('mono_hol'), bay: getVal('mono_bay'), cols: getVal('mono_cols'),
      hoistMake: getVal('mono_hoist_make'),
      scope: {
        hoist: getVal('mono_sc_hoist'), beam: getVal('mono_sc_beam'), cols: getVal('mono_sc_cols'),
        busbar: getVal('mono_sc_busbar'), trans: getVal('mono_sc_trans'), inst: getVal('mono_sc_inst'),
        hydra: getVal('mono_sc_hydra')
      }
    },
    userRemarks
  };
  const activeSlide = _rfqSliderState[prefix];
  const productImage = (activeSlide && activeSlide.type === type && activeSlide.src)
    ? activeSlide.src
    : ((RFQ_PRODUCT_GALLERY[type] || RFQ_PRODUCT_GALLERY.eot)[0].src);
  return {
    type, company, contact, phone, email, location, state,
    date, status, owner, source, productType, specsSummary,
    scopeSummary, userRemarks, fullRemarks, waMessage, hasTypedSpecs, rfqDetails,
    specRows, scopeRows, scopeTitle, productImage
  };
}

let _rfqInFlight = false;
let _lastSubmittedRfqKey = '';

function getRfqFingerprint(d) {
  const norm = v => String(v || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const phone = String(d.phone || '').replace(/\D/g, '').slice(-10);
  const dt = norm(d.date || new Date().toISOString().slice(0, 10));
  return `${norm(d.company)}|${phone}|${norm(d.productType)}|${norm(d.specsSummary)}|${dt}`;
}

function showToast({ title = 'Saved', message = '', type = 'success', duration = 4200 } = {}) {
  let stack = document.getElementById('mgToastStack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'mgToastStack';
    stack.className = 'mg-toast-stack';
    document.body.appendChild(stack);
  }
  const icons = { success: '✅', error: '🗑️', warning: '⚠️', info: '🔔' };
  const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  const toast = document.createElement('div');
  toast.className = `mg-toast ${type}`;
  toast.innerHTML = `
    <div class="mg-toast-ico">${icons[type] || '✅'}</div>
    <div class="mg-toast-body">
      <div class="mg-toast-title">${esc(title)}</div>
      ${message ? `<div class="mg-toast-msg">${esc(message)}</div>` : ''}
    </div>
    <button type="button" class="mg-toast-close" aria-label="Close">&times;</button>
    <div class="mg-toast-bar" style="animation-duration:${duration}ms;"></div>
  `;
  const dismiss = () => {
    if (toast.classList.contains('leaving')) return;
    toast.classList.add('leaving');
    setTimeout(() => toast.remove(), 220);
  };
  toast.querySelector('.mg-toast-close').addEventListener('click', dismiss);
  stack.appendChild(toast);
  while (stack.children.length > 4) stack.firstElementChild.remove();
  setTimeout(dismiss, duration);
}
window.showToast = showToast;

function closeAllRfqWindows() {
  if (typeof closeStaffAddRfqModal === 'function') closeStaffAddRfqModal();
  if (typeof closeCustomerRfqModal === 'function') closeCustomerRfqModal();
  if (typeof window.closeFromQuotationModal === 'function') window.closeFromQuotationModal();
  ['staffAddRfqOverlay', 'customerRfqModalOverlay', 'fromQuotationOverlay'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
  });
}

function syncHoistTrolleyDefault(prefix) {
  const typeEl = document.getElementById(prefix + '_hst_type');
  const makeEl = document.getElementById(prefix + '_hst_make');
  const beamEl = document.getElementById(prefix + '_hst_beam');
  const trolleyEl = document.getElementById(prefix + '_hst_trolley');
  if (!trolleyEl) return;
  const isOther =
    (typeEl && /other/i.test(typeEl.value || '')) ||
    (makeEl && /other/i.test(makeEl.value || '')) ||
    (beamEl && /other/i.test(beamEl.value || ''));
  if (isOther) {
    if (!Array.from(trolleyEl.options).some(o => o.value === 'N/A')) {
      const opt = document.createElement('option');
      opt.value = 'N/A';
      opt.textContent = 'N/A';
      trolleyEl.appendChild(opt);
    }
    trolleyEl.value = 'N/A';
  } else if (trolleyEl.value === 'N/A') {
    trolleyEl.value = 'Power Trolley';
  }
}
window.syncHoistTrolleyDefault = syncHoistTrolleyDefault;

function syncJibImageByRotation(prefix) {
  const rotEl = document.getElementById(prefix + '_jib_rot');
  if (!rotEl) return;
  const cur = _rfqSliderState[prefix];
  if (!cur || cur.type === 'jib') {
    const idx = /motor/i.test(rotEl.value || '') ? 1 : 0;
    renderRfqGallerySlide(prefix, 'jib', idx);
  }
}
window.syncJibImageByRotation = syncJibImageByRotation;

function syncEotImageBySubtype(prefix) {
  const subEl = document.getElementById(prefix + '_eot_subtype');
  if (!subEl) return;
  const cur = _rfqSliderState[prefix];
  if (!cur || cur.type === 'eot') {
    const v = subEl.value || '';
    if (/double|dgeot/i.test(v)) renderRfqGallerySlide(prefix, 'eot', 1);
    else if (/single|sgeot/i.test(v)) renderRfqGallerySlide(prefix, 'eot', 0);
  }
}
window.syncEotImageBySubtype = syncEotImageBySubtype;

function closeRfqStatusPopup() {
  const ov = document.getElementById('mgRfqStatusPopup');
  if (ov) {
    ov.classList.remove('open');
    ov.style.display = 'none';
  }
}
window.closeRfqStatusPopup = closeRfqStatusPopup;

function showRfqStatusPopup({ title, subtitle, company, product, specs, owner, isDuplicate = false } = {}) {
  if (!isDuplicate) closeAllRfqWindows();
  const parts = [
    subtitle,
    company ? `Company: ${company}` : '',
    product ? `Equipment: ${product}` : '',
    owner ? `By: ${owner}` : ''
  ].filter(Boolean);
  try {
    showToast({
      type: isDuplicate ? 'warning' : 'success',
      title: title || (isDuplicate ? 'RFQ Already Submitted' : 'RFQ Submitted Successfully!'),
      message: parts.join(' • '),
      duration: isDuplicate ? 5000 : 4200
    });
  } catch (e) { /* toast fallback */ }
  let ov = document.getElementById('mgRfqStatusPopup');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'mgRfqStatusPopup';
    ov.className = 'auth-modal-overlay';
    ov.style.zIndex = '10050';
    ov.innerHTML = `
      <div class="auth-modal-card" style="max-width:460px;text-align:center;padding:24px 22px;">
        <div id="mgRfqPopIcon" style="font-size:2.6rem;margin-bottom:8px;">✅</div>
        <h3 id="mgRfqPopTitle" style="margin:0 0 6px;font-size:1.15rem;color:var(--txt);">RFQ Submitted</h3>
        <p id="mgRfqPopSub" style="margin:0 0 14px;font-size:0.84rem;color:var(--txt2);line-height:1.5;"></p>
        <div id="mgRfqPopDetails" style="text-align:left;background:var(--s2);border:1px solid var(--bdr);border-radius:10px;padding:12px 14px;font-size:0.8rem;color:var(--txt);line-height:1.65;margin-bottom:16px;"></div>
        <button type="button" class="btn-rfq-action" style="padding:9px 26px;font-size:0.86rem;" onclick="closeRfqStatusPopup();closeAllRfqWindows();">OK, Got It</button>
      </div>
    `;
    ov.addEventListener('click', (e) => { if (e.target === ov) closeRfqStatusPopup(); });
    document.body.appendChild(ov);
  }
  const esc = s => String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
  document.getElementById('mgRfqPopIcon').textContent = isDuplicate ? '⚠️' : '✅';
  document.getElementById('mgRfqPopTitle').textContent = title || (isDuplicate ? 'RFQ Already Submitted' : 'RFQ Submitted Successfully!');
  document.getElementById('mgRfqPopSub').textContent = subtitle || '';
  const detEl = document.getElementById('mgRfqPopDetails');
  if (company || product || specs || owner) {
    detEl.style.display = 'block';
    detEl.innerHTML = [
      company ? `<div><b>Company:</b> ${esc(company)}</div>` : '',
      product ? `<div><b>Equipment:</b> ${esc(product)}</div>` : '',
      specs ? `<div><b>Specs:</b> ${esc(specs)}</div>` : '',
      owner ? `<div><b>Submitted By:</b> ${esc(owner)}</div>` : ''
    ].filter(Boolean).join('');
  } else {
    detEl.style.display = 'none';
  }
  ov.style.display = 'flex';
  ov.classList.add('open');
}
window.showRfqStatusPopup = showRfqStatusPopup;

async function submitEquipmentRfq(prefix) {
  const d = collectTailoredRfqData(prefix);
  const fb = document.getElementById(prefix + '_feedback');

  if (!d.company || !d.phone) {
    if (fb) {
      fb.innerHTML = '<div class="auth-err-msg" style="display:block;">⚠️ Please enter Company Name and Phone/WhatsApp number.</div>';
      fb.style.display = 'block';
      try { fb.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
    }
    try { showToast({ type: 'warning', title: 'Missing Required Details', message: 'Please enter Company Name and Phone/WhatsApp number.' }); } catch (e) {}
    return;
  }

  const fp = getRfqFingerprint(d);
  if (_rfqInFlight) return;
  if (_lastSubmittedRfqKey === fp) {
    showRfqStatusPopup({
      isDuplicate: true,
      title: 'RFQ Already Submitted',
      subtitle: 'This RFQ with the same details has already been submitted. Please modify the details before submitting again.',
      company: d.company,
      product: d.productType,
      specs: d.specsSummary
    });
    return;
  }

  _rfqInFlight = true;
  try {
    const payload = {
      'Company Name': d.company,
      'Contact Person': d.contact,
      Phone: d.phone,
      Email: d.email,
      'Product Type': d.productType,
      'Capacity / Specs': d.specsSummary,
      Location: d.location,
      State: d.state,
      Date: new Date().toISOString().slice(0, 10),
      'Inquiry Status': 'QUOTATION REQ.',
      'Quotation Date': '',
      'Lead Source': 'WEBSITE RFQ',
      'Lead Owner': 'SALES TEAM',
      Remarks: d.fullRemarks,
      rfqDetails: d.rfqDetails,
      rfqSheet: { specRows: d.specRows, scopeRows: d.scopeRows, scopeTitle: d.scopeTitle }
    };

    const res = await fetch(MALGUDI.API + '/rfq', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await res.json();
    if (res.status === 409 || result.duplicate) {
      _lastSubmittedRfqKey = fp;
      showRfqStatusPopup({
        isDuplicate: true,
        title: 'Duplicate RFQ Blocked',
        subtitle: result.error || 'An RFQ with these exact details has already been submitted.',
        company: d.company,
        product: d.productType,
        specs: d.specsSummary
      });
      return;
    }
    if (!res.ok) throw new Error(result.error || 'Server error');
    _lastSubmittedRfqKey = fp;
    const srLabel = result.rfq && result.rfq['Sr no'] ? ('Sr #' + result.rfq['Sr no']) : 'Registered';
    const waUrl = 'https://wa.me/918956947817?text=' + encodeURIComponent(d.waMessage + '\nContact: ' + d.contact + ' (' + d.phone + ')');
    const mailUrl = 'mailto:sales@malgudicranes.com?subject=' + encodeURIComponent('RFQ: ' + d.productType + ' - ' + d.company) + '&body=' + encodeURIComponent(d.waMessage);

    closeAllRfqWindows();
    showRfqStatusPopup({
      title: `${d.productType} RFQ Registered [${srLabel}]!`,
      subtitle: 'Your tailored technical specs have been saved for our engineering team.',
      company: d.company,
      product: d.productType,
      specs: d.specsSummary
    });

    if (fb) {
      fb.innerHTML = `
        <div class="auth-success-msg" style="display:block;line-height:1.6;">
          ✅ <strong>${d.productType} RFQ Registered [${srLabel}]!</strong><br>
          Your tailored technical specs have been saved for our engineering team.<br>
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
            <a href="${waUrl}" target="_blank" class="btn-sm" style="background:#25D366;color:#0b141a;font-weight:800;border:none;padding:7px 14px;text-decoration:none;">📲 Confirm on WhatsApp</a>
            <a href="${mailUrl}" class="btn-sm" style="background:var(--blue);color:#fff;font-weight:700;border:none;padding:7px 14px;text-decoration:none;">✉️ Share via Email</a>
          </div>
        </div>
      `;
      fb.style.display = 'block';
    }
  } catch(e) {
    if (fb) {
      fb.innerHTML = '<div class="auth-err-msg" style="display:block;">❌ Error submitting RFQ: ' + e.message + '</div>';
      fb.style.display = 'block';
    }
  } finally {
    _rfqInFlight = false;
  }
}

// ════════════════════════════════════════════════════════════════
// UNIFIED STAFF ADD / VIEW / EDIT RFQ MODAL (COMPLETE TECHNICAL SHEET + OCR + EMAIL)
// Used by both Lead Register & Lead Tracker for + Add RFQ and ✏️ View/Edit Inquiry
// ════════════════════════════════════════════════════════════════
let _staffRfqOpts = {};
let _staffUploadedRfqFile = null;
let _staffCompanyLookupTimer = null;
let _staffCompanyMatches = [];

function ensureStaffAddRfqModalInDOM() {
  if (document.getElementById('staffAddRfqOverlay')) return;
  const html = `
    <div class="auth-modal-overlay" id="staffAddRfqOverlay">
      <div class="auth-modal-card" style="max-width:960px;">
        <div class="auth-modal-hdr">
          <div class="auth-modal-title">
            <span id="staffRfqModalIcon">📋</span>
            <span id="staffRfqModalTitle">Add New RFQ (Technical Sheet / Email / Screenshot)</span>
          </div>
          <button type="button" class="auth-modal-close" onclick="closeStaffAddRfqModal()" title="Close">&times;</button>
        </div>
        <div class="auth-modal-body" style="padding:18px 22px;max-height:84vh;overflow-y:auto;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px;">
            <button type="button" id="staffRfqTabBtn_sheet" class="btn-sm" style="background:rgba(59,130,246,0.16);color:var(--txt);border-color:var(--blue);font-weight:700;" onclick="switchStaffRfqTab('sheet')">📋 Technical RFQ Sheet</button>
            <button type="button" id="staffRfqTabBtn_text" class="btn-sm" onclick="switchStaffRfqTab('text')">✉️ Paste Email / Text</button>
            <button type="button" id="staffRfqTabBtn_ocr" class="btn-sm" onclick="switchStaffRfqTab('ocr')">📄 Upload RFQ (PDF / Image)</button>
            <button type="button" id="staffRfqSampleBtn" class="btn-sm" style="margin-left:auto;background:rgba(59,130,246,0.14);color:var(--link-ink, #2563eb);border:1px solid rgba(59,130,246,0.35);" onclick="loadStaffSampleRfqScreenshot()">✨ Try Sample Screenshot</button>
          </div>

          <div id="staffRfqExtractBanner" style="display:none;margin-bottom:12px;background:rgba(59,130,246,0.09);border:1px solid rgba(59,130,246,0.28);border-radius:8px;padding:9px 14px;font-size:0.8rem;align-items:center;gap:10px;">
            <span class="pulse" style="background:var(--blue);"></span>
            <span id="staffRfqExtractMsg">Extracting RFQ details...</span>
          </div>

          <div id="staffRfqPane_text" style="display:none;background:var(--s2);border:1px solid var(--bdr);border-radius:10px;padding:14px;margin-bottom:14px;">
            <div style="font-size:0.75rem;font-weight:800;color:var(--txt2);margin-bottom:8px;">PASTE CUSTOMER EMAIL OR WHATSAPP RFQ TEXT</div>
            <textarea id="staffRfqRawText" placeholder="Paste full email text or TradeIndia/IndiaMART inquiry message here..." style="width:100%;height:115px;background:var(--s1);border:1px solid var(--bdr2);border-radius:8px;padding:10px;color:var(--txt);font-family:var(--font);font-size:0.84rem;resize:vertical;"></textarea>
            <div style="display:flex;gap:8px;margin-top:8px;align-items:center;flex-wrap:wrap;">
              <button type="button" class="btn-sm blue" onclick="parseStaffRawRfqText()">⚡ Extract &amp; Fill Technical RFQ Sheet</button>
              <span style="font-size:0.74rem;color:var(--txt3);">Automatically detects crane type, SWL, span, HOL, and customer contact details.</span>
            </div>
          </div>

          <div id="staffRfqPane_ocr" style="display:none;background:var(--s2);border:1px solid var(--bdr);border-radius:10px;padding:14px;margin-bottom:14px;">
            <div class="rfq-dropzone" id="staffRfqDropzone" onclick="document.getElementById('staffRfqFileInput').click()">
              <input type="file" id="staffRfqFileInput" accept="image/*,.pdf,.txt,.csv,.eml" style="display:none;" onchange="handleStaffRfqFileInput(this.files[0])">
              <div style="font-size:1.8rem;margin-bottom:4px;">📄</div>
              <div style="font-weight:700;font-size:0.95rem;margin-bottom:3px;">Drag &amp; Drop Filled RFQ PDF, Screenshot, or Text here, or <span style="color:var(--link-ink, #2563eb);">Browse File</span></div>
              <div style="font-size:0.76rem;color:var(--txt2);">Supports Malgudi RFQ PDFs (restore deleted / manual RFQs), customer PDFs, Outlook/Gmail/IndiaMART screenshots • Or press <b>Ctrl + V</b></div>
            </div>
            <div id="staffRfqPreviewWrap" style="display:none;margin-top:10px;background:rgba(0,0,0,0.22);border-radius:8px;padding:10px;text-align:center;">
              <div style="font-size:0.72rem;color:var(--txt3);margin-bottom:6px;" id="staffRfqPreviewInfo">Preview</div>
              <img id="staffRfqImgPreview" src="" alt="RFQ Screenshot" style="max-width:100%;max-height:240px;object-fit:contain;border-radius:6px;">
              <div id="staffRfqFileBadge" style="display:none;padding:10px 14px;border-radius:8px;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.35);color:var(--positive-ink);font-weight:700;font-size:0.84rem;"></div>
            </div>
          </div>

          <div id="staffRfqSheetContainer">
            ${buildTailoredRfqHtml('staff_rfq', 'eot', { staffMode: true, hideSubmit: true })}
          </div>

          <div id="staffRfqMultiWrap" style="background:rgba(59,130,246,0.06);border:1px dashed rgba(59,130,246,0.38);border-radius:10px;padding:10px 12px;margin-top:8px;">
  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
    <div style="font-size:0.76rem;color:var(--txt2);">
      <b>Multiple Products in Same Inquiry?</b> Click <b>+ Add Another Product</b> to queue each product — saves as separate linked inquiries automatically.
    </div>
    <button type="button" class="btn-sm blue" onclick="addStaffRfqProductToQueue()">➕ Add Another Product</button>
  </div>
  <div id="staffRfqQueuedProducts" style="display:none;margin-top:8px;flex-direction:column;gap:5px;"></div>
</div>
<div id="staffRfqAttachRow" style="background:var(--s2);border:1px solid var(--bdr);border-radius:10px;padding:12px;margin-top:8px;">
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
              <div style="flex:1;min-width:240px;">
                <label style="display:block;font-size:0.72rem;font-weight:700;color:var(--txt3);text-transform:uppercase;margin-bottom:5px;">🖼️ Attach Image / Site Photo / Drawing / GA</label>
                <input id="staffRfqAttachFile" type="file" accept="image/*,.pdf,.doc,.docx,.dwg" style="width:100%;padding:6px;border-radius:7px;border:1px dashed var(--bdr2);background:var(--s1);color:var(--txt);font-size:0.76rem;">
              </div>
              <div id="staffRfqExistingAttach" style="font-size:0.76rem;min-width:200px;"></div>
            </div>
          </div>

          <div style="display:flex;justify-content:flex-end;flex-wrap:wrap;gap:10px;margin-top:16px;padding-top:14px;border-top:1px solid var(--bdr);">
            <button type="button" class="btn-sm" onclick="closeStaffAddRfqModal()">Cancel</button>
            <button type="button" id="staffRfqRestoreBtn" class="btn-sm" style="display:none;background:rgba(59,130,246,0.12);color:var(--link-ink, #2563eb);border-color:rgba(59,130,246,0.35);" onclick="restorePreviousStaffRfqDraft()">🕘 Restore Previous</button>
            <button type="button" id="staffRfqClearBtn" class="btn-sm" style="background:var(--s2);color:var(--txt);" onclick="clearStaffAddRfqWithUndo()">↺ Clear</button>
            <button type="button" class="btn-sm" style="border-color:rgba(59,130,246,0.45);color:var(--link-ink, #2563eb);font-weight:700;" onclick="downloadTailoredRfqPdf('staff_rfq', false)">📥 Download PDF</button>
            <button type="button" class="btn-sm" style="border-color:rgba(139,92,246,0.45);color:var(--violet-ink);font-weight:700;" onclick="downloadTailoredRfqPdf('staff_rfq', true)">🖨️ Print RFQ</button>
            <button type="button" id="staffRfqShareInboxBtn" class="btn-sm" style="border-color:rgba(245,158,11,0.45);color:var(--amber);font-weight:700;" onclick="shareStaffRfqToInbox()">🔔 Submit RFQ to Sales Inbox</button>
            <button type="button" id="staffRfqWaBtn" class="btn-sm" style="background:#25D366;color:#0b141a;font-weight:700;border:none;" onclick="saveStaffAddRfqLead(true)">💾 Save &amp; WhatsApp</button>
            <button type="button" id="staffRfqSaveBtn" class="btn-rfq-action" style="padding:8px 18px;" onclick="saveStaffAddRfqLead(false)">💾 Save RFQ Lead</button>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', html);
  const ovEl = document.getElementById('staffAddRfqOverlay');
  if (ovEl && !ovEl.dataset.draftBound) {
    ovEl.dataset.draftBound = '1';
    ovEl.addEventListener('input', saveStaffRfqDraft);
    ovEl.addEventListener('change', saveStaffRfqDraft);
  }

  const dz = document.getElementById('staffRfqDropzone');
  if (dz) {
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('dragover'); }));
    dz.addEventListener('drop', e => {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        handleStaffRfqFileInput(e.dataTransfer.files[0]);
      }
    });
  }

  if (!window._staffRfqPasteBound) {
    window._staffRfqPasteBound = true;
    window.addEventListener('paste', (e) => {
      const ov = document.getElementById('staffAddRfqOverlay');
      const isOpen = ov && ov.classList.contains('open');
      if (!isOpen && !window._staffRfqGlobalPaste) return;
      if (e.clipboardData && e.clipboardData.items) {
        for (const item of e.clipboardData.items) {
          if (item.type.indexOf('image') === 0) {
            const blob = item.getAsFile();
            if (!isOpen) openStaffAddRfqModal({ ...(window._staffRfqDefaultOpts || {}), defaultTab: 'ocr' });
            else switchStaffRfqTab('ocr');
            handleStaffRfqFileInput(blob);
            break;
          }
        }
      }
    });
  }

  document.addEventListener('click', (e) => {
    const box = document.getElementById('staff_rfq_suggestBox');
    const inp = document.getElementById('staff_rfq_company');
    if (box && inp && !box.contains(e.target) && e.target !== inp) box.style.display = 'none';
  });
}

function setStaffSelectVal(id, rawVal) {
  const el = document.getElementById(id);
  if (!el || rawVal === undefined || rawVal === null) return;
  let v = String(rawVal).trim();
  if (id === 'staff_rfq_status' && typeof LeadStages !== 'undefined') v = LeadStages.normalize(v);
  if (id.endsWith('_kbk_subtype') && /kbk/i.test(v)) v = v.replace(/kbk\s*\/\s*lcs/gi, 'LCS').replace(/kbk\s*\/\s*light crane system/gi, 'LCS Light Crane System').replace(/kbk/gi, 'LCS');
  if (/^our\s*\/\s*vendor(\s*scope)?$/i.test(v)) v = 'Vendor Scope';
  if (!v) return;
  const match = [...el.options].find(o => o.value.toLowerCase() === v.toLowerCase() || o.textContent.toLowerCase() === v.toLowerCase());
  if (match) {
    el.value = match.value;
    return true;
  }
  const opt = document.createElement('option');
  opt.value = v;
  opt.textContent = v;
  el.appendChild(opt);
  el.value = v;
  return false;
}

function normalizeIsoDateVal(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{5}(?:\.\d+)?$/.test(s)) {
    const dt = new Date(Math.round((Number(s) - 25569) * 86400 * 1000));
    return isNaN(dt) ? '' : dt.toISOString().slice(0, 10);
  }
  const dt = new Date(s);
  return isNaN(dt) ? '' : `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
}

function populateStaffRfqModalFromLead(lead) {
  resetStaffAddRfqForm();
  if (!lead) return;
  const setV = (id, v) => { const el = document.getElementById('staff_rfq_' + id); if (el) el.value = v || ''; };

  setV('company', lead['Company Name'] || '');
  setV('contact', lead['Contact Person'] || '');
  setV('phone', lead.Phone || '');
  setV('email', lead.Email || '');
  setV('location', lead.Location || '');
  setV('state', lead.State || '');
  const isoDate = normalizeIsoDateVal(lead.Date);
  if (isoDate) setV('date', isoDate);
  if (lead['Inquiry Status']) setStaffSelectVal('staff_rfq_status', lead['Inquiry Status']);
  if (lead['Lead Source']) setStaffSelectVal('staff_rfq_source', lead['Lead Source']);

  const ownerVal = String(lead['Lead Owner'] || '').trim();
  const ownerSel = document.getElementById('staff_rfq_owner');
  if (ownerSel && ownerVal) {
    const oMatch = [...ownerSel.options].find(o => o.value.toUpperCase() === ownerVal.toUpperCase());
    if (oMatch) {
      ownerSel.value = oMatch.value;
      if (document.getElementById('staff_rfq_ownerOtherWrap')) document.getElementById('staff_rfq_ownerOtherWrap').style.display = 'none';
    } else {
      ownerSel.value = 'OTHER';
      if (document.getElementById('staff_rfq_ownerOtherWrap')) document.getElementById('staff_rfq_ownerOtherWrap').style.display = 'block';
      setV('ownerOther', ownerVal);
    }
  }

  // Attachment preview link
  const exEl = document.getElementById('staffRfqExistingAttach');
  if (exEl) {
    const lid = encodeURIComponent(lead.id || (lead.FY + '_' + lead.Sr));
    exEl.innerHTML = lead['Attachment File']
      ? `<a href="/api/leads/${lid}/attachment" target="_blank" style="color:var(--green);font-weight:700;text-decoration:none;">🖼️ View Attached: ${lead['Attachment File Name'] || 'File'}</a>`
      : '<span style="color:var(--txt3);">No image/file attached yet.</span>';
  }

  // 1) Restore full saved rfqDetails if available
  const d = lead.rfqDetails;
  if (d && typeof d === 'object') {
    const t = d.equipType || 'eot';
    switchRfqEquipType('staff_rfq', t);
    if (d.eot) {
      if (d.eot.subtype) setStaffSelectVal('staff_rfq_eot_subtype', d.eot.subtype);
      setV('eot_swl', d.eot.swl);
      setV('eot_qty', d.eot.qty);
      setV('eot_span', d.eot.span);
      setV('eot_travel', d.eot.travel);
      setV('eot_hol', d.eot.hol);
      if (d.eot.duty) setStaffSelectVal('staff_rfq_eot_duty', d.eot.duty);
      if (d.eot.struct) setStaffSelectVal('staff_rfq_eot_struct', d.eot.struct);
      if (d.eot.hoistMake) setStaffSelectVal('staff_rfq_eot_hoist_make', d.eot.hoistMake);
      if (d.eot.ctrl) setStaffSelectVal('staff_rfq_eot_ctrl', d.eot.ctrl);
      if (d.eot.bayMulti) setStaffSelectVal('staff_rfq_eot_bay_multi', d.eot.bayMulti);
      if (d.eot.bayFuture) setStaffSelectVal('staff_rfq_eot_bay_future', d.eot.bayFuture);
      if (d.eot.scope) {
        Object.entries(d.eot.scope).forEach(([k, v]) => { if (v) setStaffSelectVal('staff_rfq_eot_sc_' + k, v); });
      }
    }
    if (d.jib) {
      setV('jib_swl', d.jib.swl);
      setV('jib_qty', d.jib.qty);
      setV('jib_span', d.jib.span);
      setV('jib_hol', d.jib.hol);
      if (d.jib.angle) setStaffSelectVal('staff_rfq_jib_angle', d.jib.angle);
      if (d.jib.rot) setStaffSelectVal('staff_rfq_jib_rot', d.jib.rot);
      if (d.jib.ctrl) setStaffSelectVal('staff_rfq_jib_ctrl', d.jib.ctrl);
      if (d.jib.mount) setStaffSelectVal('staff_rfq_jib_mount', d.jib.mount);
      if (d.jib.trolley) setStaffSelectVal('staff_rfq_jib_trolley', d.jib.trolley);
      if (d.jib.hoistMake) setStaffSelectVal('staff_rfq_jib_hoist_make', d.jib.hoistMake);
      if (d.jib.env) setStaffSelectVal('staff_rfq_jib_env', d.jib.env);
      setV('jib_ship', d.jib.ship);
      if (d.jib.scope) {
        Object.entries(d.jib.scope).forEach(([k, v]) => { if (v) setStaffSelectVal('staff_rfq_jib_sc_' + k, v); });
      }
    }
    if (d.kbk) {
      if (d.kbk.subtype) setStaffSelectVal('staff_rfq_kbk_subtype', d.kbk.subtype);
      setV('kbk_swl', d.kbk.swl);
      setV('kbk_span', d.kbk.span);
      setV('kbk_height', d.kbk.height);
      setV('kbk_bay', d.kbk.bay);
      if (d.kbk.op) setStaffSelectVal('staff_rfq_kbk_op', d.kbk.op);
      if (d.kbk.loc) setStaffSelectVal('staff_rfq_kbk_loc', d.kbk.loc);
      setV('kbk_ct_count', d.kbk.ctCount);
      setV('kbk_hoist_count', d.kbk.hoistCount || d.kbk.ctCount || '');
      const hEl = document.getElementById('staff_rfq_kbk_hoist_count');
      if (hEl) hEl.dataset.manual = (d.kbk.hoistCount && d.kbk.hoistCount !== d.kbk.ctCount) ? '1' : '';
      if (d.kbk.hoistMake) setStaffSelectVal('staff_rfq_kbk_hoist_make', d.kbk.hoistMake);
      if (d.kbk.lt) setStaffSelectVal('staff_rfq_kbk_lt', d.kbk.lt);
      if (d.kbk.ct) setStaffSelectVal('staff_rfq_kbk_ct', d.kbk.ct);
      setV('kbk_qty', d.kbk.qty);
      if (d.kbk.scope) {
        Object.entries(d.kbk.scope).forEach(([k, v]) => { if (v) setStaffSelectVal('staff_rfq_kbk_sc_' + k, v); });
      }
    }
    if (d.monorail) {
      if (d.monorail.subtype) setStaffSelectVal('staff_rfq_mono_subtype', d.monorail.subtype);
      setV('mono_swl', d.monorail.swl);
      setV('mono_qty', d.monorail.qty);
      setV('mono_hol', d.monorail.hol);
      setV('mono_bay', d.monorail.bay);
      setV('mono_cols', d.monorail.cols);
      if (d.monorail.hoistMake) setStaffSelectVal('staff_rfq_mono_hoist_make', d.monorail.hoistMake);
      if (d.monorail.scope) {
        Object.entries(d.monorail.scope).forEach(([k, v]) => { if (v) setStaffSelectVal('staff_rfq_mono_sc_' + k, v); });
      }
    }
    if (d.hoist) {
      setV('hst_swl', d.hoist.swl);
      setV('hst_qty', d.hoist.qty);
      setV('hst_hol', d.hoist.hol);
      if (d.hoist.type) setStaffSelectVal('staff_rfq_hst_type', d.hoist.type);
      if (d.hoist.make) setStaffSelectVal('staff_rfq_hst_make', d.hoist.make);
      if (d.hoist.beam) setStaffSelectVal('staff_rfq_hst_beam', d.hoist.beam);
      if (d.hoist.trolley) setStaffSelectVal('staff_rfq_hst_trolley', d.hoist.trolley);
      else syncHoistTrolleyDefault('staff_rfq');
      setV('hst_beam_mm', d.hoist.beamMm);
      if (d.hoist.scope) {
        Object.entries(d.hoist.scope).forEach(([k, v]) => { if (v) setStaffSelectVal('staff_rfq_hst_sc_' + k, v); });
      }
    }
    setV('remarks', d.userRemarks || '');
    return;
  }

  // 2) Smart parser fallback for leads saved previously via formatted text strings (e.g. SWL: 10T | Span: 16Mtr | ...)
  const prod = String(lead['Product Type'] || '');
  const specsStr = String(lead['Capacity / Specs'] || '');
  const remStr = String(lead.Remarks || '');
  const cleanVal = v => (!v || /^N\/A$/i.test(v.trim())) ? '' : v.trim();

  let eq = 'eot';
  if (/\bkbk\b|\blcs\b|light crane/i.test(prod)) eq = 'kbk';
  else if (/monorail/i.test(prod)) eq = 'monorail';
  else if (/jib/i.test(prod)) eq = 'jib';
  else if (/hoist/i.test(prod) && !/eot|gantry|girder/i.test(prod)) eq = 'hoist';
  switchRfqEquipType('staff_rfq', eq);

  const kv = {};
  specsStr.split('|').forEach(seg => {
    const m = seg.match(/^\s*([^:]+):\s*(.+)$/);
    if (m) kv[m[1].trim().toLowerCase()] = m[2].trim();
  });

  // Parse Scope -> items from Remarks (handles both "Key: Val" and "Key(Val)")
  const scopeMap = {};
  const scopeMatch = remStr.match(/(?:LCS Structure|Scope)\s*->\s*([^|]+)/i);
  if (scopeMatch) {
    scopeMatch[1].split(',').forEach(part => {
      let m = part.match(/^\s*([^(]+)\(([^)]+)\)/);
      if (!m) m = part.match(/^\s*([^:]+):\s*(.+)$/);
      if (m) scopeMap[m[1].trim().toLowerCase()] = m[2].trim();
    });
  }
  const applyScopeMap = (prefixKey, mapping) => {
    Object.entries(mapping).forEach(([tok, targetKey]) => {
      const found = Object.entries(scopeMap).find(([k]) => k.includes(tok));
      if (found) setStaffSelectVal(`${prefixKey}_${targetKey}`, found[1]);
    });
  };

  if (eq === 'eot') {
    if (prod) setStaffSelectVal('staff_rfq_eot_subtype', prod);
    setV('eot_swl', cleanVal(kv['swl']));
    setV('eot_qty', cleanVal(kv['qty']));
    setV('eot_span', cleanVal(kv['span']));
    setV('eot_travel', cleanVal(kv['travel']));
    setV('eot_hol', cleanVal(kv['hol']));
    if (kv['duty']) setStaffSelectVal('staff_rfq_eot_duty', kv['duty']);
    if (kv['control']) setStaffSelectVal('staff_rfq_eot_ctrl', kv['control']);
    if (kv['hoist make']) setStaffSelectVal('staff_rfq_eot_hoist_make', kv['hoist make']);
    const rawStruct = kv['supply'] || kv['structure'] || '';
    if (rawStruct) {
      let mappedStruct = rawStruct;
      if (/crane only/i.test(rawStruct)) mappedStruct = 'Crane';
      else if (/columns/i.test(rawStruct) && /gantry/i.test(rawStruct)) mappedStruct = 'Crane with Complete Structure';
      setStaffSelectVal('staff_rfq_eot_struct', mappedStruct);
      syncEotStructureScope('staff_rfq', mappedStruct);
    }
    const bayM = remStr.match(/Bay Multi:\s*([^,]+),\s*Future:\s*([^|]+)/i);
    if (bayM) {
      setStaffSelectVal('staff_rfq_eot_bay_multi', bayM[1].trim());
      setStaffSelectVal('staff_rfq_eot_bay_future', bayM[2].trim());
    }
    applyScopeMap('staff_rfq_eot_sc', {
      crane: 'crane', hoist: 'hoist', bus: 'busbar',
      rail: 'rail', gantry: 'gantry', trans: 'trans', inst: 'inst', hydra: 'hydra'
    });
  } else if (eq === 'jib') {
    setV('jib_swl', cleanVal(kv['swl']));
    setV('jib_qty', cleanVal(kv['qty']));
    setV('jib_span', cleanVal(kv['arm span'] || kv['span']));
    setV('jib_hol', cleanVal(kv['hol']));
    if (kv['mount']) setStaffSelectVal('staff_rfq_jib_mount', kv['mount']);
    if (kv['trolley']) setStaffSelectVal('staff_rfq_jib_trolley', kv['trolley']);
    if (kv['control']) setStaffSelectVal('staff_rfq_jib_ctrl', kv['control']);
    if (kv['hoist make']) setStaffSelectVal('staff_rfq_jib_hoist_make', kv['hoist make']);
    if (kv['env']) setStaffSelectVal('staff_rfq_jib_env', kv['env']);
    const angM = String(kv['angle'] || '').match(/^([^()]+)\(([^)]+)\)/);
    if (angM) {
      setStaffSelectVal('staff_rfq_jib_angle', angM[1].trim());
      setStaffSelectVal('staff_rfq_jib_rot', angM[2].trim());
    }
    const shipM = remStr.match(/Ship Loc:\s*([^|]+)/i);
    if (shipM) setV('jib_ship', shipM[1].trim());
    applyScopeMap('staff_rfq_jib_sc', {
      crane: 'crane', hoist: 'hoist', trans: 'trans', inst: 'inst', hydra: 'hydra'
    });
  } else if (eq === 'kbk') {
    if (prod) setStaffSelectVal('staff_rfq_kbk_subtype', prod.replace(/kbk\s*\/\s*lcs/gi, 'LCS').replace(/kbk\s*\/\s*light crane system/gi, 'LCS Light Crane System').replace(/kbk/gi, 'LCS'));
    setV('kbk_swl', cleanVal(kv['swl'] || kv['cap'] || kv['capacity']));
    setV('kbk_span', cleanVal(kv['span'] || kv['span/width']));
    setV('kbk_height', cleanVal(kv['height'] || kv['hol']));
    setV('kbk_bay', cleanVal(kv['bay'] || kv['bay length']));
    setV('kbk_qty', cleanVal(kv['qty']));
    const ctC = cleanVal(kv['ct'] || kv['number of ct']);
    setV('kbk_ct_count', ctC);
    const hRaw = String(kv['hoists'] || kv['number of hoist'] || '').replace(/\([^)]+\)/, '').trim();
    setV('kbk_hoist_count', cleanVal(hRaw) || ctC);
    const hEl = document.getElementById('staff_rfq_kbk_hoist_count');
    if (hEl) hEl.dataset.manual = (hRaw && hRaw !== ctC) ? '1' : '';
    const hmM = String(kv['hoists'] || '').match(/\(([^)]+)\)/);
    if (hmM) setStaffSelectVal('staff_rfq_kbk_hoist_make', hmM[1].trim());
    if (kv['lt'] || kv['long travel']) setStaffSelectVal('staff_rfq_kbk_lt', kv['lt'] || kv['long travel']);
    if (kv['ct drive'] || kv['cross travel']) setStaffSelectVal('staff_rfq_kbk_ct', kv['ct drive'] || kv['cross travel']);
    if (kv['op'] || kv['operation']) setStaffSelectVal('staff_rfq_kbk_op', kv['op'] || kv['operation']);
    if (kv['loc'] || kv['location']) setStaffSelectVal('staff_rfq_kbk_loc', kv['loc'] || kv['location']);
    applyScopeMap('staff_rfq_kbk_sc', {
      col: 'col', cross: 'crossbeam', runway: 'runway', hardware: 'hardware',
      surface: 'surface', trans: 'trans', inst: 'inst', hydra: 'hydra'
    });
  } else if (eq === 'monorail') {
    if (prod) setStaffSelectVal('staff_rfq_mono_subtype', prod);
    setV('mono_swl', cleanVal(kv['cap'] || kv['capacity'] || kv['swl']));
    setV('mono_qty', cleanVal(kv['qty']));
    setV('mono_hol', cleanVal(kv['lifting height'] || kv['hol']));
    setV('mono_bay', cleanVal(kv['bay length'] || kv['bay']));
    setV('mono_cols', cleanVal(kv['columns'] || kv['no of columns']));
    if (kv['hoist make'] || kv['hoists make']) setStaffSelectVal('staff_rfq_mono_hoist_make', kv['hoist make'] || kv['hoists make']);
    if (kv['hoist scope']) setStaffSelectVal('staff_rfq_mono_sc_hoist', kv['hoist scope']);
    applyScopeMap('staff_rfq_mono_sc', {
      hoist: 'hoist', beam: 'beam', track: 'beam', col: 'cols', bus: 'busbar', trans: 'trans', inst: 'inst', hydra: 'hydra'
    });
  } else {
    if (prod) setStaffSelectVal('staff_rfq_hst_type', prod);
    setV('hst_swl', cleanVal(kv['swl']));
    setV('hst_qty', cleanVal(kv['qty']));
    setV('hst_hol', cleanVal(kv['hol']));
    if (kv['trolley']) setStaffSelectVal('staff_rfq_hst_trolley', kv['trolley']);
    const makeM = specsStr.match(/Hoist\s*\(([^)]+)\)/i);
    if (makeM) setStaffSelectVal('staff_rfq_hst_make', makeM[1].trim());
    if (kv['beam']) {
      const bm = kv['beam'].match(/^([^(]+)\(([^)]+)\)/);
      if (bm) {
        setStaffSelectVal('staff_rfq_hst_beam', bm[1].trim());
        setV('hst_beam_mm', bm[2].trim());
      } else {
        setStaffSelectVal('staff_rfq_hst_beam', kv['beam']);
      }
    }
    applyScopeMap('staff_rfq_hst_sc', {
      hoist: 'hoist', power: 'busbar', festoon: 'busbar', trans: 'trans', inst: 'inst', hydra: 'hydra'
    });
  }

  // Extract remaining free-text notes (strip auto-generated Bay Multi / Ship Loc / Hoist Make / Scope -> segments)
  const extraNotes = remStr
    .split('|')
    .map(s => s.trim())
    .filter(s => s && !/^(Bay Multi:|Ship Loc:|Supply:|Hoist Make:|Hoist Scope:|(?:LCS Structure|Scope)\s*->)/i.test(s));
  // If old lead had unformatted specs without SWL/Span fields extracted, show original specs in remarks box if not already structured
  const hasStructuredKVs = Object.keys(kv).length >= 2;
  if (!hasStructuredKVs && specsStr && !extraNotes.includes(specsStr)) {
    extraNotes.unshift(specsStr);
  }
  setV('remarks', extraNotes.join(' | '));
}

function configureStaffRfqModalChrome(isEdit, lead) {
  const titleEl = document.getElementById('staffRfqModalTitle');
  const iconEl = document.getElementById('staffRfqModalIcon');
  const saveBtn = document.getElementById('staffRfqSaveBtn');
  const sampleBtn = document.getElementById('staffRfqSampleBtn');
  const shareBtn = document.getElementById('staffRfqShareInboxBtn');
  const clearBtn = document.getElementById('staffRfqClearBtn');
  const exEl = document.getElementById('staffRfqExistingAttach');

  if (isEdit && lead) {
    const srText = lead.Sr ? ` (Sr #${lead.Sr})` : '';
    if (iconEl) iconEl.textContent = '✏️';
    if (titleEl) titleEl.textContent = `Complete Technical RFQ Sheet — View & Update${srText}`;
    if (saveBtn) {
      saveBtn.textContent = '💾 Save RFQ Changes';
      saveBtn.style.background = 'var(--green)';
      saveBtn.style.color = '#0b141a';
    }
    if (sampleBtn) sampleBtn.style.display = 'none';
    if (shareBtn) shareBtn.style.display = 'none';
    if (clearBtn) clearBtn.style.display = 'none';
  } else {
    if (iconEl) iconEl.textContent = '📋';
    if (titleEl) titleEl.textContent = 'Add New RFQ (Technical Sheet / Email / Screenshot)';
    if (saveBtn) {
      saveBtn.textContent = '💾 Save RFQ Lead';
      saveBtn.style.background = '';
      saveBtn.style.color = '';
    }
    if (sampleBtn) sampleBtn.style.display = '';
    if (shareBtn) shareBtn.style.display = '';
    if (clearBtn) clearBtn.style.display = '';
    if (exEl) exEl.innerHTML = '<span style="color:var(--txt3);">Optional site photo, sketch, or GA drawing</span>';
  }
}

function openStaffAddRfqModal(options = {}) {
  _staffRfqOpts = options || {};
  window._staffRfqQueuedProducts = [];
  ensureStaffAddRfqModalInDOM();
  renderStaffRfqProductQueue();
  const multiWrap = document.getElementById('staffRfqMultiWrap');
  if (multiWrap) multiWrap.style.display = 'block';
  const isEdit = Boolean(_staffRfqOpts.lead);
  if (isEdit) {
    populateStaffRfqModalFromLead(_staffRfqOpts.lead);
  } else {
    resetStaffAddRfqForm(true);
    restoreStaffRfqDraftFromStorage('mg_staff_rfq_draft');
    const dateEl = document.getElementById('staff_rfq_date');
    if (dateEl && !dateEl.value) dateEl.value = new Date().toISOString().slice(0, 10);
    const ownerSel = document.getElementById('staff_rfq_owner');
    if (ownerSel && typeof getLoggedInLeadOwner === 'function') {
      const defOwner = getLoggedInLeadOwner();
      if ([...ownerSel.options].some(o => o.value === defOwner)) ownerSel.value = defOwner;
    }
  }
  configureStaffRfqModalChrome(isEdit, _staffRfqOpts.lead);
  switchStaffRfqTab(_staffRfqOpts.defaultTab || 'sheet');
  document.getElementById('staffAddRfqOverlay').classList.add('open');
}

function openStaffEditRfqModal(lead, options = {}) {
  if (!lead) return;
  openStaffAddRfqModal({ ...options, lead, defaultTab: 'sheet' });
}

function closeStaffAddRfqModal() {
  const el = document.getElementById('staffAddRfqOverlay');
  if (el) el.classList.remove('open');
}

function switchStaffRfqTab(tab) {
  ['sheet', 'text', 'ocr'].forEach(t => {
    const btn = document.getElementById('staffRfqTabBtn_' + t);
    if (btn) {
      btn.style.borderColor = (t === tab) ? 'var(--blue)' : 'var(--bdr2)';
      btn.style.background = (t === tab) ? 'rgba(59,130,246,0.16)' : '';
      btn.style.color = (t === tab) ? 'var(--txt)' : 'var(--txt2)';
    }
  });
  const textPane = document.getElementById('staffRfqPane_text');
  const ocrPane = document.getElementById('staffRfqPane_ocr');
  if (textPane) textPane.style.display = tab === 'text' ? 'block' : 'none';
  if (ocrPane) ocrPane.style.display = tab === 'ocr' ? 'block' : 'none';
}

const STAFF_RFQ_DRAFT_FIELDS = [
  'staff_rfq_company', 'staff_rfq_contact', 'staff_rfq_phone', 'staff_rfq_email',
  'staff_rfq_location', 'staff_rfq_state', 'staff_rfq_date', 'staff_rfq_status',
  'staff_rfq_owner', 'staff_rfq_source', 'staff_rfq_remarks', 'staff_rfq_ownerOther',
  'staff_rfq_eot_subtype', 'staff_rfq_eot_swl', 'staff_rfq_eot_qty', 'staff_rfq_eot_span', 'staff_rfq_eot_travel', 'staff_rfq_eot_hol', 'staff_rfq_eot_ctrl', 'staff_rfq_eot_env',
  'staff_rfq_jib_swl', 'staff_rfq_jib_qty', 'staff_rfq_jib_span', 'staff_rfq_jib_hol', 'staff_rfq_jib_mount', 'staff_rfq_jib_ship',
  'staff_rfq_hst_swl', 'staff_rfq_hst_qty', 'staff_rfq_hst_hol', 'staff_rfq_hst_beam_mm',
  'staff_rfq_mono_swl', 'staff_rfq_mono_qty', 'staff_rfq_mono_hol', 'staff_rfq_mono_bay', 'staff_rfq_mono_cols',
  'staff_rfq_kbk_swl', 'staff_rfq_kbk_span', 'staff_rfq_kbk_height', 'staff_rfq_kbk_bay', 'staff_rfq_kbk_ct_count', 'staff_rfq_kbk_hoist_count', 'staff_rfq_kbk_qty',
  'staffRfqRawText'
];

function saveStaffRfqDraft() {
  if (_staffRfqOpts && _staffRfqOpts.lead) return;
  try {
    const data = {};
    let hasAny = false;
    STAFF_RFQ_DRAFT_FIELDS.forEach(id => {
      const el = document.getElementById(id);
      if (el && el.value) {
        data[id] = el.value;
        if (!['staff_rfq_date','staff_rfq_status','staff_rfq_owner','staff_rfq_source','staff_rfq_eot_subtype','staff_rfq_eot_ctrl','staff_rfq_eot_env','staff_rfq_jib_mount'].includes(id)) {
          hasAny = true;
        }
      }
    });
    if (hasAny) {
      data._equipType = (window._rfqEquipType && window._rfqEquipType['staff_rfq']) || 'eot';
      localStorage.setItem('mg_staff_rfq_draft', JSON.stringify(data));
    }
  } catch {}
}

function restoreStaffRfqDraftFromStorage(key = 'mg_staff_rfq_draft') {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (data._equipType) switchRfqEquipType('staff_rfq', data._equipType);
    STAFF_RFQ_DRAFT_FIELDS.forEach(id => {
      const el = document.getElementById(id);
      if (el && data[id] !== undefined) el.value = data[id];
    });
    const rb = document.getElementById('staffRfqRestoreBtn');
    if (rb) rb.style.display = localStorage.getItem('mg_staff_rfq_prev') ? 'inline-block' : 'none';
    return true;
  } catch { return false; }
}

function clearStaffAddRfqWithUndo() {
  try {
    const cur = localStorage.getItem('mg_staff_rfq_draft');
    if (cur) localStorage.setItem('mg_staff_rfq_prev', cur);
    localStorage.removeItem('mg_staff_rfq_draft');
  } catch {}
  resetStaffAddRfqForm();
  const rb = document.getElementById('staffRfqRestoreBtn');
  if (rb && localStorage.getItem('mg_staff_rfq_prev')) rb.style.display = 'inline-block';
}
window.clearStaffAddRfqWithUndo = clearStaffAddRfqWithUndo;

function restorePreviousStaffRfqDraft() {
  if (restoreStaffRfqDraftFromStorage('mg_staff_rfq_prev')) {
    saveStaffRfqDraft();
    if (typeof showToast === 'function') showToast({ type: 'info', title: 'Previous Data Restored', message: 'Your previously filled RFQ details were restored.' });
  }
}
window.restorePreviousStaffRfqDraft = restorePreviousStaffRfqDraft;

function resetStaffAddRfqForm(keepDraft = false) {
  if (!keepDraft) { try { localStorage.removeItem('mg_staff_rfq_draft'); } catch {} }
  _staffUploadedRfqFile = null;
  const pw = document.getElementById('staffRfqPreviewWrap'); if (pw) pw.style.display = 'none';
  [
    'staff_rfq_company', 'staff_rfq_contact', 'staff_rfq_phone', 'staff_rfq_email',
    'staff_rfq_location', 'staff_rfq_state', 'staff_rfq_remarks', 'staff_rfq_ownerOther',
    'staff_rfq_eot_swl', 'staff_rfq_eot_qty', 'staff_rfq_eot_span', 'staff_rfq_eot_travel', 'staff_rfq_eot_hol',
    'staff_rfq_jib_swl', 'staff_rfq_jib_qty', 'staff_rfq_jib_span', 'staff_rfq_jib_hol', 'staff_rfq_jib_ship',
    'staff_rfq_hst_swl', 'staff_rfq_hst_qty', 'staff_rfq_hst_hol', 'staff_rfq_hst_beam_mm',
    'staff_rfq_mono_swl', 'staff_rfq_mono_qty', 'staff_rfq_mono_hol', 'staff_rfq_mono_bay', 'staff_rfq_mono_cols',
    'staff_rfq_kbk_swl', 'staff_rfq_kbk_span', 'staff_rfq_kbk_height', 'staff_rfq_kbk_bay', 'staff_rfq_kbk_ct_count', 'staff_rfq_kbk_hoist_count', 'staff_rfq_kbk_qty', 'staffRfqRawText',
    'staffRfqAttachFile', 'staffRfqFileInput'
  ].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  if (document.getElementById('staff_rfq_date')) document.getElementById('staff_rfq_date').value = new Date().toISOString().slice(0, 10);
  if (document.getElementById('staff_rfq_status')) document.getElementById('staff_rfq_status').value = 'QUOTATION REQ.';
  if (document.getElementById('staff_rfq_source')) document.getElementById('staff_rfq_source').value = 'MAIL';
  if (document.getElementById('staff_rfq_eot_struct')) {
    document.getElementById('staff_rfq_eot_struct').value = 'Crane';
    syncEotStructureScope('staff_rfq', 'Crane');
  }
  const kbkHoistEl = document.getElementById('staff_rfq_kbk_hoist_count');
  if (kbkHoistEl) kbkHoistEl.dataset.manual = '';
  ['staff_rfq_eot_hoist_make', 'staff_rfq_jib_hoist_make', 'staff_rfq_hst_make', 'staff_rfq_mono_hoist_make', 'staff_rfq_kbk_hoist_make'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = 'Malgudi Make';
  });
  if (document.getElementById('staff_rfq_hst_type')) document.getElementById('staff_rfq_hst_type').value = 'Electric Wire Rope Hoist';
  if (document.getElementById('staff_rfq_hst_beam')) document.getElementById('staff_rfq_hst_beam').value = 'ISMB Beam';
  if (document.getElementById('staff_rfq_hst_trolley')) document.getElementById('staff_rfq_hst_trolley').value = 'Power Trolley';
  if (document.getElementById('staff_rfq_owner') && typeof getLoggedInLeadOwner === 'function') {
    document.getElementById('staff_rfq_owner').value = getLoggedInLeadOwner();
  }
  if (document.getElementById('staff_rfq_ownerOtherWrap')) document.getElementById('staff_rfq_ownerOtherWrap').style.display = 'none';
  if (document.getElementById('staff_rfq_historyNote')) document.getElementById('staff_rfq_historyNote').style.display = 'none';
  if (document.getElementById('staffRfqPreviewWrap')) document.getElementById('staffRfqPreviewWrap').style.display = 'none';
  if (document.getElementById('staffRfqExtractBanner')) document.getElementById('staffRfqExtractBanner').style.display = 'none';
  switchRfqEquipType('staff_rfq', 'eot');
}

function setStaffExtractBanner(msg, showPulse = true) {
  const box = document.getElementById('staffRfqExtractBanner');
  const txt = document.getElementById('staffRfqExtractMsg');
  if (box && txt) {
    box.style.display = 'flex';
    txt.textContent = msg;
    const p = box.querySelector('.pulse');
    if (p) p.style.display = showPulse ? 'inline-block' : 'none';
  }
}

const MALGUDI_STATE_SUGGESTIONS = [
  { name: 'Maharashtra', code: 'MH', type: 'State', rank: 1, aliases: ['mh', 'maha', 'maharastra', 'pune', 'mumbai', 'nashik', 'nagpur', 'aurangabad', 'chakan', 'bhosari', 'thane', 'kolhapur'] },
  { name: 'Gujarat', code: 'GJ', type: 'State', rank: 2, aliases: ['gj', 'guj', 'gujrat', 'ahmedabad', 'vadodara', 'surat', 'rajkot', 'vapi', 'bharuch', 'ankleshwar'] },
  { name: 'Tamil Nadu', code: 'TN', type: 'State', rank: 3, aliases: ['tn', 'tamilnadu', 'chennai', 'coimbatore', 'hosur', 'trichy', 'madurai', 'salem'] },
  { name: 'Karnataka', code: 'KA', type: 'State', rank: 4, aliases: ['ka', 'kar', 'karnatka', 'bengaluru', 'bangalore', 'belgaum', 'mysore', 'hubli'] },
  { name: 'Telangana', code: 'TS', type: 'State', rank: 5, aliases: ['ts', 'tg', 'telengana', 'hyderabad', 'secunderabad', 'warangal'] },
  { name: 'Uttar Pradesh', code: 'UP', type: 'State', rank: 6, aliases: ['up', 'noida', 'greater noida', 'ghaziabad', 'lucknow', 'kanpur', 'agra'] },
  { name: 'Rajasthan', code: 'RJ', type: 'State', rank: 7, aliases: ['rj', 'raj', 'jaipur', 'bhiwadi', 'udaipur', 'jodhpur', 'kota', 'alwar'] },
  { name: 'Madhya Pradesh', code: 'MP', type: 'State', rank: 8, aliases: ['mp', 'indore', 'bhopal', 'pithampur', 'jabalpur', 'gwalior', 'mandideep'] },
  { name: 'Haryana', code: 'HR', type: 'State', rank: 9, aliases: ['hr', 'har', 'gurugram', 'gurgaon', 'faridabad', 'manesar', 'panipat', 'sonipat'] },
  { name: 'Delhi', code: 'DL', type: 'UT', rank: 10, aliases: ['dl', 'new delhi', 'ncr', 'del'] },
  { name: 'West Bengal', code: 'WB', type: 'State', rank: 11, aliases: ['wb', 'bengal', 'kolkata', 'howrah', 'durgapur', 'haldia'] },
  { name: 'Punjab', code: 'PB', type: 'State', rank: 12, aliases: ['pb', 'ludhiana', 'jalandhar', 'amritsar', 'mohali', 'chandigarh'] },
  { name: 'Andhra Pradesh', code: 'AP', type: 'State', rank: 13, aliases: ['ap', 'visakhapatnam', 'vizag', 'vijayawada', 'tirupati', 'guntur'] },
  { name: 'Odisha', code: 'OD', type: 'State', rank: 14, aliases: ['od', 'or', 'orissa', 'orrisa', 'bhubaneswar', 'rourkela', 'cuttack', 'jharsuguda'] },
  { name: 'Chhattisgarh', code: 'CG', type: 'State', rank: 15, aliases: ['cg', 'ct', 'chattisgarh', 'raipur', 'bhilai', 'korba', 'bilaspur'] },
  { name: 'Jharkhand', code: 'JH', type: 'State', rank: 16, aliases: ['jh', 'jamshedpur', 'ranchi', 'dhanbad', 'bokaro'] },
  { name: 'Kerala', code: 'KL', type: 'State', rank: 17, aliases: ['kl', 'kochi', 'cochin', 'thiruvananthapuram', 'thrissur', 'calicut'] },
  { name: 'Uttarakhand', code: 'UK', type: 'State', rank: 18, aliases: ['uk', 'ua', 'uttranchal', 'haridwar', 'rudrapur', 'dehradun', 'pantnagar'] },
  { name: 'Goa', code: 'GA', type: 'State', rank: 19, aliases: ['ga', 'panaji', 'vasco', 'verna', 'margao'] },
  { name: 'Bihar', code: 'BR', type: 'State', rank: 20, aliases: ['br', 'patna', 'gaya', 'muzaffarpur'] },
  { name: 'Assam', code: 'AS', type: 'State', rank: 21, aliases: ['as', 'guwahati', 'dibrugarh', 'silchar'] },
  { name: 'Himachal Pradesh', code: 'HP', type: 'State', rank: 22, aliases: ['hp', 'baddi', 'solan', 'shimla', 'parwanoo'] },
  { name: 'Jammu & Kashmir', code: 'JK', type: 'UT', rank: 23, aliases: ['jk', 'jammu and kashmir', 'jammu', 'srinagar'] },
  { name: 'Chandigarh', code: 'CH', type: 'UT', rank: 24, aliases: ['ch'] },
  { name: 'Dadra & Nagar Haveli and Daman & Diu', code: 'DN', type: 'UT', rank: 25, aliases: ['dn', 'dd', 'silvassa', 'daman', 'diu', 'dadra'] },
  { name: 'Puducherry', code: 'PY', type: 'UT', rank: 26, aliases: ['py', 'pondicherry'] },
  { name: 'Tripura', code: 'TR', type: 'State', rank: 27, aliases: ['tr', 'agartala'] },
  { name: 'Meghalaya', code: 'ML', type: 'State', rank: 28, aliases: ['ml', 'shillong'] },
  { name: 'Manipur', code: 'MN', type: 'State', rank: 29, aliases: ['mn', 'imphal'] },
  { name: 'Nagaland', code: 'NL', type: 'State', rank: 30, aliases: ['nl', 'dimapur', 'kohima'] },
  { name: 'Arunachal Pradesh', code: 'AR', type: 'State', rank: 31, aliases: ['ar', 'itanagar'] },
  { name: 'Mizoram', code: 'MZ', type: 'State', rank: 32, aliases: ['mz', 'aizawl'] },
  { name: 'Sikkim', code: 'SK', type: 'State', rank: 33, aliases: ['sk', 'gangtok'] },
  { name: 'Ladakh', code: 'LA', type: 'UT', rank: 34, aliases: ['la', 'leh', 'kargil'] },
  { name: 'Andaman & Nicobar Islands', code: 'AN', type: 'UT', rank: 35, aliases: ['an', 'port blair'] },
  { name: 'Lakshadweep', code: 'LD', type: 'UT', rank: 36, aliases: ['ld'] },
  { name: 'International', code: 'INTL', type: 'Region', rank: 37, aliases: ['export', 'abroad', 'overseas'] },
  { name: 'United Arab Emirates (UAE)', code: 'UAE', type: 'Export', rank: 38, aliases: ['uae', 'dubai', 'abu dhabi', 'sharjah'] },
  { name: 'Saudi Arabia', code: 'KSA', type: 'Export', rank: 39, aliases: ['ksa', 'riyadh', 'dammam', 'jeddah'] },
  { name: 'Oman', code: 'OM', type: 'Export', rank: 40, aliases: ['muscat', 'sohar'] }
];

const _stateSuggestActiveIdx = {};
const _stateSuggestMatches = {};

function escapeStateHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function filterMalgudiStates(rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return MALGUDI_STATE_SUGGESTIONS.slice(0, 10);

  const scored = [];
  for (const item of MALGUDI_STATE_SUGGESTIONS) {
    const lname = item.name.toLowerCase();
    const lcode = item.code.toLowerCase();
    let score = 0;
    if (lname === q || lcode === q) score = 100;
    else if (lname.startsWith(q)) score = 90;
    else if (lname.split(/\s+|\//).some(w => w.startsWith(q))) score = 75;
    else if (item.aliases.some(a => a === q || a.startsWith(q))) score = 65;
    else if (lname.includes(q)) score = 55;
    else if (item.aliases.some(a => a.includes(q))) score = 40;
    if (score > 0) scored.push({ item, score });
  }
  scored.sort((a, b) => (b.score - a.score) || (a.item.rank - b.item.rank));
  return scored.slice(0, 10).map(s => s.item);
}

function highlightStateMatch(name, rawQuery) {
  const safeName = escapeStateHtml(name);
  const q = String(rawQuery || '').trim();
  if (!q) return safeName;
  const idx = name.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return safeName;
  const pre = escapeStateHtml(name.slice(0, idx));
  const mid = escapeStateHtml(name.slice(idx, idx + q.length));
  const post = escapeStateHtml(name.slice(idx + q.length));
  return `${pre}<mark style="background:rgba(59,130,246,0.28);color:inherit;border-radius:2px;padding:0 1px;">${mid}</mark>${post}`;
}

function renderStateSuggestBox(inputId, boxId, matches, query) {
  const box = document.getElementById(boxId);
  if (!box) return;
  _stateSuggestMatches[inputId] = matches;
  if (!matches.length) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  const activeIdx = Math.max(0, Math.min(_stateSuggestActiveIdx[inputId] || 0, matches.length - 1));
  _stateSuggestActiveIdx[inputId] = activeIdx;

  box.innerHTML = matches.map((m, idx) => {
    const safeArg = m.name.replace(/'/g, "\\'");
    return `<div class="rfq-suggest-item ${idx === activeIdx ? 'active' : ''}" data-state-idx="${idx}" onmousedown="event.preventDefault(); pickStateSuggestion('${inputId}', '${boxId}', '${safeArg}')">
      <div class="rfq-state-row">
        <span style="font-weight:700;color:var(--txt);">${highlightStateMatch(m.name, query)}</span>
        <span class="rfq-state-badge">${escapeStateHtml(m.code)} · ${escapeStateHtml(m.type)}</span>
      </div>
    </div>`;
  }).join('');
  box.style.display = 'block';
}

function onStateInputSuggest(inputId, boxId, showAllOnEmpty = true) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const q = String(inp.value || '').trim();
  if (!q && !showAllOnEmpty) {
    hideStateSuggestBox(boxId);
    return;
  }
  _stateSuggestActiveIdx[inputId] = 0;
  const matches = filterMalgudiStates(q);
  renderStateSuggestBox(inputId, boxId, matches, q);
}

function pickStateSuggestion(inputId, boxId, stateName) {
  const inp = document.getElementById(inputId);
  if (inp) {
    inp.value = stateName;
  }
  hideStateSuggestBox(boxId);
}

function hideStateSuggestBox(boxId) {
  const box = document.getElementById(boxId);
  if (box) box.style.display = 'none';
}

function onStateInputKeydown(e, inputId, boxId) {
  const box = document.getElementById(boxId);
  const matches = _stateSuggestMatches[inputId] || [];
  if (!box || box.style.display === 'none' || !matches.length) return;

  let idx = _stateSuggestActiveIdx[inputId] || 0;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    idx = (idx + 1) % matches.length;
    _stateSuggestActiveIdx[inputId] = idx;
    const inp = document.getElementById(inputId);
    renderStateSuggestBox(inputId, boxId, matches, inp ? inp.value : '');
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    idx = (idx - 1 + matches.length) % matches.length;
    _stateSuggestActiveIdx[inputId] = idx;
    const inp = document.getElementById(inputId);
    renderStateSuggestBox(inputId, boxId, matches, inp ? inp.value : '');
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const chosen = matches[idx] || matches[0];
    if (chosen) pickStateSuggestion(inputId, boxId, chosen.name);
  } else if (e.key === 'Escape' || e.key === 'Tab') {
    hideStateSuggestBox(boxId);
  }
}

function lookupStaffRfqCompany(prefix, val) {
  const box = document.getElementById(prefix + '_suggestBox');
  const note = document.getElementById(prefix + '_historyNote');
  if (note) note.style.display = 'none';
  if (!box) return;
  const q = String(val || '').trim();
  if (q.length < 2) { box.style.display = 'none'; box.innerHTML = ''; return; }
  clearTimeout(_staffCompanyLookupTimer);
  _staffCompanyLookupTimer = setTimeout(async () => {
    try {
      const res = await fetch(`${MALGUDI.API}/leads/company-lookup?q=${encodeURIComponent(q)}`);
      if (!res.ok) return;
      const data = await res.json();
      _staffCompanyMatches = data.matches || [];
      if (!_staffCompanyMatches.length) { box.style.display = 'none'; return; }
      box.innerHTML = _staffCompanyMatches.map((m, idx) => `
        <div class="rfq-suggest-item" onclick="selectStaffPastCompany('${prefix}', ${idx})">
          <div style="font-weight:700;color:var(--txt);display:flex;justify-content:space-between;gap:6px;">
            <span>${m.companyName}</span>
            <span style="font-size:0.68rem;color:${m.winCount ? '#10b981' : '#fde047'};white-space:nowrap;">${m.totalLeads} past • ${m.winCount} WIN</span>
          </div>
          <div style="font-size:0.69rem;color:var(--txt3);margin-top:2px;">
            ${m.contactPerson || 'No contact'} · ${m.phone || '-'} · ${m.location || ''}${m.state ? ', ' + m.state : ''}
          </div>
        </div>
      `).join('');
      box.style.display = 'block';
    } catch { box.style.display = 'none'; }
  }, 180);
}

function selectStaffPastCompany(prefix, idx) {
  const m = _staffCompanyMatches[idx];
  if (!m) return;
  const setIf = (id, v) => { const el = document.getElementById(prefix + '_' + id); if (el && v) el.value = v; };
  if (document.getElementById(prefix + '_company')) document.getElementById(prefix + '_company').value = m.companyName;
  setIf('contact', m.contactPerson);
  setIf('phone', m.phone);
  setIf('email', m.email);
  setIf('location', m.location);
  setIf('state', m.state);
  const ownerSel = document.getElementById(prefix + '_owner');
  if (ownerSel && m.leadOwner) {
    const opt = [...ownerSel.options].find(o => o.value.toUpperCase() === m.leadOwner.toUpperCase());
    if (opt) ownerSel.value = opt.value;
  }
  const box = document.getElementById(prefix + '_suggestBox');
  if (box) box.style.display = 'none';
  const note = document.getElementById(prefix + '_historyNote');
  if (note) {
    note.textContent = `✅ Existing Customer: ${m.totalLeads} past inquiry(s), ${m.winCount} WIN (Last: ${m.lastDate || '-'} · ${m.lastStatus || '-'})`;
    note.style.display = 'block';
  }
}

function applyExtractedRfqToSheet(fields, rawText = '') {
  const setVal = (id, v) => { const el = document.getElementById('staff_rfq_' + id); if (el && v) el.value = v; };
  setVal('company', fields['Company Name']);
  setVal('contact', fields['Contact Person']);
  setVal('phone', fields['Phone']);
  setVal('email', fields['Email']);
  setVal('location', fields['Location']);
  setVal('state', fields['State']);
  if (fields['Date']) setVal('date', fields['Date']);
  if (fields['Inquiry Status']) setStaffSelectVal('staff_rfq_status', fields['Inquiry Status']);
  if (fields['Lead Owner']) setStaffSelectVal('staff_rfq_owner', fields['Lead Owner']);
  if (fields['Lead Source']) setStaffSelectVal('staff_rfq_source', fields['Lead Source']);

  const sm = (fields && fields.specMap) ? fields.specMap : {};
  const combined = [fields['Product Type'], fields['Capacity / Specs'], rawText].filter(Boolean).join(' ');
  const swlM = combined.match(/(?:Safe\s*Working\s*Load\s*(?:\(SWL\))?\s*[:\-|\t ]+|Capacity\s*[:\-|\t ]+|SWL\s*[:\-|\t ]+)?(\d+(?:\.\d+)?\s*(?:MT|Tons|Ton|KGS|KG|T)\b)/i);
  const qtyM = combined.match(/(?:Qty|Quantity)\s*[:\-|\t ]+(\d+(?:\s*(?:Nos?\.?|Units?))?)/i);
  const spanM = combined.match(/Span(?:\s*\/\s*Width)?\s*[:\-|\t ]+(\d+(?:\.\d+)?\s*(?:meters|meter|mtrs|mtr|m)?)/i);
  const travelM = combined.match(/(?:Long\s*Travel\s*(?:\(LT\))?|Travel\s*(?:Length)?|Bay\s*(?:Length)?)\s*[:\-|\t ]+(\d+(?:\.\d+)?\s*(?:meters|meter|mtrs|mtr|m)?)/i);
  const holM = combined.match(/(?:Height\s*of\s*Lift\s*(?:\(HOL\))?|Lifting\s*Height|Lift|HOL)\s*[:\-|\t ]+(\d+(?:\.\d+)?\s*(?:meters|meter|mtrs|mtr|m)?)/i);
  const heightM = combined.match(/(?:^|\s|\b)Height\s*[:\-\t ]*(\d+(?:\.\d+)?\s*(?:meters|meter|mtrs|mtr|m)?)/i);
  const ctCountM = combined.match(/Number\s*of\s*CT\s*[:\-\t ]*(\d+(?:\s*Nos?\.?)?)/i);
  const colsM = combined.match(/(?:No\.?\s*of\s*Columns|Columns)\s*[:\-\t ]*(\d+(?:\s*Nos?\.?)?)/i);

  let equipType = 'eot';
  if (/\bkbk\b|\blcs\b|light crane/i.test(combined)) equipType = 'kbk';
  else if (/\bmonorail\b/i.test(combined)) equipType = 'monorail';
  else if (/\bjib\b/i.test(combined)) equipType = 'jib';
  else if (/\bhoist\b/i.test(combined) && !/eot|gantry|girder/i.test(combined)) equipType = 'hoist';

  switchRfqEquipType('staff_rfq', equipType);
  if (equipType === 'kbk') {
    if (swlM) setVal('kbk_swl', swlM[1]);
    if (spanM) setVal('kbk_span', spanM[1]);
    if (heightM || holM) setVal('kbk_height', (heightM || holM)[1]);
    if (travelM) setVal('kbk_bay', travelM[1]);
    if (qtyM) setVal('kbk_qty', qtyM[1]);
    if (ctCountM) {
      setVal('kbk_ct_count', ctCountM[1]);
      syncKbkHoistFromCt('staff_rfq');
    }
    if (/outdoor/i.test(combined) && !/indoor/i.test(combined)) setStaffSelectVal('staff_rfq_kbk_loc', 'Outdoor');
    if (/rrc|radio\s*remote/i.test(combined) && /pendant/i.test(combined)) setStaffSelectVal('staff_rfq_kbk_op', 'Pendant Push Button Control / RRC');
    else if (/rrc|radio\s*remote/i.test(combined)) setStaffSelectVal('staff_rfq_kbk_op', 'Radio Remote Control (RRC)');
  } else if (equipType === 'monorail') {
    if (swlM) setVal('mono_swl', swlM[1]);
    if (qtyM) setVal('mono_qty', qtyM[1]);
    if (holM) setVal('mono_hol', holM[1]);
    if (travelM) setVal('mono_bay', travelM[1]);
    if (colsM) setVal('mono_cols', colsM[1]);
    if (/vendor/i.test(combined)) setStaffSelectVal('staff_rfq_mono_sc_hoist', 'Vendor Scope');
  } else if (equipType === 'jib') {
    if (swlM) setVal('jib_swl', swlM[1]);
    if (qtyM) setVal('jib_qty', qtyM[1]);
    if (spanM) setVal('jib_span', spanM[1]);
    if (holM) setVal('jib_hol', holM[1]);
  } else if (equipType === 'hoist') {
    if (swlM) setVal('hst_swl', swlM[1]);
    if (qtyM) setVal('hst_qty', qtyM[1]);
    if (holM) setVal('hst_hol', holM[1]);
  } else {
    const subSel = document.getElementById('staff_rfq_eot_subtype');
    if (subSel) {
      if (/\bdgeot\b|dg\s*eot|double\s*girder/i.test(combined)) {
        setStaffSelectVal('staff_rfq_eot_subtype', 'Double Girder EOT Crane');
      } else if (/\bsgeot\b|sg\s*eot|single\s*girder/i.test(combined)) {
        setStaffSelectVal('staff_rfq_eot_subtype', 'Single Girder EOT Crane');
      } else if (fields['Product Type']) {
        const mOpt = [...subSel.options].find(o => o.value.toLowerCase() === fields['Product Type'].toLowerCase());
        if (mOpt) subSel.value = mOpt.value;
      }
    }
    if (/operation\s*[:\-|]?\s*pendant/i.test(combined) || /\bpendant\b/i.test(combined)) {
      setStaffSelectVal('staff_rfq_eot_ctrl', 'Pendant');
    } else if (/rrc|radio\s*remote/i.test(combined)) {
      setStaffSelectVal('staff_rfq_eot_ctrl', 'RRC');
    }
    if (/rail\s*[:\-|]?\s*already\s*present/i.test(combined)) setStaffSelectVal('staff_rfq_sc_rail', 'Customer Scope');
    if (/gantry\s*[:\-|]?\s*already\s*present/i.test(combined)) setStaffSelectVal('staff_rfq_sc_gantry', 'Customer Scope');
    if (swlM) setVal('eot_swl', swlM[1]);
    if (qtyM) setVal('eot_qty', qtyM[1]);
    if (spanM) setVal('eot_span', spanM[1]);
    if (travelM) setVal('eot_travel', travelM[1]);
    if (holM) setVal('eot_hol', holM[1]);
  }
  if (equipType === 'jib' && (sm['JIB Crane Type'] || sm['Mounting Type'])) {
    setStaffSelectVal('staff_rfq_jib_mount', sm['JIB Crane Type'] || sm['Mounting Type']);
  }
  if (equipType === 'eot') {
    if (sm['Control Type']) setStaffSelectVal('staff_rfq_eot_ctrl', sm['Control Type']);
    if (sm['Operating Environment']) setStaffSelectVal('staff_rfq_eot_env', sm['Operating Environment']);
  }
  if (equipType === 'kbk') {
    if (sm['Number of Hoists']) setVal('kbk_hoist_count', sm['Number of Hoists']);
    if (sm['Operation Mode']) setStaffSelectVal('staff_rfq_kbk_op', sm['Operation Mode']);
  }
  if (fields && fields.scopeMap) {
    Object.entries(fields.scopeMap).forEach(([k, v]) => {
      const kl = k.toLowerCase();
      if (kl.includes('gantry')) setStaffSelectVal('staff_rfq_sc_gantry', v);
      else if (kl.includes('rail')) setStaffSelectVal('staff_rfq_sc_rail', v);
      else if (kl.includes('dsl') || kl.includes('bus bar')) { setStaffSelectVal('staff_rfq_sc_dsl', v); setStaffSelectVal('staff_rfq_mono_sc_busbar', v); }
      else if (kl.includes('trans')) { setStaffSelectVal('staff_rfq_sc_trans', v); setStaffSelectVal('staff_rfq_jib_sc_trans', v); setStaffSelectVal('staff_rfq_mono_sc_trans', v); setStaffSelectVal('staff_rfq_kbk_sc_trans', v); }
      else if (kl.includes('install')) { setStaffSelectVal('staff_rfq_sc_inst', v); setStaffSelectVal('staff_rfq_jib_sc_inst', v); setStaffSelectVal('staff_rfq_mono_sc_inst', v); setStaffSelectVal('staff_rfq_kbk_sc_inst', v); }
      else if (kl.includes('forklift') || kl.includes('hydra')) { setStaffSelectVal('staff_rfq_sc_hydra', v); setStaffSelectVal('staff_rfq_jib_sc_hydra', v); setStaffSelectVal('staff_rfq_mono_sc_hydra', v); setStaffSelectVal('staff_rfq_kbk_sc_hydra', v); }
      else if (kl.includes('hoist')) { setStaffSelectVal('staff_rfq_jib_sc_hoist', v); setStaffSelectVal('staff_rfq_mono_sc_hoist', v); }
      else if (kl.includes('crane')) setStaffSelectVal('staff_rfq_jib_sc_crane', v);
      else if (kl.includes('column')) setStaffSelectVal('staff_rfq_mono_sc_cols', v);
      else if (kl.includes('beam')) setStaffSelectVal('staff_rfq_mono_sc_beam', v);
    });
  }
  const extraSpecs = fields.isMalgudiPdf ? (fields['Remarks'] || '') : [fields['Capacity / Specs'], fields['Remarks']].filter(Boolean).join(' | ');
  if (extraSpecs) setVal('remarks', extraSpecs);
  if (typeof saveStaffRfqDraft === 'function') saveStaffRfqDraft();
}

async function parseAndApplyStaffRfqText(text) {
  try {
    const res = await fetch(`${MALGUDI.API}/rfq/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.data) {
        applyExtractedRfqToSheet(data.data, text);
        return;
      }
    }
  } catch {}
  const emailM = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneM = text.match(/(?:\+91[\s-]?)?[6-9]\d{9}(?:\s*[\/&,]\s*(?:\+91[\s-]?)?[6-9]\d{9})*/);
  const compM = text.match(/([A-Z0-9][A-Za-z0-9\s&.,'-]+(?:Pvt\.?\s*Ltd\.?|Private\s*Limited|Limited|Ltd\.?|Mining|Engineering|Industries))/i);
  applyExtractedRfqToSheet({
    'Company Name': compM ? compM[1].trim() : '',
    Email: emailM ? emailM[0] : '',
    Phone: phoneM ? phoneM[0] : '',
    'Capacity / Specs': text.split('\n').filter(l => /capacity|span|lift|girder|ton|bay|qty|eot|jib|hoist/i.test(l)).join('; ')
  }, text);
}

async function parseStaffRawRfqText() {
  const text = (document.getElementById('staffRfqRawText') || {}).value || '';
  if (!text.trim()) { alert('Please paste email or inquiry text first.'); return; }
  setStaffExtractBanner('Extracting crane specs into Technical RFQ Sheet...');
  await parseAndApplyStaffRfqText(text);
  setStaffExtractBanner('✅ Extracted! Review details in Technical RFQ Sheet below.', false);
  switchStaffRfqTab('sheet');
}

async function ensureTesseractLoaded() {
  if (typeof Tesseract !== 'undefined') return;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    s.onload = resolve;
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

async function preprocessImageForOcr(imageSource) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const scale = img.width < 1400 ? 2 : 1;
        const canvas = document.createElement('canvas');
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(imageSource);
      }
    };
    img.onerror = () => resolve(imageSource);
    img.src = imageSource;
  });
}

async function runStaffRfqOcr(imageSource) {
  const badge = document.getElementById('staffRfqFileBadge');
  const setBadge = (txt) => {
    if (badge) { badge.style.display = 'inline-block'; badge.style.marginTop = '8px'; badge.textContent = txt; }
  };
  setStaffExtractBanner('⏳ Loading OCR engine...', true);
  setBadge('⏳ Loading OCR engine...');
  try {
    await ensureTesseractLoaded();
    setStaffExtractBanner('⏳ Reading screenshot with OCR (~3-5s)...', true);
    setBadge('⏳ Enhancing image & reading text with OCR (~3-5s)...');
    const processedImg = await preprocessImageForOcr(imageSource);
    const worker = await Tesseract.createWorker('eng');
    const ret = await worker.recognize(processedImg);
    await worker.terminate();
    const rawText = (ret && ret.data && ret.data.text) ? ret.data.text.trim() : '';
    if (!rawText) {
      setBadge('⚠️ OCR could not detect text from this image.');
      setStaffExtractBanner('⚠️ OCR could not detect readable text. Please check image clarity or enter details below.', false);
      return;
    }
    let rawBox = document.getElementById('staffRfqRawOcrBox');
    if (!rawBox && badge && badge.parentElement) {
      rawBox = document.createElement('details');
      rawBox.id = 'staffRfqRawOcrBox';
      rawBox.style.cssText = 'margin-top:8px;text-align:left;font-size:0.72rem;color:var(--txt2);';
      rawBox.innerHTML = '<summary style="cursor:pointer;font-weight:700;">🔍 View Raw OCR Text</summary><pre id="staffRfqRawOcrPre" style="white-space:pre-wrap;background:var(--s1);padding:8px;border-radius:6px;border:1px solid var(--bdr);margin-top:4px;max-height:140px;overflow:auto;"></pre>';
      badge.parentElement.appendChild(rawBox);
    }
    const rawPre = document.getElementById('staffRfqRawOcrPre');
    if (rawPre) rawPre.textContent = rawText;
    await parseAndApplyStaffRfqText(rawText);
    setBadge('✅ Screenshot text extracted & filled below! Verify & Save.');
    setStaffExtractBanner('✅ Screenshot extracted into Technical RFQ Sheet! Verify & Save.', false);
  } catch (err) {
    const msg = (err && err.message) ? err.message : 'OCR failed to load';
    setBadge('⚠️ OCR issue: ' + msg);
    setStaffExtractBanner('⚠️ OCR issue: ' + msg + '. You can type details directly in the RFQ Sheet.', false);
  }
}

function handleStaffRfqFileInput(file) {
  if (!file) return;
  const fname = file.name || 'uploaded_rfq';
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(fname);
  const isText = (file.type && file.type.startsWith('text/')) || /\.(txt|csv|eml)$/i.test(fname);
  const reader = new FileReader();
  reader.onload = async (e) => {
    const dataUrl = e.target.result;
    _staffUploadedRfqFile = { name: fname, dataUrl };
    const img = document.getElementById('staffRfqImgPreview');
    const badge = document.getElementById('staffRfqFileBadge');
    const wrap = document.getElementById('staffRfqPreviewWrap');
    const info = document.getElementById('staffRfqPreviewInfo');
    if (wrap) wrap.style.display = 'block';
    if (info) info.textContent = `${fname} (${Math.max(1, Math.round(file.size / 1024))} KB)`;

    if (isPdf || isText) {
      if (img) { img.style.display = 'none'; img.src = ''; }
      if (badge) { badge.style.display = 'inline-block'; badge.textContent = isPdf ? `📄 PDF Uploaded: ${fname} — Parsing RFQ details...` : `📝 Text File Uploaded: ${fname} — Parsing...`; }
      setStaffExtractBanner(`📄 Reading ${fname} and extracting RFQ details...`, true);
      try {
        const resp = await fetch(`${MALGUDI.API}/rfq/upload-parse`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: fname, dataUrl })
        });
        const data = await resp.json();
        if (!resp.ok || !data.success) {
          if (badge) badge.textContent = `⚠️ ${fname}: ${data.error || 'Could not parse'}`;
          setStaffExtractBanner('⚠️ ' + (data.error || 'Could not extract text from file.'), false);
          return;
        }
        applyExtractedRfqToSheet(data.parsed || {}, data.text || '');
        if (badge) badge.textContent = data.isMalgudiPdf ? `✅ Malgudi RFQ PDF Loaded: ${fname} (will also attach on Save)` : `✅ RFQ File Parsed: ${fname} (will also attach on Save)`;
        setStaffExtractBanner(`✅ Extracted RFQ details from ${fname}! Review below and click "Save RFQ Lead".`, false);
      } catch (err) {
        if (badge) badge.textContent = `⚠️ Error reading ${fname}`;
        setStaffExtractBanner('⚠️ Upload parse error: ' + err.message, false);
      }
    } else {
      if (badge) badge.style.display = 'none';
      if (img) { img.style.display = 'inline-block'; img.src = dataUrl; }
      await runStaffRfqOcr(dataUrl);
    }
  };
  reader.readAsDataURL(file);
}

async function loadStaffSampleRfqScreenshot() {
  ensureStaffAddRfqModalInDOM();
  switchStaffRfqTab('ocr');
  const sampleUrl = 'shared/sample_rfq.png';
  const img = document.getElementById('staffRfqImgPreview');
  const wrap = document.getElementById('staffRfqPreviewWrap');
  if (img && wrap) {
    img.src = sampleUrl;
    wrap.style.display = 'block';
    const info = document.getElementById('staffRfqPreviewInfo');
    if (info) info.textContent = 'Sample RFQ (Apex Heavy Engineering Demo Email)';
  }
  await runStaffRfqOcr(sampleUrl);
}

function renderStaffRfqProductQueue() {
  const box = document.getElementById('staffRfqQueuedProducts');
  if (!box) return;
  const q = Array.isArray(window._staffRfqQueuedProducts) ? window._staffRfqQueuedProducts : [];
  if (!q.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
  box.style.display = 'flex';
  box.innerHTML = q.map((item, idx) => `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--s1);border:1px solid var(--bdr);border-radius:7px;padding:6px 10px;font-size:0.78rem;"><span><b>#${idx + 1} ${item.productType}</b> — ${item.specsSummary || 'Standard'}</span><button type="button" class="btn-sm" style="padding:2px 8px;color:#dc2626;" onclick="removeStaffRfqQueuedProduct(${idx})">✕</button></div>`).join('');
}
function removeStaffRfqQueuedProduct(idx) {
  if (!Array.isArray(window._staffRfqQueuedProducts)) return;
  window._staffRfqQueuedProducts.splice(idx, 1);
  renderStaffRfqProductQueue();
}
function addStaffRfqProductToQueue() {
  const d = collectTailoredRfqData('staff_rfq');
  window._staffRfqQueuedProducts = window._staffRfqQueuedProducts || [];
  window._staffRfqQueuedProducts.push({
    productType: d.productType,
    specsSummary: d.specsSummary,
    rfqDetails: d.rfqDetails,
    fullRemarks: d.fullRemarks,
    hasTypedSpecs: d.hasTypedSpecs
  });
  renderStaffRfqProductQueue();
  ['staff_rfq_eot_swl','staff_rfq_eot_span','staff_rfq_eot_hol','staff_rfq_jib_swl','staff_rfq_jib_span','staff_rfq_jib_hol','staff_rfq_hst_swl','staff_rfq_hst_hol','staff_rfq_mono_swl','staff_rfq_mono_hol','staff_rfq_kbk_swl','staff_rfq_kbk_span','staff_rfq_kbk_height'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
}
window.addStaffRfqProductToQueue = addStaffRfqProductToQueue;
window.removeStaffRfqQueuedProduct = removeStaffRfqQueuedProduct;

async function saveStaffAddRfqLead(openWhatsAppAfter = false) {
  const d = collectTailoredRfqData('staff_rfq');
  if (!d.company) {
    alert('Please enter Company Name before saving.');
    return;
  }
  const existingLead = _staffRfqOpts.lead || null;
  const isEdit = Boolean(existingLead);
  const fp = getRfqFingerprint(d);
  if (_rfqInFlight) return;
  if (!isEdit && _lastSubmittedRfqKey === fp) {
    showRfqStatusPopup({
      isDuplicate: true,
      title: 'RFQ Already Submitted',
      subtitle: 'This RFQ with identical details has already been saved/submitted. Change the details or click Clear to add a different RFQ.',
      company: d.company.toUpperCase(),
      product: d.productType,
      specs: d.specsSummary,
      owner: d.owner
    });
    return;
  }
  _rfqInFlight = true;
  const btn = document.getElementById('staffRfqSaveBtn');
  const waBtn = document.getElementById('staffRfqWaBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }
  if (waBtn) waBtn.disabled = true;

  const fy = _staffRfqOpts.fy || (existingLead && existingLead.FY) || (typeof getCurrentFY === 'function' ? getCurrentFY() : '2026-2027');
  // In Edit mode on legacy non-structured leads (e.g. IndiaMART), keep original Capacity / Specs if no technical inputs were filled
  const specsToSave = (!d.hasTypedSpecs && isEdit && existingLead['Capacity / Specs'] && !existingLead.rfqDetails)
    ? existingLead['Capacity / Specs']
    : d.specsSummary;
  const prodToSave = (!d.hasTypedSpecs && isEdit && existingLead['Product Type'] && !existingLead.rfqDetails)
    ? existingLead['Product Type']
    : d.productType;

  const payload = {
    'Company Name': d.company.toUpperCase(),
    'Contact Person': d.contact,
    Phone: d.phone,
    Email: d.email,
    'Product Type': prodToSave,
    'Capacity / Specs': specsToSave,
    Location: d.location,
    State: d.state,
    Date: d.date,
    'Lead Owner': d.owner,
    'Lead Source': d.source,
    'Inquiry Status': d.status,
    Remarks: d.fullRemarks,
    rfqDetails: d.rfqDetails
  };

  try {
    let savedLead = null;
    let res, result;
    if (isEdit && _staffRfqOpts.rfqMode) {
      const encodedId = encodeURIComponent(existingLead.id);
      res = await fetch(`${MALGUDI.API}/rfqs/${encodedId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      result = await res.json();
      savedLead = result.item || existingLead;
    } else if (isEdit) {
      const encodedId = encodeURIComponent(existingLead.id || existingLead.Sr);
      res = await fetch(`${MALGUDI.API}/leads/${encodedId}?year=${encodeURIComponent(fy)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      result = await res.json();
      savedLead = result.lead || existingLead;
      const extraQueued = Array.isArray(window._staffRfqQueuedProducts) ? [...window._staffRfqQueuedProducts] : [];
      for (const ent of extraQueued) {
        try {
          await fetch(`${MALGUDI.API}/leads`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, 'Product Type': ent.productType, 'Capacity / Specs': ent.specsSummary, Remarks: ent.fullRemarks || payload.Remarks, rfqDetails: ent.rfqDetails || payload.rfqDetails, 'Quotation Date': '', FY: fy })
          });
        } catch {}
      }
    } else {
      const queued = Array.isArray(window._staffRfqQueuedProducts) ? [...window._staffRfqQueuedProducts] : [];
      const entries = queued.length ? [...queued, ...(d.hasTypedSpecs ? [{ productType: prodToSave, specsSummary: specsToSave, rfqDetails: d.rfqDetails, fullRemarks: d.fullRemarks }] : [])] : [{ productType: prodToSave, specsSummary: specsToSave, rfqDetails: d.rfqDetails, fullRemarks: d.fullRemarks }];
      const savedList = [];
      for (const ent of entries) {
        res = await fetch(`${MALGUDI.API}/leads`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, 'Product Type': ent.productType, 'Capacity / Specs': ent.specsSummary, Remarks: ent.fullRemarks || payload.Remarks, rfqDetails: ent.rfqDetails || payload.rfqDetails, 'Quotation Date': '', FY: fy })
        });
        result = await res.json();
        if (res.ok && result.success && result.lead) savedList.push(result.lead);
      }
      savedLead = savedList[0] || (result && result.lead) || null;
      if (savedList.length > 0 && savedLead) {
        res = { ok: true };
        result = { success: true, lead: savedLead };
      }
      if (savedList.length > 1 && savedLead) {
        savedLead._multiSavedSrs = savedList.map(x => x.Sr || x['Sr no']).filter(Boolean);
      }
    }
    if (res.status === 409 || result.duplicate) {
      _lastSubmittedRfqKey = fp;
      showRfqStatusPopup({
        isDuplicate: true,
        title: 'Duplicate RFQ Blocked',
        subtitle: result.error || 'This RFQ with identical details has already been submitted.',
        company: d.company.toUpperCase(),
        product: prodToSave,
        specs: specsToSave,
        owner: d.owner
      });
      return;
    }
    if (!res.ok || !result.success) {
      alert('Error saving lead: ' + (result.error || 'Server error'));
      return;
    }
    if (!isEdit) _lastSubmittedRfqKey = fp;

    // Upload image / drawing / uploaded RFQ attachment if selected
    const fileInp = document.getElementById('staffRfqAttachFile');
    const file = fileInp && fileInp.files && fileInp.files[0];
    if ((file || _staffUploadedRfqFile) && savedLead) {
      const attId = encodeURIComponent(savedLead.id || savedLead.Sr);
      const attName = file ? file.name : _staffUploadedRfqFile.name;
      const dataUrl = file ? await new Promise(resolve => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.readAsDataURL(file);
      }) : _staffUploadedRfqFile.dataUrl;
      await fetch(`${MALGUDI.API}/leads/${attId}/attachment?year=${encodeURIComponent(fy)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: attName, dataUrl })
      });
    }

    closeStaffAddRfqModal();
    resetStaffAddRfqForm();
    if (!isEdit) {
      const rfqId = savedLead && Array.isArray(savedLead._multiSavedSrs) && savedLead._multiSavedSrs.length > 1 ? savedLead._multiSavedSrs.map(n => 'Sr #' + n).join(', ') : (savedLead ? (savedLead.Sr ? `Sr #${savedLead.Sr}` : (savedLead['Sr no'] ? `Sr #${savedLead['Sr no']}` : 'New Lead')) : 'New Lead');
      if (result.copyRowText) navigator.clipboard.writeText(result.copyRowText).catch(() => {});
      showRfqStatusPopup({
        title: `RFQ Submitted & Saved [${rfqId}]!`,
        subtitle: 'Saved into Lead Register & RFQ Sheet.',
        company: d.company.toUpperCase(),
        product: prodToSave,
        specs: specsToSave,
        owner: d.owner
      });
    } else {
      showRfqStatusPopup({
        title: 'RFQ Changes Saved!',
        subtitle: 'Updated in Lead Register & RFQ Sheet.',
        company: d.company.toUpperCase(),
        product: prodToSave,
        specs: specsToSave,
        owner: d.owner
      });
    }
    if (typeof _staffRfqOpts.onSaved === 'function') await _staffRfqOpts.onSaved(savedLead);

    if (openWhatsAppAfter) {
      if (!isEdit && typeof _staffRfqOpts.onWhatsAppReminder === 'function') {
        setTimeout(() => _staffRfqOpts.onWhatsAppReminder(), 250);
      } else {
        const cleanPhone = String(d.phone || '').replace(/\D/g, '').slice(-10);
        const waNum = cleanPhone.length === 10 ? ('91' + cleanPhone) : '';
        window.open(`https://wa.me/${waNum}?text=${encodeURIComponent(d.waMessage)}`, '_blank');
      }
    }
  } catch (err) {
    alert('Failed to connect to server: ' + err.message);
  } finally {
    _rfqInFlight = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = isEdit ? '💾 Save RFQ Changes' : '💾 Save RFQ Lead';
    }
    if (waBtn) waBtn.disabled = false;
  }
}

async function shareStaffRfqToInbox() {
  const d = collectTailoredRfqData('staff_rfq');
  if (!d.company) { alert('Please enter Company Name before submitting RFQ.'); return; }
  const fp = getRfqFingerprint(d);
  if (_rfqInFlight) return;
  if (_lastSubmittedRfqKey === fp) {
    showRfqStatusPopup({
      isDuplicate: true,
      title: 'RFQ Already Submitted',
      subtitle: 'This RFQ with identical details has already been submitted. You cannot submit the same RFQ multiple times.',
      company: d.company.toUpperCase(),
      product: d.productType,
      specs: d.specsSummary,
      owner: d.owner
    });
    return;
  }

  _rfqInFlight = true;
  const shareBtn = document.getElementById('staffRfqShareInboxBtn');
  if (shareBtn) { shareBtn.disabled = true; shareBtn.textContent = 'Submitting...'; }

  try {
    const res = await fetch(`${MALGUDI.API}/rfqs/pending`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        'Company Name': d.company.toUpperCase(),
        'Contact Person': d.contact,
        Phone: d.phone,
        Email: d.email,
        'Product Type': d.productType,
        'Capacity / Specs': d.specsSummary,
        Location: d.location,
        State: d.state,
        Date: d.date,
        'Lead Owner': d.owner,
        sharedBy: d.owner,
        submittedByUser: sessionStorage.getItem('mg_user') || '',
        'Lead Source': d.source,
        'Inquiry Status': d.status || 'QUOTATION REQ.',
        Remarks: d.fullRemarks,
        rfqDetails: d.rfqDetails
      })
    });
    const data = await res.json();
    if (res.status === 409 || data.duplicate) {
      _lastSubmittedRfqKey = fp;
      showRfqStatusPopup({
        isDuplicate: true,
        title: 'Duplicate RFQ Blocked',
        subtitle: data.error || 'An RFQ with these exact details has already been submitted.',
        company: d.company.toUpperCase(),
        product: d.productType,
        specs: d.specsSummary,
        owner: d.owner
      });
      return;
    }
    if (res.ok && data.success) {
      _lastSubmittedRfqKey = fp;
      closeStaffAddRfqModal();
      resetStaffAddRfqForm();
      showRfqStatusPopup({
        title: 'RFQ Submitted Successfully!',
        subtitle: `Submitted by ${d.owner}. Sales Team & Admin can view it in the RFQ Sheet module and move it to Lead Tracker.`,
        company: d.company.toUpperCase(),
        product: d.productType,
        specs: d.specsSummary,
        owner: d.owner
      });
      if (typeof _staffRfqOpts.onShareInbox === 'function') _staffRfqOpts.onShareInbox();
    } else {
      alert('Error submitting RFQ: ' + (data.error || 'Server error'));
    }
  } catch (err) {
    alert('Failed to connect to server: ' + err.message);
  } finally {
    _rfqInFlight = false;
    if (shareBtn) { shareBtn.disabled = false; shareBtn.textContent = '🔔 Submit RFQ to Sales Inbox'; }
  }
}

async function requestAndOutputRfqPdf(pdfPayload, openPrint = false) {
  const res = await fetch(`${MALGUDI.API}/rfq/pdf${openPrint ? '?inline=1' : ''}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(pdfPayload)
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => 'Server error');
    alert('❌ Could not generate RFQ PDF: ' + msg);
    return;
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const compSafe = String(pdfPayload.company || 'RFQ').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'RFQ';
  const dateSafe = new Date().toISOString().slice(0, 10);
  if (openPrint) {
    window.open(url, '_blank');
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = `Malgudi_RFQ_${compSafe}_${dateSafe}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function downloadTailoredRfqPdf(prefix, openPrint = false) {
  const d = collectTailoredRfqData(prefix);
  const existing = (prefix === 'staff_rfq' && _staffRfqOpts && _staffRfqOpts.lead) ? _staffRfqOpts.lead : null;
  const specRows = (!d.hasTypedSpecs && existing && existing['Capacity / Specs'] && !existing.rfqDetails)
    ? [{ label: 'Equipment / Product Type', value: existing['Product Type'] || d.productType }, { label: 'Capacity & Technical Specifications', value: existing['Capacity / Specs'] }]
    : d.specRows;
  return requestAndOutputRfqPdf({
    company: d.company,
    contact: d.contact,
    phone: d.phone,
    email: d.email,
    location: d.location,
    state: d.state,
    date: d.date,
    sr: existing ? (existing.Sr || existing['Sr no'] || '') : '',
    status: d.status,
    owner: d.owner,
    source: d.source,
    equipType: d.type,
    productType: (existing && !d.hasTypedSpecs && !existing.rfqDetails && existing['Product Type']) ? existing['Product Type'] : d.productType,
    productImage: d.productImage,
    specRows,
    scopeRows: d.scopeRows,
    scopeTitle: d.scopeTitle,
    remarks: d.userRemarks || (existing && !existing.rfqDetails ? existing.Remarks : '')
  }, openPrint);
}

async function printSavedLeadRfqPdf(lead, openPrint = true) {
  if (!lead) return;
  // Temporarily hydrate the shared collector offscreen if not open, OR populate & read safely without opening overlay
  ensureStaffAddRfqModalInDOM();
  const prevLead = _staffRfqOpts.lead;
  _staffRfqOpts = { ..._staffRfqOpts, lead };
  populateStaffRfqModalFromLead(lead);
  const hidden = document.getElementById('staff_rfq_equipType');
  const eq = (hidden && hidden.value) ? hidden.value : 'eot';
  renderRfqGallerySlide('staff_rfq', eq, 0);
  await downloadTailoredRfqPdf('staff_rfq', openPrint);
  if (prevLead && document.getElementById('staffAddRfqOverlay').classList.contains('open')) {
    populateStaffRfqModalFromLead(prevLead);
  }
}

window.RFQ_PRODUCT_GALLERY = RFQ_PRODUCT_GALLERY;
window.renderRfqGallerySlide = renderRfqGallerySlide;
window.stepRfqGallery = stepRfqGallery;
window.syncKbkHoistFromCt = syncKbkHoistFromCt;
window.downloadTailoredRfqPdf = downloadTailoredRfqPdf;
window.printSavedLeadRfqPdf = printSavedLeadRfqPdf;
window.syncEotStructureScope = syncEotStructureScope;
window.buildTailoredRfqHtml = buildTailoredRfqHtml;
window.switchRfqEquipType = switchRfqEquipType;
window.collectTailoredRfqData = collectTailoredRfqData;
window.submitEquipmentRfq = submitEquipmentRfq;
window.openStaffAddRfqModal = openStaffAddRfqModal;
window.openStaffEditRfqModal = openStaffEditRfqModal;
window.populateStaffRfqModalFromLead = populateStaffRfqModalFromLead;
window.closeStaffAddRfqModal = closeStaffAddRfqModal;
window.switchStaffRfqTab = switchStaffRfqTab;
window.resetStaffAddRfqForm = resetStaffAddRfqForm;
window.lookupStaffRfqCompany = lookupStaffRfqCompany;
window.selectStaffPastCompany = selectStaffPastCompany;
window.MALGUDI_STATE_SUGGESTIONS = MALGUDI_STATE_SUGGESTIONS;
window.filterMalgudiStates = filterMalgudiStates;
window.onStateInputSuggest = onStateInputSuggest;
window.onStateInputKeydown = onStateInputKeydown;
window.pickStateSuggestion = pickStateSuggestion;
window.hideStateSuggestBox = hideStateSuggestBox;
window.parseStaffRawRfqText = parseStaffRawRfqText;
window.handleStaffRfqFileInput = handleStaffRfqFileInput;
window.loadStaffSampleRfqScreenshot = loadStaffSampleRfqScreenshot;
window.saveStaffAddRfqLead = saveStaffAddRfqLead;
window.shareStaffRfqToInbox = shareStaffRfqToInbox;


function openContactDirectoryModal() {
  ensureAuthModalsInDOM();
  const overlay = document.getElementById('contactDirectoryModalOverlay');
  if (overlay) overlay.classList.add('open');
}
function closeContactDirectoryModal() {
  const overlay = document.getElementById('contactDirectoryModalOverlay');
  if (overlay) overlay.classList.remove('open');
}
window.openContactDirectoryModal = openContactDirectoryModal;
window.closeContactDirectoryModal = closeContactDirectoryModal;


// ════════════════════════════════════════════════════════════════
// EXECUTIVE LEAD REPORT GENERATOR (PDF & WORD)
// ════════════════════════════════════════════════════════════════
let _reportOpts = {};

function openLeadReportModal(opts = {}) {
  _reportOpts = opts || {};
  let ov = document.getElementById('mgReportModalOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'mgReportModalOverlay';
    ov.className = 'auth-modal-overlay';
    ov.innerHTML = `
      <div class="auth-modal-card" style="max-width:480px;">
        <div class="auth-modal-hdr">
          <div class="auth-modal-title"><span>📊</span><span>Generate Executive Lead Report</span></div>
          <button type="button" class="auth-modal-close" onclick="document.getElementById('mgReportModalOverlay').classList.remove('open')">&times;</button>
        </div>
        <div class="auth-modal-body" style="padding:18px 22px;">
          <div id="mgReportScopeInfo" style="background:var(--s2);border:1px solid var(--bdr);border-radius:10px;padding:12px 14px;font-size:0.82rem;color:var(--txt2);margin-bottom:16px;line-height:1.5;"></div>
          <div style="font-size:0.78rem;color:var(--txt3);margin-bottom:12px;">Includes Official Letterhead, KPI Summary, Key Insights, Visual Charts (Status, Products, Sources, States, Monthly Trend), and Full Lead Register Table.</div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" id="mgRepPdfBtn" class="btn-rfq-action" style="flex:1;padding:10px 14px;" onclick="downloadExecutiveLeadReport('pdf')">📄 Download PDF Report</button>
            <button type="button" id="mgRepWordBtn" class="btn-sm" style="flex:1;padding:10px 14px;border-color:rgba(59,130,246,0.5);color:var(--link-ink, #2563eb);font-weight:700;" onclick="downloadExecutiveLeadReport('word')">📝 Download Word (.doc)</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(ov);
  }
  const leads = typeof _reportOpts.getLeads === 'function' ? _reportOpts.getLeads() : (_reportOpts.leads || []);
  const fy = _reportOpts.fy || '2026-2027';
  const summary = _reportOpts.filterSummary || 'All Leads';
  const df = _reportOpts.dateFrom || '';
  const dt = _reportOpts.dateTo || '';
  document.getElementById('mgReportScopeInfo').innerHTML = `
    <div><b>Financial Year:</b> ${fy}</div>
    ${(df || dt) ? `<div><b>Date Range:</b> ${df || 'Start'} to ${dt || 'Latest'}</div>` : ''}
    <div><b>Records Included:</b> ${leads.length} lead(s)</div>
    <div><b>Filter Scope:</b> ${summary}</div>
  `;
  ov.classList.add('open');
}
window.openLeadReportModal = openLeadReportModal;

async function downloadExecutiveLeadReport(format = 'pdf') {
  const leads = typeof _reportOpts.getLeads === 'function' ? _reportOpts.getLeads() : (_reportOpts.leads || []);
  const fy = _reportOpts.fy || '2026-2027';
  const filterSummary = _reportOpts.filterSummary || 'All Leads';
  const title = _reportOpts.title || 'Lead Management & Pipeline Report';
  const dateFrom = _reportOpts.dateFrom || '';
  const dateTo = _reportOpts.dateTo || '';

  const pdfBtn = document.getElementById('mgRepPdfBtn');
  const wordBtn = document.getElementById('mgRepWordBtn');
  if (pdfBtn) pdfBtn.disabled = true;
  if (wordBtn) wordBtn.disabled = true;

  try {
    const res = await fetch(`${MALGUDI.API}/reports/leads?format=${encodeURIComponent(format)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ leads, fy, filterSummary, title, format, dateFrom, dateTo })
    });
    if (!res.ok) throw new Error('Report generation failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Malgudi_Lead_Report_${fy}_${new Date().toISOString().slice(0, 10)}.${format === 'word' ? 'doc' : 'pdf'}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    document.getElementById('mgReportModalOverlay').classList.remove('open');
    if (typeof showToast === 'function') {
      showToast({
        type: 'success',
        title: `${format === 'word' ? 'Word' : 'PDF'} Report Downloaded!`,
        message: `${leads.length} lead(s) with KPIs, charts & insights.`
      });
    }
  } catch (err) {
    if (typeof showToast === 'function') showToast({ type: 'error', title: 'Report Error', message: err.message });
    else alert('Report error: ' + err.message);
  } finally {
    if (pdfBtn) pdfBtn.disabled = false;
    if (wordBtn) wordBtn.disabled = false;
  }
}
window.downloadExecutiveLeadReport = downloadExecutiveLeadReport;


// ════════════════════════════════════════════════════════════════
// SHARED QUOTATION COST DEDUPLICATION (NO DOUBLE-COUNTING)
// ════════════════════════════════════════════════════════════════
function getLeadQuoteDedupeKey(l, idx = 0) {
  if (!l || typeof l !== 'object') return `row_${idx}`;
  const rawFile = String(l['Quotation File'] || l['Quotation File Name'] || '').trim()
    .replace(/^Quote_Sr\d+_\d+_/i, '')
    .toLowerCase();
  if (rawFile) return `file:${rawFile}`;
  const rawNo = String(l['Quotation No'] || '').trim().toLowerCase();
  if (rawNo) return `qno:${rawNo}`;
  return `id:${l.id || (String(l.FY || '') + '_' + String(l.Sr || idx))}`;
}
window.getLeadQuoteDedupeKey = getLeadQuoteDedupeKey;

function sumUniqueLeadMetric(leads, getValFn) {
  const byKey = new Map();
  (leads || []).forEach((l, idx) => {
    const key = getLeadQuoteDedupeKey(l, idx);
    const val = Number(typeof getValFn === 'function' ? getValFn(l) : 0) || 0;
    const prev = byKey.get(key) || 0;
    if (val > prev) byKey.set(key, val);
  });
  let total = 0;
  for (const v of byKey.values()) total += v;
  return total;
}
window.isDirectQuoteReference = row => /^direct(?:-|$)/i.test(String(row['Quotation No'] || '').trim());
window.sumUniqueQuoteValue = sumUniqueLeadMetric;
window.sumUniqueOrderValue = sumUniqueLeadMetric;


// ════════════════════════════════════════════════════════════════
// SYNC SHARED QUOTATION FOLDER (Y:\PC2\2026-27 Malgudi Pvt Ltd)
// ════════════════════════════════════════════════════════════════
async function syncSharedQuotationFolder(onDone) {
  try {
    const res = await fetch(`${MALGUDI.API}/leads/sync-quotation-folder`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok || !data.success) {
      if (typeof showToast === 'function') showToast({ type: 'error', title: 'Sync Failed', message: data.error || 'Server error' });
      return;
    }
    if (!data.accessible) {
      if (typeof showToast === 'function') showToast({ type: 'warning', title: 'Shared Folder Not Accessible', message: 'Y:\\PC2\\2026-27 Malgudi Pvt Ltd is not mounted on this PC.' });
      return;
    }
    if (typeof showToast === 'function') {
      showToast({
        type: 'success',
        title: 'Quotation Folder Synced!',
        message: `Scanned ${data.scanned || 0} files • Linked ${data.linkedPdf || 0} PDF(s), ${data.linkedWord || 0} Word file(s)`
      });
    }
    if (typeof onDone === 'function') await onDone(data);
  } catch (err) {
    if (typeof showToast === 'function') showToast({ type: 'error', title: 'Sync Error', message: err.message });
  }
}
window.syncSharedQuotationFolder = syncSharedQuotationFolder;

function toggleSidebarGroup(key) {
  const body = document.getElementById(`grpBody_${key}`);
  const arrow = document.getElementById(`grpArrow_${key}`);
  if (!body) return;
  const willOpen = body.style.display === 'none';
  body.style.display = willOpen ? 'block' : 'none';
  if (arrow) arrow.textContent = willOpen ? '▾' : '▸';
  localStorage.setItem(`mg_grp_${key}`, willOpen ? '1' : '0');
}
window.toggleSidebarGroup = toggleSidebarGroup;

function handleSidebarSalesTab(e, tab) {
  if (typeof window.switchSalesTab === 'function') {
    if (e) e.preventDefault();
    window.switchSalesTab(tab);
    const nextUrl = tab === 'overview' ? 'sales.html' : `sales.html?tab=${tab}`;
    try { history.replaceState(null, '', nextUrl); } catch {}
    return false;
  }
  return true;
}
window.handleSidebarSalesTab = handleSidebarSalesTab;

// ── GLOBAL CALENDAR POPUP FOR ALL <input type="date"> ────
(function initGlobalDatePickers() {
  if (window.__mgDatePickerInit) return;
  window.__mgDatePickerInit = true;
  document.addEventListener('click', (e) => {
    const el = e.target;
    if (el && el.tagName === 'INPUT' && el.type === 'date' && typeof el.showPicker === 'function') {
      try { el.showPicker(); } catch {}
    }
  });
  document.addEventListener('keydown', (e) => {
    const el = e.target;
    if (el && el.tagName === 'INPUT' && el.type === 'date') {
      if (['Tab', 'Escape', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      if (typeof el.showPicker === 'function') {
        try { el.showPicker(); } catch {}
      }
    }
  });
})();

// ── GLOBAL COLUMN HEADER SORT & FILTER (FOR ALL TABLES) ────
(function initGlobalTableHeaderTools() {
  if (window.__mgTableToolsInit) return;
  window.__mgTableToolsInit = true;

  const style = document.createElement('style');
  style.textContent = `
    .mg-th-tools { display:inline-flex; align-items:center; gap:4px; margin-left:4px; vertical-align:middle; }
    .mg-th-sort-btn, .mg-th-flt-btn {
      background:transparent; border:1px solid var(--bdr, rgba(148,163,184,0.3)); color:var(--txt3, #94a3b8);
      border-radius:4px; padding:0 4px; font-size:.65rem; line-height:1.35; cursor:pointer;
    }
    .mg-th-sort-btn:hover, .mg-th-flt-btn:hover { border-color:var(--blue, #3b82f6); color:var(--blue, #3b82f6); }
    .mg-th-sort-btn.active, .mg-th-flt-btn.active { background:var(--blue, #3b82f6); border-color:var(--blue, #3b82f6); color:#fff; font-weight:700; }
    #mgGlobalColPop {
      display:none; position:fixed; z-index:10060; width:245px; background:var(--s1, #fff);
      border:1px solid var(--bdr, #cbd5e1); border-radius:10px; box-shadow:0 12px 32px rgba(0,0,0,0.28);
      padding:10px; color:var(--txt, #0f172a);
    }
    #mgGlobalColPop.open { display:block; }
  `;
  document.head.appendChild(style);

  let activeTable = null;
  let activeColIdx = -1;

  function ensurePop() {
    let pop = document.getElementById('mgGlobalColPop');
    if (!pop) {
      pop = document.createElement('div');
      pop.id = 'mgGlobalColPop';
      pop.onclick = e => e.stopPropagation();
      pop.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong id="mgGcfTitle" style="font-size:.76rem;">Filter</strong>
          <button type="button" class="btn-sm" style="padding:1px 6px;font-size:.68rem;" id="mgGcfClear">Clear</button>
        </div>
        <input type="search" id="mgGcfSearch" placeholder="Search values..." style="width:100%;padding:5px 8px;border-radius:6px;border:1px solid var(--bdr,#cbd5e1);background:var(--s2,#f8fafc);color:var(--txt,#0f172a);font-size:.74rem;margin-bottom:6px;">
        <div style="display:flex;gap:8px;font-size:.7rem;margin-bottom:6px;">
          <a href="#" id="mgGcfAll" style="color:var(--blue,#3b82f6);">Select All</a>
          <a href="#" id="mgGcfNone" style="color:var(--txt3,#64748b);">Unselect All</a>
        </div>
        <div id="mgGcfList" style="max-height:200px;overflow-y:auto;border:1px solid var(--bdr,#cbd5e1);border-radius:6px;padding:4px 6px;margin-bottom:8px;font-size:.73rem;"></div>
        <div style="display:flex;justify-content:flex-end;gap:6px;">
          <button type="button" class="btn-sm" id="mgGcfCancel">Cancel</button>
          <button type="button" class="btn-sm" style="background:var(--blue,#3b82f6);color:#fff;border:none;font-weight:700;" id="mgGcfApply">Apply</button>
        </div>
      `;
      document.body.appendChild(pop);
      document.addEventListener('click', () => pop.classList.remove('open'));
      pop.querySelector('#mgGcfCancel').onclick = () => pop.classList.remove('open');
      pop.querySelector('#mgGcfSearch').oninput = () => {
        const q = pop.querySelector('#mgGcfSearch').value.trim().toLowerCase();
        pop.querySelectorAll('.mg-gcf-item').forEach(el => {
          el.style.display = !q || el.dataset.val.includes(q) ? 'flex' : 'none';
        });
      };
      pop.querySelector('#mgGcfAll').onclick = e => {
        e.preventDefault();
        pop.querySelectorAll('.mg-gcf-item').forEach(el => { if (el.style.display !== 'none') el.querySelector('input').checked = true; });
      };
      pop.querySelector('#mgGcfNone').onclick = e => {
        e.preventDefault();
        pop.querySelectorAll('.mg-gcf-item').forEach(el => { if (el.style.display !== 'none') el.querySelector('input').checked = false; });
      };
      pop.querySelector('#mgGcfApply').onclick = () => {
        if (!activeTable) return;
        const cbs = [...pop.querySelectorAll('#mgGcfList input[type="checkbox"]')];
        const checked = cbs.filter(c => c.checked).map(c => c.value);
        activeTable._mgColFilters = activeTable._mgColFilters || {};
        if (checked.length === cbs.length) delete activeTable._mgColFilters[activeColIdx];
        else activeTable._mgColFilters[activeColIdx] = new Set(checked);
        applyTableFilters(activeTable);
        pop.classList.remove('open');
      };
      pop.querySelector('#mgGcfClear').onclick = () => {
        if (!activeTable) return;
        activeTable._mgColFilters = activeTable._mgColFilters || {};
        delete activeTable._mgColFilters[activeColIdx];
        applyTableFilters(activeTable);
        pop.classList.remove('open');
      };
    }
    return pop;
  }

  function cellText(tr, idx) {
    const td = tr.children[idx];
    if (td?.dataset.filterValue) return td.dataset.filterValue;
    return td ? td.textContent.replace(/\s+/g, ' ').trim() : '';
  }

  function applyTableFilters(tbl) {
    const flts = tbl._mgColFilters || {};
    const tbody = tbl.tBodies[0];
    if (!tbody) return;
    [...tbody.rows].forEach(tr => {
      if (tr.children.length <= 1) return;
      let show = true;
      for (const [ci, set] of Object.entries(flts)) {
        if (set && !set.has(cellText(tr, Number(ci)) || '—')) { show = false; break; }
      }
      tr.style.display = show ? '' : 'none';
    });
    tbl.querySelectorAll('.mg-th-flt-btn').forEach(b => {
      const ci = Number(b.dataset.ci);
      b.classList.toggle('active', Boolean(flts[ci]));
    });
  }

  function sortTableByCol(tbl, idx, btn, existingDirection) {
    const tbody = tbl.tBodies[0];
    if (!tbody) return;
    const rows = [...tbody.rows].filter(r => r.children.length > 1);
    const dir = existingDirection || ((tbl._mgSortCol === idx && tbl._mgSortDir === 'asc') ? 'desc' : 'asc');
    tbl._mgSortCol = idx;
    tbl._mgSortDir = dir;
    const mul = dir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      const rankA = a.children[idx]?.dataset.sortRank;
      const rankB = b.children[idx]?.dataset.sortRank;
      if (rankA && rankB) return (Number(rankA) - Number(rankB)) * mul;
      const va = cellText(a, idx);
      const vb = cellText(b, idx);
      const na = Number(va.replace(/[₹,\s]/g, ''));
      const nb = Number(vb.replace(/[₹,\s]/g, ''));
      if (!isNaN(na) && !isNaN(nb) && va !== '' && vb !== '') return (na - nb) * mul;
      return va.localeCompare(vb) * mul;
    });
    rows.forEach(r => tbody.appendChild(r));
    tbl.querySelectorAll('.mg-th-sort-btn').forEach(b => {
      b.classList.toggle('active', b === btn);
      b.textContent = b === btn ? (dir === 'asc' ? '↑' : '↓') : '↕';
    });
  }

  window.refreshRegisterTable = tbl => {
    if (!tbl) return;
    if (tbl._mgColFilters) applyTableFilters(tbl);
    const idx = tbl._mgSortCol;
    if (idx == null) return;
    const button = tbl.tHead?.rows[0]?.cells[idx]?.querySelector('.mg-th-sort-btn');
    if (button) sortTableByCol(tbl, idx, button, tbl._mgSortDir);
  };

  function enhanceTable(tbl) {
    if (tbl.dataset.mgEnhanced) return;
    if (tbl.querySelector('.sd-th-sort, [data-sort], th[onclick*="sortTable"]')) return;
    const thead = tbl.tHead;
    if (!thead || !thead.rows.length) return;
    tbl.dataset.mgEnhanced = '1';
    const hdrRow = thead.rows[0];
    [...hdrRow.cells].forEach((th, idx) => {
      if (th.querySelector('input[type="checkbox"]')) return;
      const label = th.textContent.trim().toLowerCase();
      if (!label || label === 'actions' || label === 'delete') return;
      const tools = document.createElement('span');
      tools.className = 'mg-th-tools';
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'mg-th-sort-btn';
      sb.textContent = '↕';
      sb.title = 'Sort column';
      sb.onclick = e => { e.stopPropagation(); sortTableByCol(tbl, idx, sb); };
      const fb = document.createElement('button');
      fb.type = 'button';
      fb.className = 'mg-th-flt-btn';
      fb.dataset.ci = idx;
      fb.textContent = '▾';
      fb.title = 'Filter column';
      fb.onclick = e => {
        e.stopPropagation();
        activeTable = tbl;
        activeColIdx = idx;
        const pop = ensurePop();
        pop.querySelector('#mgGcfTitle').textContent = 'Filter: ' + th.textContent.replace(/[↕▾↑↓]/g, '').trim();
        pop.querySelector('#mgGcfSearch').value = '';
        const tbody = tbl.tBodies[0];
        const counts = new Map();
        if (tbody) {
          [...tbody.rows].forEach(tr => {
            if (tr.children.length <= 1) return;
            const v = cellText(tr, idx) || '—';
            counts.set(v, (counts.get(v) || 0) + 1);
          });
        }
        const activeSet = (tbl._mgColFilters && tbl._mgColFilters[idx]) || null;
        const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
        pop.querySelector('#mgGcfList').innerHTML = [...counts.keys()].sort().map(v => {
          const chk = !activeSet || activeSet.has(v) ? 'checked' : '';
          return `<label class="mg-gcf-item" data-val="${esc(v.toLowerCase())}" style="display:flex;align-items:center;gap:6px;padding:3px 2px;cursor:pointer;"><input type="checkbox" value="${esc(v)}" ${chk}><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(v)}">${esc(v)}</span><span style="color:var(--txt3);font-size:.68rem;">(${counts.get(v)})</span></label>`;
        }).join('');
        const rect = fb.getBoundingClientRect();
        pop.style.top = Math.min(window.innerHeight - 330, rect.bottom + 4) + 'px';
        pop.style.left = Math.min(window.innerWidth - 260, Math.max(8, rect.left - 180)) + 'px';
        pop.classList.add('open');
      };
      tools.appendChild(sb);
      tools.appendChild(fb);
      th.appendChild(tools);
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('table').forEach(enhanceTable);
  });
})();

// ── ERP PORTAL LAUNCH & MULTI-COMPANY REGISTRATION ──────────
window.openErpPortal = function (event, extraQuery = '') {
  event?.preventDefault();
  const url = new URL('/api/erp/open', window.location.origin);
  url.search = new URLSearchParams(extraQuery).toString();
  window.open(url.href, '_blank', 'noopener');
};

function isHubCompanyRegistered(status) {
  const code = String(status.defaultCompanyCode || '').trim().toUpperCase();
  if (!code) return false;
  return [status.erpCompanies, status.registeredCompanies].some((companies) =>
    Array.isArray(companies) && companies.some((company) => String(company.code || '').trim().toUpperCase() === code)
  );
}

async function refreshErpRegistrationLink() {
  try {
    const response = await fetch('/api/erp/status');
    if (!response.ok) return;
    const status = await response.json();
    const link = document.getElementById('erpRegisterLink');
    if (link) link.style.display = status.erpOnline && !isHubCompanyRegistered(status) ? '' : 'none';
  } catch {}
}

window.openErpRegisterModal = function (e) {
  if (e) e.preventDefault();
  let modal = document.getElementById('mgErpRegModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'mgErpRegModal';
    modal.className = 'erp-registration-overlay';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'erpRegistrationTitle');
    modal.innerHTML = `
      <div class="erp-registration-panel">
        <div class="erp-registration-header">
          <h3 id="erpRegistrationTitle">Register Company for ERP</h3>
          <button type="button" aria-label="Close registration" onclick="document.getElementById('mgErpRegModal').style.display='none'">×</button>
        </div>
        <form id="mgErpRegForm">
          <label>Company code<input id="erpRegCode" required placeholder="ACME-CRANES"></label>
          <label>Company name<input id="erpRegName" required></label>
          <label>City<input id="erpRegCity"></label>
          <label>Admin name<input id="erpRegAdminName"></label>
          <label>Admin login ID<input id="erpRegAdminLoginId" required autocomplete="username"></label>
          <label>Admin email<input id="erpRegAdminEmail" type="email"></label>
          <label>Admin password<input id="erpRegAdminPass" type="password" required autocomplete="new-password"></label>
          <div id="mgErpRegMsg" class="erp-registration-message" role="status"></div>
          <div class="erp-registration-actions">
            <button type="submit">Register &amp; Open ERP</button>
            <button type="button" onclick="openErpPortal(event)">Open ERP</button>
          </div>
        </form>
      </div>`;
    document.body.appendChild(modal);
    document.getElementById('mgErpRegForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const msg = document.getElementById('mgErpRegMsg');
      msg.dataset.state = 'info';
      const submit = ev.currentTarget.querySelector('button[type="submit"]');
      submit.disabled = true;
      msg.textContent = 'Registering company with ERP...';
      try {
        const res = await fetch('/api/erp/register-company', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: document.getElementById('erpRegCode').value.trim(),
            name: document.getElementById('erpRegName').value.trim(),
            city: document.getElementById('erpRegCity').value.trim(),
            adminName: document.getElementById('erpRegAdminName').value.trim(),
            adminLoginId: document.getElementById('erpRegAdminLoginId').value.trim(),
            adminEmail: document.getElementById('erpRegAdminEmail').value.trim(),
            adminPassword: document.getElementById('erpRegAdminPass').value
          })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          msg.dataset.state = 'success';
          msg.textContent = data.message + (data.active ? ' Opening ERP...' : '');
          document.getElementById('erpRegAdminPass').value = '';
          const link = document.getElementById('erpRegisterLink');
          if (link) link.style.display = 'none';
          if (data.active) {
        const erpPort = location.port === '4310' ? '4311' : '5173';
        window.location.assign('http://' + window.location.hostname + ':' + erpPort + (data.launchParams || ''));
      }
        } else {
          msg.dataset.state = 'error';
          msg.textContent = data.message || 'Registration failed.';
        }
      } catch (err) {
        msg.dataset.state = 'error';
        msg.textContent = 'Error: ' + err.message;
      } finally {
        submit.disabled = false;
      }
    };
  }
  modal.style.display = 'flex';
};

// ── HUB ADMIN PANEL: USER & PASSWORD MANAGEMENT ─────────────
window.openHubAdminUsersModal = async function (e) {
  if (e) e.preventDefault();
  if (sessionStorage.getItem('mg_user') !== 'admin') return;
  let modal = document.getElementById('mgHubAdminUsersModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'mgHubAdminUsersModal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,.76);display:flex;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
      <div style="background:var(--s1,#0f172a);color:var(--txt,#f8fafc);border:1px solid var(--bdr,rgba(148,163,184,.25));border-radius:14px;max-width:920px;width:100%;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,.5);">
        <div style="padding:16px 20px;border-bottom:1px solid var(--bdr,rgba(148,163,184,.2));display:flex;justify-content:space-between;align-items:center;">
          <div>
            <h3 style="margin:0;font-size:1.05rem;">🛡️ BI Hub Admin Panel — Users &amp; Passwords</h3>
            <div style="font-size:.75rem;opacity:.75;margin-top:2px;">Add or edit staff logins, set/reset passwords, and assign module access</div>
          </div>
          <button type="button" onclick="document.getElementById('mgHubAdminUsersModal').style.display='none'" style="background:none;border:none;color:inherit;font-size:1.2rem;cursor:pointer;">✕</button>
        </div>
        <div style="padding:16px 20px;overflow:auto;flex:1;display:flex;flex-direction:column;gap:16px;">
          <div id="huMsg" style="display:none;padding:8px 12px;border-radius:8px;font-size:.8rem;"></div>

          <form id="huForm" style="background:rgba(15,23,42,.35);border:1px solid var(--bdr,rgba(148,163,184,.2));border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <b id="huFormTitle" style="font-size:.86rem;">➕ Add New Hub User</b>
              <button type="button" id="huResetBtn" onclick="resetHubUserForm()" style="display:none;padding:4px 10px;border-radius:6px;border:1px solid rgba(148,163,184,.3);background:transparent;color:inherit;font-size:.74rem;cursor:pointer;">Cancel Edit</button>
            </div>
            <input type="hidden" id="huEditKey">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;">
              <input id="huUsername" required placeholder="Username (e.g. sales_3)" style="padding:7px 9px;border-radius:7px;border:1px solid var(--bdr,rgba(148,163,184,.3));background:var(--s2,#1e293b);color:inherit;font-size:.8rem;">
              <input id="huPass" type="text" placeholder="Password (min 4 chars)" style="padding:7px 9px;border-radius:7px;border:1px solid var(--bdr,rgba(148,163,184,.3));background:var(--s2,#1e293b);color:inherit;font-size:.8rem;">
              <input id="huEmail" type="email" placeholder="Work Email (for OTP)" style="padding:7px 9px;border-radius:7px;border:1px solid var(--bdr,rgba(148,163,184,.3));background:var(--s2,#1e293b);color:inherit;font-size:.8rem;">
              <input id="huRole" placeholder="Role Label (e.g. Sales 3)" style="padding:7px 9px;border-radius:7px;border:1px solid var(--bdr,rgba(148,163,184,.3));background:var(--s2,#1e293b);color:inherit;font-size:.8rem;">
              <input id="huOwner" placeholder="Lead Owner (e.g. SALES_3)" value="SALES" style="padding:7px 9px;border-radius:7px;border:1px solid var(--bdr,rgba(148,163,184,.3));background:var(--s2,#1e293b);color:inherit;font-size:.8rem;">
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;font-size:.76rem;">
              <span style="opacity:.8;font-weight:600;">Modules:</span>
              ${MALGUDI.PAGES.map(p => `<label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" name="huPage" value="${p.id}" ${p.id === 'home' ? 'checked' : ''}> ${p.icon} ${p.label}</label>`).join('')}
            </div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" id="huSubmitBtn" style="padding:8px 16px;border:none;border-radius:8px;background:#3b82f6;color:#fff;font-weight:700;cursor:pointer;font-size:.8rem;">Add User</button>
            </div>
          </form>

          <div style="overflow-x:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:.78rem;">
              <thead>
                <tr style="text-align:left;border-bottom:1px solid var(--bdr,rgba(148,163,184,.25));opacity:.75;">
                  <th style="padding:7px;">Username</th>
                  <th style="padding:7px;">Email</th>
                  <th style="padding:7px;">Role</th>
                  <th style="padding:7px;">Modules</th>
                  <th style="padding:7px;text-align:right;">Actions</th>
                </tr>
              </thead>
              <tbody id="huTbody"></tbody>
            </table>
          </div>
          <div style="margin-top:16px;padding:12px;border-radius:10px;background:var(--s2,rgba(148,163,184,.08));border:1px solid var(--bdr,rgba(148,163,184,.25));display:grid;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:.82rem;">📁 Offline Quotation Folders &amp; Location Links (Sales &amp; Service)</strong>
              <span id="huQuotFolderStatus" style="font-size:.74rem;color:#10b981;font-weight:600;"></span>
            </div>
            <div style="display:grid;grid-template-columns:1fr;gap:8px;font-size:.77rem;">
              <label style="display:grid;gap:4px;">
                <span style="font-weight:600;opacity:.85;">Sales Quotations Folder Path / Link <span id="huSalesQuotCount" style="font-weight:400;opacity:.7;"></span></span>
                <input id="huSalesQuotDir" placeholder="e.g. C:\\...\\quotations" style="padding:7px 9px;border-radius:7px;border:1px solid var(--bdr,rgba(148,163,184,.3));background:var(--s1,#0f172a);color:var(--txt,#fff);font-size:.77rem;">
              </label>
              <label style="display:grid;gap:4px;">
                <span style="font-weight:600;opacity:.85;">Service Quotations Folder Path / Link <span id="huServiceQuotCount" style="font-weight:400;opacity:.7;"></span></span>
                <input id="huServiceQuotDir" placeholder="e.g. C:\\...\\service_quotations" style="padding:7px 9px;border-radius:7px;border:1px solid var(--bdr,rgba(148,163,184,.3));background:var(--s1,#0f172a);color:var(--txt,#fff);font-size:.77rem;">
              </label>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
              <button type="button" id="huSaveQuotFoldersBtn" onclick="saveHubQuotationFolders()" style="padding:7px 14px;border:none;border-radius:7px;background:#3b82f6;color:#fff;font-weight:700;cursor:pointer;font-size:.76rem;">💾 Save Folder Locations</button>
              <button type="button" id="huSyncQuotFoldersBtn" onclick="syncHubQuotationFolders()" style="padding:7px 14px;border:1px solid var(--bdr,rgba(148,163,184,.35));border-radius:7px;background:var(--s1,#0f172a);color:var(--txt,#fff);font-weight:700;cursor:pointer;font-size:.76rem;">🔄 Sync Offline Quotations</button>
            </div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);

    window.resetHubUserForm = function () {
      document.getElementById('huEditKey').value = '';
      document.getElementById('huFormTitle').textContent = '➕ Add New Hub User';
      document.getElementById('huSubmitBtn').textContent = 'Add User';
      document.getElementById('huResetBtn').style.display = 'none';
      const uIn = document.getElementById('huUsername');
      uIn.readOnly = false;
      uIn.value = '';
      document.getElementById('huPass').value = '';
      document.getElementById('huPass').placeholder = 'Password (min 4 chars)';
      document.getElementById('huEmail').value = '';
      document.getElementById('huRole').value = '';
      document.getElementById('huOwner').value = 'SALES';
      document.querySelectorAll('input[name="huPage"]').forEach(cb => { cb.checked = cb.value === 'home'; });
    };

    window.editHubUserRow = function (uname) {
      const u = MALGUDI.USERS[uname];
      if (!u) return;
      document.getElementById('huEditKey').value = uname;
      document.getElementById('huFormTitle').textContent = `✏️ Edit User — ${uname}`;
      document.getElementById('huSubmitBtn').textContent = 'Save Changes';
      document.getElementById('huResetBtn').style.display = 'inline-block';
      const uIn = document.getElementById('huUsername');
      uIn.value = uname;
      uIn.readOnly = true;
      document.getElementById('huPass').value = '';
      document.getElementById('huPass').placeholder = 'Enter new password (or keep existing)';
      document.getElementById('huEmail').value = u.email || '';
      document.getElementById('huRole').value = u.role || '';
      document.getElementById('huOwner').value = u.leadOwner || '';
      const pages = Array.isArray(u.pages) ? u.pages : ['home'];
      document.querySelectorAll('input[name="huPage"]').forEach(cb => { cb.checked = pages.includes(cb.value); });
    };

    window.deleteHubUserRow = async function (uname) {
      if (!confirm(`Delete user '${uname}' from BI Hub?`)) return;
      const res = await fetch('/api/hub/users/' + encodeURIComponent(uname), { method: 'DELETE' });
      const data = await res.json();
      if (res.ok && data.success) {
        MALGUDI.USERS = data.users;
        try { localStorage.setItem('mg_hub_users_cache', JSON.stringify(data.users)); } catch {}
        renderHubUsersTable();
      }
    };

    document.getElementById('huForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const editKey = document.getElementById('huEditKey').value;
      const pages = [...document.querySelectorAll('input[name="huPage"]:checked')].map(cb => cb.value);
      const body = {
        username: document.getElementById('huUsername').value.trim(),
        pass: document.getElementById('huPass').value,
        email: document.getElementById('huEmail').value.trim(),
        role: document.getElementById('huRole').value.trim(),
        leadOwner: document.getElementById('huOwner').value.trim(),
        pages: pages.length ? pages : ['home']
      };
      const url = editKey ? ('/api/hub/users/' + encodeURIComponent(editKey)) : '/api/hub/users';
      const method = editKey ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      const msg = document.getElementById('huMsg');
      msg.style.display = 'block';
      if (res.ok && data.success) {
        MALGUDI.USERS = data.users;
        try { localStorage.setItem('mg_hub_users_cache', JSON.stringify(data.users)); } catch {}
        msg.style.background = 'rgba(16,185,129,.18)';
        msg.style.color = '#34d399';
        msg.textContent = editKey ? `Updated user '${editKey}'.` : `Created user '${data.username}'.`;
        resetHubUserForm();
        renderHubUsersTable();
      } else {
        msg.style.background = 'rgba(239,68,68,.18)';
        msg.style.color = 'var(--negative-ink, #ae2137)';
        msg.textContent = data.message || 'Failed to save user.';
      }
    };
  }

  function renderHubUsersTable() {
    const escH = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
    const tbody = document.getElementById('huTbody');
    tbody.innerHTML = Object.entries(MALGUDI.USERS).map(([k, u]) => `
      <tr style="border-bottom:1px solid rgba(148,163,184,.12);">
        <td style="padding:7px;font-family:monospace;font-weight:700;">${escH(k)}</td>
        <td style="padding:7px;">${escH(u.email || '—')}</td>
        <td style="padding:7px;">${escH(u.role || '—')}</td>
        <td style="padding:7px;font-size:.72rem;">${escH((u.pages || []).join(', '))}</td>
        <td style="padding:7px;text-align:right;white-space:nowrap;">
          <button type="button" onclick="editHubUserRow('${escH(k)}')" style="padding:3px 8px;border-radius:6px;border:1px solid rgba(245,158,11,.55);background:rgba(245,158,11,.12);color:inherit;cursor:pointer;" title="Edit User & Password">✏️</button>
          ${k !== 'admin' ? `<button type="button" onclick="deleteHubUserRow('${escH(k)}')" style="padding:3px 8px;border-radius:6px;border:1px solid rgba(239,68,68,.45);background:rgba(239,68,68,.12);color:var(--negative-ink);cursor:pointer;margin-left:4px;" title="Delete User">🗑️</button>` : ''}
        </td>
      </tr>`).join('');
  }

  try {
    const res = await fetch('/api/hub/users');
    const data = await res.json();
    if (res.ok && data.success && data.users) {
      MALGUDI.USERS = data.users;
      localStorage.setItem('mg_hub_users_cache', JSON.stringify(data.users));
    }
  } catch {}
  
  fetch('/api/admin/quotation-folders').then(r=>r.json()).then(fData=>{
    if(fData&&fData.success){
      document.getElementById('huSalesQuotDir').value=fData.salesQuotationDir||'';
      document.getElementById('huServiceQuotDir').value=fData.serviceQuotationDir||'';
      document.getElementById('huSalesQuotCount').textContent=' ('+(fData.salesCount||0)+' PDFs)';
      document.getElementById('huServiceQuotCount').textContent=' ('+(fData.serviceCount||0)+' PDFs)';
    }
  }).catch(()=>{});
  window.saveHubQuotationFolders=async function(){
    const st=document.getElementById('huQuotFolderStatus'); st.textContent='Saving...';
    try{
      const res=await fetch('/api/admin/quotation-folders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({salesQuotationDir:document.getElementById('huSalesQuotDir').value.trim(),serviceQuotationDir:document.getElementById('huServiceQuotDir').value.trim()})});
      const d=await res.json(); if(!res.ok||!d.success) throw new Error(d.error||'Failed');
      document.getElementById('huSalesQuotCount').textContent=' ('+(d.salesCount||0)+' PDFs)';
      document.getElementById('huServiceQuotCount').textContent=' ('+(d.serviceCount||0)+' PDFs)';
      st.textContent='✅ Folder locations saved';
    }catch(e){st.textContent='❌ '+e.message;}
  };
  window.syncHubQuotationFolders=async function(){
    const st=document.getElementById('huQuotFolderStatus'); st.textContent='⏳ Syncing offline PDFs...';
    try{
      const res=await fetch('/api/admin/quotation-folders/sync',{method:'POST'});
      const d=await res.json(); if(!res.ok||!d.success) throw new Error(d.error||'Sync failed');
      st.textContent='✅ Scanned '+d.scanned+' PDFs, linked '+d.linked+' lead(s)';
    }catch(e){st.textContent='❌ '+e.message;}
  };
  renderHubUsersTable();
  modal.style.display = 'flex';
};

// ── GLOBAL INCOMING RFQ POPUP (ALL STAFF PAGES) ───────────
(function initGlobalIncomingRfqWatcher() {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  const isLeadsPage = window.location.pathname.endsWith('/leads.html') || window.location.pathname === '/leads.html';
  if (isLeadsPage) return; // leads.html has its own full incomingRfqAlertModal

  const user = sessionStorage.getItem('mg_user');
  if (!user || !MALGUDI.USERS[user]) return;
  const pages = getAllowedPages(user);
  if (!pages.includes('leads') && !pages.includes('rfq') && user !== 'admin') return;

  function getSeenIds() {
    try {
      return new Set(JSON.parse(sessionStorage.getItem('mg_global_seen_rfqs') || '[]'));
    } catch { return new Set(); }
  }
  function saveSeenIds(set) {
    try { sessionStorage.setItem('mg_global_seen_rfqs', JSON.stringify([...set])); } catch {}
  }

  async function pollGlobalIncomingRfqs() {
    try {
      const res = await fetch(`${MALGUDI.API}/rfqs/pending`);
      if (!res.ok) return;
      const data = await res.json();
      const items = Array.isArray(data.items) ? data.items : [];
      if (!items.length) return;

      const seen = getSeenIds();
      const unseen = items.filter(i => i.id && !seen.has(i.id));
      if (!unseen.length) return;

      unseen.forEach(i => seen.add(i.id));
      saveSeenIds(seen);
      showGlobalIncomingPopup(items);
    } catch {}
  }

  function showGlobalIncomingPopup(items) {
    const escH = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
    let modal = document.getElementById('mgGlobalIncomingRfqModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'mgGlobalIncomingRfqModal';
      modal.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(2,6,23,.72);display:flex;align-items:center;justify-content:center;padding:16px;';
      document.body.appendChild(modal);
    }
    modal.innerHTML = `
      <div style="background:var(--s1,#0f172a);color:var(--txt,#f8fafc);border:1px solid rgba(239,68,68,.55);border-radius:14px;max-width:560px;width:100%;max-height:85vh;display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(0,0,0,.5);">
        <div style="padding:14px 18px;border-bottom:1px solid var(--bdr,rgba(148,163,184,.2));display:flex;justify-content:space-between;align-items:center;">
          <div style="font-weight:800;font-size:.98rem;color:var(--negative-ink);">🔔 Incoming Shared RFQ (${items.length} Pending)</div>
          <button type="button" onclick="document.getElementById('mgGlobalIncomingRfqModal').style.display='none'" style="background:none;border:none;color:inherit;font-size:1.15rem;cursor:pointer;">✕</button>
        </div>
        <div style="padding:14px 18px;overflow:auto;flex:1;">
          ${items.slice(0, 5).map(i => `
            <div style="background:var(--s2,#1e293b);border:1px solid var(--bdr,rgba(148,163,184,.2));border-left:3px solid ${i.autoMovedToLead ? '#10b981' : '#ef4444'};border-radius:8px;padding:10px 12px;margin-bottom:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span style="font-size:.72rem;color:${i.autoMovedToLead ? '#34d399' : 'var(--negative-ink, #ae2137)'};font-weight:700;">Shared by: ${escH(i.sharedBy || i['Lead Owner'] || 'Staff')} · ${escH(i.Date || '')}</span>
                ${i.autoMovedToLead ? '<span style="font-size:.66rem;padding:2px 7px;border-radius:999px;background:rgba(16,185,129,.18);color:var(--positive-ink);font-weight:700;">✅ Auto-Added to Lead Register</span>' : ''}
              </div>
              <div style="font-size:.9rem;font-weight:800;margin:3px 0;">${escH(i['Company Name'] || 'Unknown Company')}</div>
              <div style="font-size:.77rem;opacity:.85;">${escH(i['Product Type'] || '')} · ${escH(i['Capacity / Specs'] || '')}</div>
            </div>`).join('')}
        </div>
        <div style="padding:12px 18px;border-top:1px solid var(--bdr,rgba(148,163,184,.2));display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" onclick="document.getElementById('mgGlobalIncomingRfqModal').style.display='none'" style="padding:7px 12px;border-radius:7px;border:1px solid rgba(148,163,184,.3);background:transparent;color:inherit;cursor:pointer;font-size:.78rem;">Review Later</button>
          <a href="leads.html" style="padding:7px 14px;border-radius:7px;background:#10b981;color:#0b141a;font-weight:800;text-decoration:none;font-size:.78rem;">Open Lead Tracker →</a>
        </div>
      </div>`;
    modal.style.display = 'flex';
  }

  function preventSearchAutofill() {
    if (window.location.pathname.endsWith('login.html')) return;
    const knownUsers = new Set(['admin', 'manager', 'accounts']);
    try {
      const cur = (sessionStorage.getItem('mg_user') || localStorage.getItem('mg_user') || '').trim().toLowerCase();
      if (cur) knownUsers.add(cur);
    } catch {}
    const inputs = document.querySelectorAll('input[type="search"], input[data-search], input[data-value], input[id*="Search"], input[id*="search"], input[placeholder*="Search" i]');
    let cleared = false;
    inputs.forEach((el) => {
      if (!el.getAttribute('autocomplete')) el.setAttribute('autocomplete', 'off');
      el.setAttribute('data-lpignore', 'true');
      el.setAttribute('data-1p-ignore', 'true');
      const val = (el.value || '').trim().toLowerCase();
      const isAutofilled = el.matches(':-webkit-autofill') || (val && knownUsers.has(val) && document.activeElement !== el && !el.dataset.userTyped);
      if (isAutofilled && val) {
        el.value = '';
        cleared = true;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (!el.dataset.afBound) {
        el.dataset.afBound = '1';
        el.addEventListener('keydown', () => { el.dataset.userTyped = '1'; });
        el.addEventListener('paste', () => { el.dataset.userTyped = '1'; });
      }
    });
    if (cleared && typeof window.applyFilters === 'function') {
      try { window.applyFilters(); } catch {}
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    preventSearchAutofill();
    [100, 350, 800, 1500].forEach((ms) => setTimeout(preventSearchAutofill, ms));
    setTimeout(pollGlobalIncomingRfqs, 1500);
    setInterval(pollGlobalIncomingRfqs, 20000);
  });
})();

window.openHubChangePasswordModal = function (e) {
  if (e) e.preventDefault();
  const curUser = sessionStorage.getItem('mg_user');
  if (!curUser || curUser.startsWith('cust_')) return;
  let modal = document.getElementById('mgHubChangePassModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'mgHubChangePassModal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(2,6,23,.76);display:flex;align-items:center;justify-content:center;padding:16px;';
    modal.innerHTML = `
      <div style="background:var(--s1,#0f172a);color:var(--txt,#f8fafc);border:1px solid var(--bdr,rgba(148,163,184,.25));border-radius:14px;max-width:420px;width:100%;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,.5);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <h3 style="margin:0;font-size:1.05rem;">🔑 Change My Password</h3>
          <button type="button" onclick="document.getElementById('mgHubChangePassModal').style.display='none'" style="background:none;border:none;color:inherit;font-size:1.2rem;cursor:pointer;">✕</button>
        </div>
        <div id="hcpUserLabel" style="font-size:.8rem;opacity:.8;margin-bottom:12px;"></div>
        <div id="hcpMsg" style="display:none;padding:8px 10px;border-radius:8px;font-size:.8rem;margin-bottom:10px;"></div>
        <form id="hcpForm" style="display:flex;flex-direction:column;gap:10px;">
          <input id="hcpCur" type="password" required placeholder="Current Password" autocomplete="current-password" style="padding:8px 10px;border-radius:8px;border:1px solid var(--bdr,rgba(148,163,184,.3));background:var(--s2,#1e293b);color:inherit;">
          <input id="hcpNew" type="password" required minlength="4" placeholder="New Password (min 4 characters)" autocomplete="new-password" style="padding:8px 10px;border-radius:8px;border:1px solid var(--bdr,rgba(148,163,184,.3));background:var(--s2,#1e293b);color:inherit;">
          <input id="hcpConf" type="password" required minlength="4" placeholder="Confirm New Password" autocomplete="new-password" style="padding:8px 10px;border-radius:8px;border:1px solid var(--bdr,rgba(148,163,184,.3));background:var(--s2,#1e293b);color:inherit;">
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
            <button type="button" onclick="document.getElementById('mgHubChangePassModal').style.display='none'" style="padding:8px 14px;border-radius:8px;border:1px solid var(--bdr,rgba(148,163,184,.3));background:transparent;color:inherit;cursor:pointer;">Cancel</button>
            <button type="submit" style="padding:8px 16px;border:none;border-radius:8px;background:#10b981;color:#fff;font-weight:700;cursor:pointer;">Update Password</button>
          </div>
        </form>
      </div>`;
    document.body.appendChild(modal);
    document.getElementById('hcpForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const msg = document.getElementById('hcpMsg');
      const cur = document.getElementById('hcpCur').value;
      const nw = document.getElementById('hcpNew').value;
      const cf = document.getElementById('hcpConf').value;
      msg.style.display = 'block';
      if (nw !== cf) { msg.style.background='rgba(239,68,68,.18)'; msg.style.color='#f87171'; msg.textContent='New password and confirmation do not match.'; return; }
      try {
        const res = await fetch('/api/hub/change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: sessionStorage.getItem('mg_user'), currentPassword: cur, newPassword: nw })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          msg.style.background='rgba(16,185,129,.18)'; msg.style.color='#34d399'; msg.textContent='✅ ' + (data.message || 'Password changed!');
          document.getElementById('hcpForm').reset();
        } else {
          msg.style.background='rgba(239,68,68,.18)'; msg.style.color='#f87171'; msg.textContent='❌ ' + (data.message || 'Could not update password.');
        }
      } catch {
        msg.style.background='rgba(239,68,68,.18)'; msg.style.color='#f87171'; msg.textContent='❌ Network error.';
      }
    };
  }
  document.getElementById('hcpUserLabel').textContent = 'Account: ' + curUser;
  document.getElementById('hcpMsg').style.display = 'none';
  document.getElementById('hcpForm').reset();
  modal.style.display = 'flex';
};

// Phone app: the service worker only shows offline.html when the office server cannot be reached.
// Browsers allow it on https:// and on localhost; on a plain http:// office address it is skipped.
if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
