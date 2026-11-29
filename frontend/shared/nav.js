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
    admin:     { pass: 'admin123',     email: 'admin@malgudicranes.com',     leadOwner: 'SALES',   role: 'Admin (All Access)',     pages: ['home', 'leads', 'lead-register', 'sales', 'projects', 'services', 'design', 'accounts'] },
    sales:     { pass: 'sales123',     email: 'sales@malgudicranes.com',     leadOwner: 'SALES',   role: 'Sales & Marketing',      pages: ['home', 'leads', 'lead-register', 'sales'] },
    sales_1:   { pass: 'sales1@123',   email: 'sales1@malgudicranes.com',    leadOwner: 'SALES_1', role: 'Marketing & Sales 1',    pages: ['home', 'lead-register'] },
    sales_2:   { pass: 'sales2@123',   email: 'sales2@malgudicranes.com',    leadOwner: 'SALES_2', role: 'Marketing & Sales 2',    pages: ['home', 'lead-register'] },
    marketing: { pass: 'marketing123', email: 'marketing@malgudicranes.com', leadOwner: 'SALES',   role: 'Marketing & Leads',      pages: ['home', 'leads', 'lead-register'] },
    manager:   { pass: 'manager456',   email: 'manager@malgudicranes.com',   leadOwner: 'SALES',   role: 'Sales Manager',          pages: ['home', 'leads', 'lead-register', 'sales', 'projects'] },
    projects:  { pass: 'projects123',  role: 'Projects Dept',          pages: ['home', 'projects'] },
    services:  { pass: 'services123',  role: 'Services & AMC',         pages: ['home', 'services'] },
    design:    { pass: 'design123',    role: 'Design Dept',            pages: ['home', 'design'] },
    accounts:  { pass: 'accounts789',  role: 'Accounts Dept',          pages: ['home', 'accounts'] }
  },
  COLORS: ['#3b82f6','#10b981','#f59e0b','#ef4444','#a855f7','#06b6d4','#6366f1','#f97316','#ec4899','#14b8a6','#84cc16','#f43f5e'],
  REFRESH: 30,

  PAGES: [
    { id:'home',     label:'Home',         icon:'🏠', file:'index.html',    color:'#3b82f6' },
    { id:'leads',         label:'Lead Tracker',  icon:'📊', file:'leads.html',         color:'#6366f1' },
    { id:'lead-register', label:'Lead Register', icon:'📋', file:'lead-register.html', color:'#f59e0b' },
    { id:'sales',    label:'Sales',        icon:'💹', file:'sales.html',    color:'#10b981' },
    { id:'projects', label:'Projects',     icon:'🔧', file:'projects.html', color:'#f59e0b' },
    { id:'services', label:'Services',     icon:'⚙️', file:'services.html', color:'#06b6d4' },
    { id:'design',   label:'Design',       icon:'📐', file:'design.html',   color:'#a855f7' },
    { id:'accounts', label:'Accounts',     icon:'🏦', file:'accounts.html', color:'#f43f5e' },
  ]
};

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

function toggleLeftSidebar() {
  document.body.classList.toggle('left-nav-collapsed');
  localStorage.setItem('mg_nav_collapsed', document.body.classList.contains('left-nav-collapsed') ? '1' : '0');
}
window.toggleLeftSidebar = toggleLeftSidebar;

function doLogout() {
  if (!confirm('Sign out of Malgudi Cranes Hub?')) return;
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
    sidebar.innerHTML = `
      <div class="ls-top">
        <span class="ls-title">MODULES</span>
        <button type="button" class="ls-toggle" onclick="toggleLeftSidebar()" title="Collapse / Expand Sidebar">⇄</button>
      </div>
      <nav class="ls-links">
        ${MALGUDI.PAGES
          .filter(p => allowed.includes(p.id))
          .map(p => `
            <a href="${p.file}" class="ls-link ${activePage === p.id ? 'active' : ''}" style="--link-color:${p.color}" title="${p.label}">
              <span class="dot"></span>
              <span class="ls-ico">${p.icon}</span>
              <span class="ls-lbl">${p.label}</span>
            </a>
          `).join('')}
      </nav>
    `;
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
              <label style="display:block;font-size:.73rem;font-weight:700;color:var(--blue);margin-bottom:6px;">Enter 6-digit OTP sent to your email:</label>
              <div style="display:flex;gap:8px;">
                <input type="text" id="modalOtpInput" maxlength="6" placeholder="123456" class="auth-input" style="flex:1;letter-spacing:3px;text-align:center;font-family:var(--mono);">
                <button type="button" onclick="verifyModalOtp()" style="padding:8px 14px;background:#10b981;color:#0b141a;border:none;border-radius:8px;font-weight:800;cursor:pointer;">Verify ✓</button>
              </div>
            </div>
            <div style="text-align:center; margin-top:14px; font-size:0.8rem; color:var(--txt3);">
              Are you a client? <a href="javascript:void(0)" onclick="switchAuthTab('signup')" style="color:var(--blue); font-weight:700;">Sign up as a customer</a>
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
              <input type="text" id="suName" class="auth-input" placeholder="e.g. Kunal Satpute">
            </div>
            <div class="auth-form-group">
              <label>Company / Plant Name *</label>
              <input type="text" id="suCompany" class="auth-input" placeholder="e.g. John Finlay Mining Equipment Pvt Ltd">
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
              <div class="auth-form-group">
                <label>State</label>
                <input type="text" id="suState" class="auth-input" placeholder="e.g. Maharashtra">
              </div>
            </div>
            <div class="auth-form-group">
              <label>Crane Product Requirement</label>
              <select id="suProduct" class="auth-select">
                <option value="Single Girder EOT Crane">Single Girder EOT Crane</option>
                <option value="Double Girder EOT Crane">Double Girder EOT Crane</option>
                <option value="Gantry / Semi-Gantry Crane">Gantry / Semi-Gantry Crane</option>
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
                  <div style="font-size:0.68rem;font-weight:800;color:var(--blue);text-transform:uppercase;">Sales Department</div>
                  <div style="font-weight:800;font-size:0.9rem;color:var(--txt);">New Inquiries &amp; Quotations</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <a href="tel:+918956947817" class="btn-sm" style="background:var(--s1);border:1px solid var(--bdr2);text-decoration:none;">📞 +91 89569 47817</a>
                  <a href="https://wa.me/918956947817" target="_blank" class="btn-sm" style="background:#25D366;color:#0b141a;border:none;font-weight:700;text-decoration:none;">💬 WhatsApp</a>
                </div>
              </div>
              <div style="font-size:0.76rem;color:var(--txt3);margin-top:4px;">✉️ <a href="mailto:sales@malgudicranes.com" style="color:var(--blue);">sales@malgudicranes.com</a></div>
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
                ✉️ <a href="mailto:sales1@malgudicranes.com" style="color:var(--blue);">sales1@malgudicranes.com</a> &nbsp;|&nbsp;
                <a href="mailto:sales2@malgudicranes.com" style="color:var(--blue);">sales2@malgudicranes.com</a>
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
              <div style="font-size:0.76rem;color:var(--txt3);margin-top:4px;">✉️ <a href="mailto:account@malgudicranes.com" style="color:var(--blue);">account@malgudicranes.com</a></div>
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
              <div style="font-size:0.76rem;color:var(--txt3);margin-top:4px;">✉️ <a href="mailto:ravikumar@malgudicranes.com" style="color:var(--blue);">ravikumar@malgudicranes.com</a></div>
            </div>

            <!-- LEVEL 2 ESCALATION -->
            <div style="background:var(--s2);border:1px solid var(--bdr2);border-left:3px solid #dc2626;border-radius:10px;padding:12px 14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                <div>
                  <div style="font-size:0.68rem;font-weight:800;color:#f87171;text-transform:uppercase;">Escalation Level 2 · Managing Director</div>
                  <div style="font-weight:800;font-size:0.9rem;color:var(--txt);">Mallesh B. K.</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <a href="tel:+919422512489" class="btn-sm" style="background:var(--s1);border:1px solid var(--bdr2);text-decoration:none;">📞 +91 94225 12489</a>
                  <a href="https://wa.me/919422512489" target="_blank" class="btn-sm" style="background:#25D366;color:#0b141a;border:none;font-weight:700;text-decoration:none;">💬 WhatsApp</a>
                </div>
              </div>
              <div style="font-size:0.76rem;color:var(--txt3);margin-top:4px;">✉️ <a href="mailto:mallesh@malgudicranes.com" style="color:var(--blue);">mallesh@malgudicranes.com</a></div>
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

function fillDemoCred(u, p) {
  const elU = document.getElementById('modalUsername');
  const elP = document.getElementById('modalPassword');
  if (elU) elU.value = u;
  if (elP) elP.value = p;
  const err = document.getElementById('modalLoginErr');
  if (err) err.style.display = 'none';
}

function findStaffUserKey(rawInput) {
  const rawU = String(rawInput || '').trim().toLowerCase();
  return Object.keys(MALGUDI.USERS).find(k =>
    k.toLowerCase() === rawU || (MALGUDI.USERS[k].email && MALGUDI.USERS[k].email.toLowerCase() === rawU)
  );
}

function submitModalLogin() {
  const rawU = (document.getElementById('modalUsername').value || '').trim();
  const p = (document.getElementById('modalPassword').value || '').trim();
  const err = document.getElementById('modalLoginErr');
  const matchedKey = findStaffUserKey(rawU);

  if (matchedKey && MALGUDI.USERS[matchedKey].pass === p) {
    sessionStorage.setItem('mg_user', matchedKey);
    sessionStorage.removeItem('mg_customer');
    closeAuthModal();
    window.location.reload();
  } else {
    if (err) {
      err.textContent = '❌ Invalid username/email or password. Please try credentials below.';
      err.style.display = 'block';
    }
  }
}

let _modalOtpUserKey = null;
let _modalOtpEmail = null;

async function sendModalOtp() {
  const rawU = (document.getElementById('modalUsername').value || '').trim();
  const err = document.getElementById('modalLoginErr');
  const matchedKey = findStaffUserKey(rawU);
  if (!matchedKey || !MALGUDI.USERS[matchedKey].email) {
    if (err) {
      err.textContent = '❌ Enter a valid staff username or email (e.g. sales1@malgudicranes.com)';
      err.style.display = 'block';
    }
    return;
  }
  if (err) err.style.display = 'none';
  _modalOtpUserKey = matchedKey;
  _modalOtpEmail = MALGUDI.USERS[matchedKey].email;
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
    alert('📧 6-digit OTP sent to ' + _modalOtpEmail);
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
    sessionStorage.setItem('mg_user', _modalOtpUserKey);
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
      'Quotation Date': 'REQ DATE',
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
  if (p.includes('jib')) targetType = 'jib';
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
      'Quotation Date': 'REQ DATE',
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

    if (succ) {
      const srLabel = result.rfq && result.rfq['Sr no'] ? ('Sr #' + result.rfq['Sr no']) : 'Registered';
      succ.innerHTML = '✅ <strong>Quotation Request Registered [' + srLabel + ']!</strong><br>Thank you, ' + (contact || company) + '. Malgudi engineering team will analyze your requirements and contact you at <strong>' + phone + '</strong> promptly.';
      succ.style.display = 'block';
    }
    if (err) err.style.display = 'none';

    setTimeout(() => {
      closeCustomerRfqModal();
    }, 2800);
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
function initTheme() {
  const t = localStorage.getItem('mg_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', t);
  const btn = document.getElementById('themeBtn');
  if (btn) btn.textContent = t === 'light' ? '☀️ Light' : '🌙 Dark';
}
function toggleTheme() {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const next = isLight ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('mg_theme', next);
  const btn = document.getElementById('themeBtn');
  if (btn) btn.textContent = next === 'light' ? '☀️ Light' : '🌙 Dark';
  if (typeof Chart !== 'undefined') Chart.defaults.color = next === 'light' ? '#475569' : '#64748b';
  if (typeof redrawCharts === 'function') redrawCharts();
}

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
  } else if (source === 'api') {
    el.innerHTML = `<span class="gsync-dot live"></span> Excel File Live`;
    el.style.color = 'var(--green)';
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
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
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
function buildTailoredRfqHtml(prefix, defaultType) {
  if (!defaultType) defaultType = 'eot';
  return `
    <div style="margin-bottom:16px;">
      <label style="display:block;font-size:0.72rem;font-weight:800;color:var(--txt3);text-transform:uppercase;letter-spacing:0.6px;margin-bottom:8px;">
        1. Select Equipment Requirement Type
      </label>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;" id="${prefix}_typeTabs">
        <button type="button" onclick="switchRfqEquipType('${prefix}','eot')" id="${prefix}_tab_eot" class="auth-tab-btn ${defaultType==='eot'?'active':''}" style="border:1px solid var(--bdr2);border-radius:8px;padding:10px 8px;font-size:0.8rem;">
          🏗️ EOT / Gantry
        </button>
        <button type="button" onclick="switchRfqEquipType('${prefix}','jib')" id="${prefix}_tab_jib" class="auth-tab-btn ${defaultType==='jib'?'active':''}" style="border:1px solid var(--bdr2);border-radius:8px;padding:10px 8px;font-size:0.8rem;">
          🔄 JIB Crane
        </button>
        <button type="button" onclick="switchRfqEquipType('${prefix}','hoist')" id="${prefix}_tab_hoist" class="auth-tab-btn ${defaultType==='hoist'?'active':''}" style="border:1px solid var(--bdr2);border-radius:8px;padding:10px 8px;font-size:0.8rem;">
          ⛓️ Electric Hoist
        </button>
      </div>
      <input type="hidden" id="${prefix}_equipType" value="${defaultType}">
    </div>

    <!-- CONTACT & SITE DETAILS -->
    <div class="rfq-form-grid" style="margin-top:0;margin-bottom:14px;">
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Company Name *</label>
        <input type="text" id="${prefix}_company" class="auth-input" placeholder="e.g. Tata AutoComp / JSW">
      </div>
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Contact Person *</label>
        <input type="text" id="${prefix}_contact" class="auth-input" placeholder="Your Name">
      </div>
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Phone / WhatsApp *</label>
        <input type="tel" id="${prefix}_phone" class="auth-input" placeholder="+91 98XXXXXXXX">
      </div>
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Email Address</label>
        <input type="email" id="${prefix}_email" class="auth-input" placeholder="engineer@company.com">
      </div>
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>Location (Site / City) *</label>
        <input type="text" id="${prefix}_location" class="auth-input" placeholder="e.g. Chakan, Pune">
      </div>
      <div class="auth-form-group" style="margin-bottom:0;">
        <label>State</label>
        <input type="text" id="${prefix}_state" class="auth-input" placeholder="e.g. Maharashtra">
      </div>
    </div>

    <!-- PANEL A: EOT CRANE DETAILS -->
    <div id="${prefix}_panel_eot" style="display:${defaultType==='eot'?'block':'none'};background:var(--s2);border:1px solid var(--bdr);border-radius:10px;padding:14px;margin-bottom:14px;">
      <div style="font-size:0.75rem;font-weight:800;color:var(--blue);text-transform:uppercase;letter-spacing:0.6px;margin-bottom:10px;">
        🏗️ EOT / Gantry Crane Technical Specifications
      </div>
      <div class="rfq-form-grid" style="margin-top:0;gap:10px;">
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>Crane Type</label>
          <select id="${prefix}_eot_subtype" class="auth-select">
            <option value="Single Girder EOT Crane">Single Girder EOT Crane</option>
            <option value="Double Girder EOT Crane">Double Girder EOT Crane</option>
            <option value="Gantry / Goliath Crane">Gantry / Goliath Crane</option>
            <option value="Semi-Gantry Crane">Semi-Gantry Crane</option>
            <option value="Underslung Crane">Underslung Crane</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>1. SWL (Capacity in Tons) *</label>
          <input type="text" id="${prefix}_eot_swl" class="auth-input" placeholder="e.g. 10 Ton">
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
          <select id="${prefix}_eot_struct" class="auth-select">
            <option value="Crane Only">Crane Only</option>
            <option value="Crane with Gantry, Structure, Columns, Bus bar & Rails">Crane + Gantry, Columns, Bus bar &amp; Rails</option>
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
      <div style="font-size:0.72rem;font-weight:700;color:var(--txt3);text-transform:uppercase;margin:12px 0 6px;">Scope of Supply Matrix</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;">
        <div><label style="font-size:0.68rem;color:var(--txt3);">Hoist</label><select id="${prefix}_eot_sc_hoist" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Vendor Scope">Vendor Scope</option><option value="Customer Scope">Customer Scope</option></select></div>
        <div><label style="font-size:0.68rem;color:var(--txt3);">Trolley</label><select id="${prefix}_eot_sc_trolley" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Vendor Scope">Vendor Scope</option><option value="Customer Scope">Customer Scope</option></select></div>
        <div><label style="font-size:0.68rem;color:var(--txt3);">Transportation</label><select id="${prefix}_eot_sc_trans" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Vendor Scope">Vendor Scope</option><option value="Customer Scope">Customer Scope</option></select></div>
        <div><label style="font-size:0.68rem;color:var(--txt3);">Installation</label><select id="${prefix}_eot_sc_inst" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Vendor Scope">Vendor Scope</option><option value="Customer Scope">Customer Scope</option></select></div>
        <div><label style="font-size:0.68rem;color:var(--txt3);">Forklift / Hydra / Unloading</label><select id="${prefix}_eot_sc_hydra" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Customer Scope">Customer Scope</option><option value="Vendor Scope">Vendor Scope</option></select></div>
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
          <select id="${prefix}_jib_rot" class="auth-select">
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
          <label>7. Type of Mounting</label>
          <select id="${prefix}_jib_mount" class="auth-select">
            <option value="Pillar Mounted">Pillar Mounted (Base Plate)</option>
            <option value="Wall Mounted">Wall / Column Mounted</option>
            <option value="Articulating Arm Jib">Articulating Arm Jib</option>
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
      <div style="font-size:0.72rem;font-weight:700;color:var(--txt3);text-transform:uppercase;margin:12px 0 6px;">Scope of Supply Matrix</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;">
        <div><label style="font-size:0.68rem;color:var(--txt3);">Crane</label><select id="${prefix}_jib_sc_crane" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Vendor Scope">Vendor Scope</option><option value="Customer Scope">Customer Scope</option></select></div>
        <div><label style="font-size:0.68rem;color:var(--txt3);">Hoist</label><select id="${prefix}_jib_sc_hoist" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Vendor Scope">Vendor Scope</option><option value="Customer Scope">Customer Scope</option></select></div>
        <div><label style="font-size:0.68rem;color:var(--txt3);">Transportation</label><select id="${prefix}_jib_sc_trans" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Vendor Scope">Vendor Scope</option><option value="Customer Scope">Customer Scope</option></select></div>
        <div><label style="font-size:0.68rem;color:var(--txt3);">Installation</label><select id="${prefix}_jib_sc_inst" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Vendor Scope">Vendor Scope</option><option value="Customer Scope">Customer Scope</option></select></div>
        <div><label style="font-size:0.68rem;color:var(--txt3);">Forklift / Hydra / Unloading</label><select id="${prefix}_jib_sc_hydra" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Customer Scope">Customer Scope</option><option value="Vendor Scope">Vendor Scope</option></select></div>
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
          <label>2. Height of Lift (HOL, m)</label>
          <input type="text" id="${prefix}_hst_hol" class="auth-input" placeholder="e.g. 6 m">
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>3. Hoist Type</label>
          <select id="${prefix}_hst_type" class="auth-select">
            <option value="Electric Wire Rope Hoist">Electric Wire Rope Hoist</option>
            <option value="Electric Chain Hoist">Electric Chain Hoist</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>3b. Preferred Hoist Make</label>
          <select id="${prefix}_hst_make" class="auth-select">
            <option value="Malgudi Make">Malgudi Make</option>
            <option value="Carl Stahl Craftsman Make">Carl Stahl Craftsman Make</option>
            <option value="Quote Both (Malgudi & Carl Stahl Craftsman)">Quote Both (Malgudi &amp; Carl Stahl Craftsman)</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>4. Right/Left Movement (Trolley)</label>
          <select id="${prefix}_hst_trolley" class="auth-select">
            <option value="Power Trolley">Power Trolley (Motorized)</option>
            <option value="Manual Push/Pull">Manual Push / Pull Trolley</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>5. Beam Type</label>
          <select id="${prefix}_hst_beam" class="auth-select">
            <option value="ISMB Beam">ISMB Beam (Specify Flange Width)</option>
            <option value="No ISMB (Other Support Structure)">No ISMB (Other Support Structure)</option>
          </select>
        </div>
        <div class="auth-form-group" style="margin-bottom:0;">
          <label>ISMB Flange Width (mm) / Support Note</label>
          <input type="text" id="${prefix}_hst_beam_mm" class="auth-input" placeholder="e.g. ISMB 250 / 125mm width">
        </div>
      </div>
      <div style="font-size:0.72rem;font-weight:700;color:var(--txt3);text-transform:uppercase;margin:12px 0 6px;">Scope of Supply</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <div><label style="font-size:0.68rem;color:var(--txt3);">Transportation</label><select id="${prefix}_hst_sc_trans" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Customer Scope">In Customer Scope</option><option value="Vendor Scope">In Vendor Scope</option></select></div>
        <div><label style="font-size:0.68rem;color:var(--txt3);">Installation</label><select id="${prefix}_hst_sc_inst" class="auth-select" style="padding:6px 8px;font-size:0.78rem;"><option value="Customer Scope">In Customer Scope</option><option value="Vendor Scope">In Vendor Scope</option></select></div>
      </div>
    </div>

    <div class="auth-form-group" style="margin-bottom:10px;">
      <label>Additional Remarks / Timeline</label>
      <textarea id="${prefix}_remarks" class="auth-textarea" rows="2" placeholder="Any special site conditions, flameproof requirements, or priority timeline"></textarea>
    </div>
    <button type="button" class="auth-btn-submit" onclick="submitEquipmentRfq('${prefix}')">🚀 Submit Technical RFQ &amp; Generate Confirmation</button>
    <div id="${prefix}_feedback" style="margin-top:12px;display:none;"></div>
  `;
}

function switchRfqEquipType(prefix, type) {
  const hidden = document.getElementById(prefix + '_equipType');
  if (hidden) hidden.value = type;
  ['eot', 'jib', 'hoist'].forEach(t => {
    const p = document.getElementById(prefix + '_panel_' + t);
    const b = document.getElementById(prefix + '_tab_' + t);
    if (p) p.style.display = (t === type) ? 'block' : 'none';
    if (b) b.classList.toggle('active', t === type);
  });
}

async function submitEquipmentRfq(prefix) {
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
  const fb = document.getElementById(prefix + '_feedback');

  if (!company || !phone) {
    if (fb) {
      fb.innerHTML = '<div class="auth-err-msg" style="display:block;">⚠️ Please enter Company Name and Phone/WhatsApp number.</div>';
      fb.style.display = 'block';
    }
    return;
  }

  let productType = '';
  let specsSummary = '';
  let scopeSummary = '';
  let waMessage = '';

  if (type === 'eot') {
    productType = getVal('eot_subtype') || 'EOT Crane';
    const swl = getVal('eot_swl') || 'N/A';
    const span = getVal('eot_span') || 'N/A';
    const travel = getVal('eot_travel') || 'N/A';
    const hol = getVal('eot_hol') || 'N/A';
    const duty = getVal('eot_duty');
    const struct = getVal('eot_struct');
    const ctrl = getVal('eot_ctrl');
    const bayMulti = getVal('eot_bay_multi');
    const bayFuture = getVal('eot_bay_future');

    specsSummary = `SWL: ${swl} | Span: ${span} | Travel: ${travel} | HOL: ${hol} | Duty: ${duty} | Control: ${ctrl} | Structure: ${struct}`;
    scopeSummary = `Bay Multi: ${bayMulti}, Future: ${bayFuture} | Scope -> Hoist: ${getVal('eot_sc_hoist')}, Trolley: ${getVal('eot_sc_trolley')}, Trans: ${getVal('eot_sc_trans')}, Inst: ${getVal('eot_sc_inst')}, Hydra/Unloading: ${getVal('eot_sc_hydra')}`;

    waMessage = `*EOT CRANE RFQ - ${company}*
` +
      `1. SWL: ${swl}
2. Span: ${span}
3. Travel Length: ${travel}
4. HOL: ${hol}
` +
      `5. Duty Class: ${duty}
6. Location: ${location} (${state})
` +
      `7. Supply: ${struct}
8. Bay: ${bayMulti} | Future: ${bayFuture}
9. Control: ${ctrl}
` +
      `*Scope:* Hoist(${getVal('eot_sc_hoist')}), Trolley(${getVal('eot_sc_trolley')}), Trans(${getVal('eot_sc_trans')}), Inst(${getVal('eot_sc_inst')}), Hydra(${getVal('eot_sc_hydra')})`;
  } else if (type === 'jib') {
    productType = 'Jib Crane';
    const swl = getVal('jib_swl') || 'N/A';
    const span = getVal('jib_span') || 'N/A';
    const hol = getVal('jib_hol') || 'N/A';
    const angle = getVal('jib_angle');
    const rot = getVal('jib_rot');
    const ctrl = getVal('jib_ctrl');
    const mount = getVal('jib_mount');
    const trolley = getVal('jib_trolley');
    const env = getVal('jib_env');
    const ship = getVal('jib_ship') || location;

    specsSummary = `SWL: ${swl} | Arm Span: ${span} | HOL: ${hol} | Angle: ${angle} (${rot}) | Mount: ${mount} | Trolley: ${trolley} | Control: ${ctrl} | Env: ${env}`;
    scopeSummary = `Ship Loc: ${ship} | Scope -> Crane: ${getVal('jib_sc_crane')}, Hoist: ${getVal('jib_sc_hoist')}, Trans: ${getVal('jib_sc_trans')}, Inst: ${getVal('jib_sc_inst')}, Hydra/Unloading: ${getVal('jib_sc_hydra')}`;

    waMessage = `*JIB CRANE RFQ - ${company}*
` +
      `1. SWL: ${swl}
2. Jib Arm Span: ${span}
3. HOL: ${hol}
4. Angle: ${angle} (${rot})
` +
      `5. Control: ${ctrl}
6. Mounting: ${mount}
7. Hoist: ${trolley}
8. Env: ${env}
9. Ship Loc: ${ship}
` +
      `*Scope:* Crane(${getVal('jib_sc_crane')}), Hoist(${getVal('jib_sc_hoist')}), Trans(${getVal('jib_sc_trans')}), Inst(${getVal('jib_sc_inst')}), Hydra(${getVal('jib_sc_hydra')})`;
  } else {
    productType = getVal('hst_type') || 'Electric Hoist';
    const make = getVal('hst_make') || 'Malgudi Make';
    const swl = getVal('hst_swl') || 'N/A';
    const hol = getVal('hst_hol') || 'N/A';
    const trolley = getVal('hst_trolley');
    const beam = getVal('hst_beam');
    const beamMm = getVal('hst_beam_mm');

    specsSummary = `${productType} (${make}) | SWL: ${swl} | HOL: ${hol} | Trolley: ${trolley} | Beam: ${beam} ${beamMm ? '('+beamMm+')' : ''}`;
    scopeSummary = `Scope -> Trans: ${getVal('hst_sc_trans')}, Inst: ${getVal('hst_sc_inst')}`;

    waMessage = `*HOIST RFQ - ${company}*
` +
      `1. SWL: ${swl}
2. HOL: ${hol}
3. Hoist Type: ${productType} (${make})
` +
      `4. Movement: ${trolley}
5. Beam: ${beam} ${beamMm}
6. Location: ${location}
` +
      `*Scope:* Trans(${getVal('hst_sc_trans')}), Inst(${getVal('hst_sc_inst')})`;
  }

  const fullRemarks = [scopeSummary, userRemarks].filter(Boolean).join(' | ');

  try {
    const payload = {
      'Company Name': company,
      'Contact Person': contact,
      Phone: phone,
      Email: email,
      'Product Type': productType,
      'Capacity / Specs': specsSummary,
      Location: location,
      State: state,
      Date: new Date().toISOString().slice(0, 10),
      'Inquiry Status': 'QUOTATION REQ.',
      'Quotation Date': 'REQ DATE',
      'Lead Source': 'WEBSITE RFQ',
      'Lead Owner': 'SALES TEAM',
      Remarks: fullRemarks
    };

    const res = await fetch(MALGUDI.API + '/rfq', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await res.json();
    const srLabel = result.rfq && result.rfq['Sr no'] ? ('Sr #' + result.rfq['Sr no']) : 'Registered';
    const waUrl = 'https://wa.me/918956947817?text=' + encodeURIComponent(waMessage + '\nContact: ' + contact + ' (' + phone + ')');
    const mailUrl = 'mailto:sales@malgudicranes.com?subject=' + encodeURIComponent('RFQ: ' + productType + ' - ' + company) + '&body=' + encodeURIComponent(waMessage);

    if (fb) {
      fb.innerHTML = `
        <div class="auth-success-msg" style="display:block;line-height:1.6;">
          ✅ <strong>${productType} RFQ Registered [${srLabel}]!</strong><br>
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
  }
}

window.buildTailoredRfqHtml = buildTailoredRfqHtml;
window.switchRfqEquipType = switchRfqEquipType;
window.submitEquipmentRfq = submitEquipmentRfq;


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
