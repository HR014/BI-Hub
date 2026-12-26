const LeadStages = require('../frontend/shared/lead-stages');
/**
 * MALGUDI CRANES BI HUB — Backend Server
 * Node.js + Express · v2.0
 * 
 * Serves static frontend + REST API for dashboard data
 * Reads from Excel files in /data/ folder
 * 
 * Run: node server.js
 * Access: http://localhost:3000
 */

const express  = require('express');
const cors     = require('cors');
const path     = require('path');
const fs       = require('fs');
const http     = require('node:http');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const XLSX     = require('xlsx');
const leadSync = require('./leadSync');
const leadDb   = require('./leadDb');
const notifier = require('./notifier');
const rfqPdf   = require('./rfqPdf');
const { sendPdfAsWord } = require('./pdfToWord');
const reportGen = require('./reportGenerator');
const salesDocs = require('./salesDocs');
const projectsDb = require('./projectsDb');
const hubUsersDb = require('./hubUsersDb');
const localWorkbooks = require('./localWorkbooks');
const hubAuth = require('./hubAuth');
const { getPriceCatalog } = require('./priceCatalog');
require('dotenv').config();

const app  = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;
const hubSessions = new Map();
const sessionDuration = 12 * 60 * 60 * 1000;

function sessionId(req) {
  return /(?:^|;\s*)mg_staff_session=([a-f0-9-]+)(?:;|$)/.exec(req.get('cookie') || '')?.[1];
}

function startHubSession(req, res, username) {
  const now = Date.now();
  for (const [token, session] of hubSessions) if (session.expires <= now) hubSessions.delete(token);
  hubSessions.delete(sessionId(req));
  const token = randomUUID();
  hubSessions.set(token, {username, expires: now + sessionDuration});
  // 'lax' keeps staff signed in when they open a Hub link from email or WhatsApp
  res.cookie('mg_staff_session', token, {httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: sessionDuration});
}

function sessionUser(req) {
  const session = hubSessions.get(sessionId(req));
  return session?.expires > Date.now() ? session.username : null;
}

function userProfile({ pass, ...profile }) {
  return profile;
}

function publicHubUsers() {
  return Object.fromEntries(Object.entries(hubUsersDb.getUsersMap()).map(([key, user]) => [key, userProfile(user)]));
}

function requireHubAdmin(req, res, next) {
  if (sessionUser(req) !== 'admin') return res.status(403).json({message: 'Sign in as the Hub administrator.'});
  next();
}

// ── MIDDLEWARE ──────────────────────────────────────────
app.use(cors(hubAuth.corsOptions));
const loginLimiter = hubAuth.createLoginLimiter();
// Checked before the request body is read, so nobody can send large files without signing in
app.use('/api', hubAuth.createApiGate({
  getHubUser: req => {
    const name = sessionUser(req);
    const users = name ? hubUsersDb.getUsersMap() : {};
    return name && Object.hasOwn(users, name) ? { name, pages: users[name].pages || [] } : null;
  },
  verifyErpToken: hubAuth.createErpVerifier({
    apiBase: process.env.ERP_API_URL || 'http://localhost:8080/api',
    companyCode: process.env.HUB_ERP_COMPANY || 'MCE-CRANES'
  })
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  next();
});
app.use(express.static(path.join(__dirname, '../frontend'), {
  setHeaders: (res, filePath) => {
    if (/\.(html|js|css)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
    }
  }
}));  // serve frontend

// ── PATHS ───────────────────────────────────────────────
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// ── HELPERS ─────────────────────────────────────────────
function readExcel(filename, sheetName) {
  const fp = path.join(DATA_DIR, filename);
  if (!fs.existsSync(fp)) return null;
  const wb = XLSX.readFile(fp);
  
  let ws = null;
  if (sheetName) {
    // Try exact match
    ws = wb.Sheets[sheetName];
    // If not found, try fuzzy match (lowercase, no spaces)
    if (!ws) {
      const target = sheetName.toLowerCase().replace(/[\s-]/g, '');
      const actualName = wb.SheetNames.find(n => n.toLowerCase().replace(/[\s-]/g, '') === target);
      if (actualName) ws = wb.Sheets[actualName];
    }
  }
  
  // Fallback to first sheet if no specific sheet requested or found
  if (!ws && !sheetName) ws = wb.Sheets[wb.SheetNames[0]];
  
  if (!ws) return null;
  return XLSX.utils.sheet_to_json(ws, { defval: '' });
}

function readJSON(filename) {
  const fp = path.join(DATA_DIR, filename);
  if (!fs.existsSync(fp)) return null;
  return JSON.parse(fs.readFileSync(fp, 'utf8'));
}

function getCurrentFY() {
  const now = new Date();
  const year = now.getFullYear();
  // April (month 3 in JS) is the start of the FY in India
  return (now.getMonth() >= 3) ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}

function getPreviousFY(fy) {
  if (!fy || !fy.includes('-')) return null;
  const parts = fy.split('-');
  const s = parseInt(parts[0]);
  const e = parseInt(parts[1]);
  return (isNaN(s) || isNaN(e)) ? null : `${s - 1}-${e - 1}`;
}

function cleanHeader(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function normalizeDate(value) {
  if (value instanceof Date && !isNaN(value)) return value.toISOString().slice(0, 10);

  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  if (/^\d+(\.\d+)?$/.test(raw)) {
    const parsed = XLSX.SSF.parse_date_code(Number(raw));
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }

  const m = raw.match(/^(\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\d{2,4})$/);
  if (m) {
    const months = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
    const month = months[m[2].slice(0, 3).toLowerCase()];
    const year = Number(m[3].length === 2 ? `20${m[3]}` : m[3]);
    if (month !== undefined) {
      const dt = new Date(Date.UTC(year, month, Number(m[1])));
      return dt.toISOString().slice(0, 10);
    }
  }

  const dt = new Date(raw);
  return isNaN(dt) ? raw : dt.toISOString().slice(0, 10);
}

function normalizeLeadRow(row) {
  const compact = {};
  Object.entries(row).forEach(([key, value]) => {
    if (!key.startsWith('__EMPTY')) compact[cleanHeader(key).toLowerCase()] = value;
  });

  const pick = (...keys) => {
    for (const key of keys) {
      const value = compact[cleanHeader(key).toLowerCase()];
      if (value !== undefined && value !== null && String(value).trim() !== '') return value;
    }
    return '';
  };

  return {
    Sr: pick('Sr', 'Sr no', 'Sr No', 'SR NO', 'S.No', 'S No', 'Serial No'),
    Date: normalizeDate(pick('Date', 'Lead Date', 'Inquiry Date')),
    'Company Name': pick('Company Name', 'Company', 'Customer Name', 'Client Name'),
    Location: pick('Location', 'City', 'Place'),
    State: pick('State', 'States', 'Others', 'STATE'),
    'Product Type': pick('Product Type', 'Product', 'Product/Service'),
    'Capacity / Specs': pick('Capacity / Specs', 'Capacity', 'Specs', 'Requirement'),
    Phone: pick('Phone', 'Mobile', 'Contact No', 'Contact Number'),
    Email: pick('Email', 'Mail'),
    'Inquiry Status': pick('Inquiry Status', 'Status', 'Lead Status'),
    'Contact Person': pick('Contact Person', 'Contact', 'Person'),
    'Lead Source': pick('Lead Source', 'Source', 'Channel'),
    'Lead Owner': pick('Lead Owner', 'Owner', 'Sales Person', 'Salesperson'),
    'Quotation No': pick('Quotation No', 'Quote No', 'Quotation Number'),
    'Quotation Date': normalizeDate(pick('Quotation Date', 'Quote Date')),
    'PO Date': normalizeDate(pick('PO Date', 'PO DATE', 'PO DAT', 'Purchase Order Date', 'Order Date')),
    'Order Value': pick('Order Value', 'Expected Order Value', 'Value', 'Amount'),
    'Expected Order Value': pick('Expected Order Value', 'Order Value', 'Value', 'Amount'),
    'Quotation Status': pick('Quotation Status', 'Quote Status'),
    'Order Loss Analysis': pick('Order Loss Analysis', 'Order loss Analysis', 'Loss Analysis', 'Order Loss', 'Order Analysis'),
    Remarks: pick('Remarks', 'Remark', 'Notes')
  };
}

function filterLeads(data, query) {
  const { state, product, owner, source: qSource, status, from, to } = query;
  let filtered = [...data];
  if (state)    filtered = filtered.filter(r => r['State'] === state);
  if (product)  filtered = filtered.filter(r => r['Product Type'] === product);
  if (owner)    filtered = filtered.filter(r => r['Lead Owner'] === owner);
  if (qSource)  filtered = filtered.filter(r => r['Lead Source'] === qSource);
  if (status)   filtered = filtered.filter(r => r['Inquiry Status'] === status);
  if (from)     filtered = filtered.filter(r => r['Date'] >= from);
  if (to)       filtered = filtered.filter(r => r['Date'] <= to);
  return filtered;
}

function readLeadTracker(sheetName) {
  const fp = path.join(DATA_DIR, 'Lead Tracker.xlsx');
  if (!fs.existsSync(fp)) {
    const fallback = readExcel('leads.xlsx', null);
    return (fallback || []).map(normalizeLeadRow).filter(row => row.Sr || row.Date || row['Company Name']);
  }

  const wb = XLSX.readFile(fp);
  
  if (sheetName === 'all') {
    let combined = [];
    wb.SheetNames.forEach(name => {
      // Match sheet names like 2024-2025, 25-26, or "Lead Tracker"
      const isFY = /^\d{2,4}-\d{2,4}$/.test(name.trim());
      const isMain = name.trim().toLowerCase() === 'lead tracker';
      if (isFY || isMain) {
        const ws = wb.Sheets[name];
        const data = XLSX.utils.sheet_to_json(ws, { defval: '' })
          .map(normalizeLeadRow)
          .filter(row => row.Sr || row.Date || row['Company Name']);
        combined = combined.concat(data);
      }
    });
    return combined;
  }

  // Single sheet logic
  const data = readExcel('Lead Tracker.xlsx', sheetName) || 
               readExcel('Lead Tracker.xlsx', 'Lead Tracker') || 
               readExcel('Lead Tracker.xlsx', null) || 
               readExcel('leads.xlsx', null);

  return (data || [])
    .map(normalizeLeadRow)
    .filter(row => row.Sr || row.Date || row['Company Name']);
}

app.get('/api/sheet-csv', async (req, res) => {
  try {
    const rawUrl = String(req.query.url || '');
    const url = new URL(rawUrl);
    if (url.hostname !== 'docs.google.com' || !url.pathname.includes('/spreadsheets/')) {
      return res.status(400).send('Invalid Google Sheets URL');
    }

    const upstream = await fetch(rawUrl, { redirect: 'follow' });
    if (!upstream.ok) return res.status(upstream.status).send(`Sheet fetch failed: ${upstream.statusText}`);

    const csv = await upstream.text();
    res.type('text/csv').send(csv);
  } catch (err) {
    res.status(500).send(`Sheet proxy error: ${err.message}`);
  }
});

// ── API: EMAIL OTP VERIFICATION (FREE VIA HOSTINGER SMTP) ─
function findStaffLogin(typed) {
  const wanted = String(typed || '').trim().toLowerCase();
  const users = Object.entries(hubUsersDb.getUsersMap()).filter(([, user]) => user.email);
  const byName = users.filter(([name]) => name.toLowerCase() === wanted);
  const found = byName.length ? byName : users.filter(([, user]) => user.email.toLowerCase() === wanted);
  return wanted && found.length === 1 ? { username: found[0][0], user: found[0][1] } : null;
}

app.post('/api/auth/send-otp', async (req, res) => {
  try {
    // Accepts a staff username or email; codes are only sent to staff
    const match = findStaffLogin(req.body.email);
    if (!match) return res.status(400).json({ error: 'Enter a valid staff username or email.' });
    await notifier.sendOtpEmail(match.user.email);
    res.json({ success: true, sent: true, email: match.user.email.replace(/^(.{2}).*(@.*)$/, '$1***$2') });
  } catch (err) {
    console.error('[API] Send OTP error:', err);
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/verify-otp', (req, res) => {
  const match = findStaffLogin(req.body.email);
  const result = match ? notifier.verifyOtp(match.user.email, req.body.otp) : { verified: false, error: 'Invalid OTP code' };
  if (!result.verified) return res.status(400).json({ success: false, ...result });
  startHubSession(req, res, match.username);
  res.json({ success: true, verified: true, username: match.username, user: userProfile(match.user) });
});

// ── API: PAST COMPANY LOOKUP (AUTOCOMPLETE FOR RFQ FORM) ─
app.get('/api/leads/company-lookup', (req, res) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (q.length < 2) return res.json({ matches: [] });
    const all = leadDb.getLeads('all');
    const grouped = new Map();
    for (const l of all) {
      const name = String(l['Company Name'] || '').trim();
      if (!name || !name.toLowerCase().includes(q)) continue;
      const key = name.toLowerCase();
      if (!grouped.has(key)) {
        grouped.set(key, {
          companyName: name,
          contactPerson: l['Contact Person'] || '',
          phone: l.Phone || '',
          email: l.Email || '',
          location: l.Location || '',
          state: l.State || '',
          leadOwner: l['Lead Owner'] || '',
          totalLeads: 0,
          winCount: 0,
          lastDate: l.Date || '',
          lastStatus: l['Inquiry Status'] || ''
        });
      }
      const g = grouped.get(key);
      g.totalLeads += 1;
      if (/\bwin\b|\bwon\b/i.test(String(l['Inquiry Status'] || ''))) g.winCount += 1;
      if (!g.contactPerson && l['Contact Person']) g.contactPerson = l['Contact Person'];
      if (!g.phone && l.Phone) g.phone = l.Phone;
      if (!g.email && l.Email) g.email = l.Email;
      if (!g.location && l.Location) g.location = l.Location;
      if (!g.state && l.State) g.state = l.State;
      if (l.Date && l.Date >= g.lastDate) {
        g.lastDate = l.Date;
        g.lastStatus = l['Inquiry Status'] || g.lastStatus;
      }
    }
    const matches = [...grouped.values()]
      .sort((a, b) => b.totalLeads - a.totalLeads)
      .slice(0, 8);
    res.json({ matches });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: LEADS (JSON DB) ──────────────────────────────────
// Reads from lead_tracker_db.json (imported read-only from Excel, never mutating original Excel)
app.get('/api/leads', (req, res) => {
  const { year, limit = 10000 } = req.query;
  const activeYear = year || getCurrentFY();
  let dataSource = 'json_db';

  console.log(`[API] Fetching leads from JSON DB for FY: ${activeYear}`);
  let data = leadDb.getLeads(activeYear);

  if (!data || !data.length) {
    console.warn(`[API] No data found in JSON DB for ${activeYear}. Falling back to sample JSON.`);
    data = readJSON('leads.json');
    dataSource = 'sample';
  }

  if (!data) return res.status(404).json({ error: 'No leads data found.' });

  data = filterLeads(data, req.query);

  let yoy = null;
  if (activeYear !== 'all') {
    const prevYear = getPreviousFY(activeYear);
    const prevDataRaw = leadDb.getLeads(prevYear);
    if (prevDataRaw && prevDataRaw.length > 0) {
      const prevData = filterLeads(prevDataRaw, req.query);
      if (prevData.length > 0) {
        yoy = {
          previousTotal: prevData.length,
          growth: ((data.length - prevData.length) / prevData.length) * 100
        };
      }
    }
  }

  res.json({
    total: data.length,
    data: data.slice(0, parseInt(limit)),
    source: dataSource,
    yoy,
    stagedCount: 0,
    excelLocked: false
  });
});

// ── API: ERP INTEGRATION FEED ─────────────────────────────
// Clean JSON endpoint for external ERP systems to fetch leads + quotation files + order values
app.get('/api/erp/leads', (req, res) => {
  const { year = 'all', status } = req.query;
  let leads = leadDb.getLeads(year);
  if (status) {
    const st = status.toLowerCase();
    leads = leads.filter(l =>
      (l['Inquiry Status'] || '').toLowerCase().includes(st) ||
      (l['Quotation Status'] || '').toLowerCase().includes(st)
    );
  }
  const host = `${req.protocol}://${req.get('host')}`;
  res.json({
    count: leads.length,
    generatedAt: new Date().toISOString(),
    leads: leads.map(l => ({
      id: l.id,
      fy: l.FY,
      sr: l.Sr,
      date: l.Date,
      companyName: l['Company Name'],
      location: l.Location,
      state: l.State,
      productType: l['Product Type'],
      capacitySpecs: l['Capacity / Specs'],
      contactPerson: l['Contact Person'],
      phone: l.Phone,
      email: l.Email,
      leadOwner: l['Lead Owner'],
      leadSource: l['Lead Source'],
      status: l['Inquiry Status'] || l['Quotation Status'] || '',
      quotationNo: l['Quotation No'] || '',
      quotationDate: l['Quotation Date'] || '',
      quotationSharedValue: Number(l['Quotation Shared Value'] || l['Expected Order Value'] || 0),
      orderValue: Number(l['Order Value'] || 0),
      poDate: l['PO Date'] || '',
      quotationFileName: l['Quotation File Name'] || '',
      quotationFileUrl: l['Quotation File'] ? `${host}/api/leads/${encodeURIComponent(l.id)}/quotation-file` : null,
      remarks: l.Remarks || '',
      updatedAt: l.updatedAt || null
    }))
  });
});

// ── API: ERP COMPANY REGISTRATION & BRIDGE ───────────────
const ERP_CONFIG_PATH = path.join(__dirname, 'data', 'erp_config.json');
const ERP_API_BASE = process.env.ERP_API_URL || 'http://localhost:8080/api';

function readErpConfig() {
  try {
    if (fs.existsSync(ERP_CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(ERP_CONFIG_PATH, 'utf8'));
    }
  } catch {}
  return { defaultCompanyCode: 'MCE-CRANES', registeredCompanies: [] };
}

function writeErpConfig(cfg) {
  fs.mkdirSync(path.dirname(ERP_CONFIG_PATH), { recursive: true });
  fs.writeFileSync(ERP_CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

app.get('/api/demo/open', async (req, res) => {
  const hostName = String(req.get('host') || '127.0.0.1').split(':')[0] || '127.0.0.1';
  const demoUrl = `http://${hostName}:4310/login.html`;
  const isUp = (port, pathName) => new Promise((resolve) => {
    const r = http.get(`http://127.0.0.1:${port}${pathName}`, (resp) => { resp.resume(); resolve(resp.statusCode < 500); });
    r.on('error', () => resolve(false));
    r.setTimeout(500, () => { r.destroy(); resolve(false); });
  });
  const erpDemoScript = path.join(__dirname, '..', '..', 'erp-system', 'docs', 'demo', 'run-demo.js');
  if (fs.existsSync(erpDemoScript) && !(await isUp(4311, '/api/hello'))) {
    const erpChild = spawn(process.execPath, [erpDemoScript], {
      cwd: path.join(__dirname, '..', '..', 'erp-system'),
      env: { ...process.env, DEMO_PORT: '4311' },
      detached: true,
      stdio: 'ignore'
    });
    erpChild.unref();
  }
  if (!(await isUp(4310, '/api/health'))) {
    const demoScript = path.join(__dirname, '..', 'docs', 'demo', 'run-demo.js');
    if (fs.existsSync(demoScript)) {
      const child = spawn(process.execPath, [demoScript], {
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, DEMO_PORT: '4310' },
        detached: true,
        stdio: 'ignore'
      });
      child.unref();
      for (let i = 0; i < 16; i++) {
        await new Promise((r) => setTimeout(r, 200));
        if (await isUp(4310, '/api/health')) break;
      }
    }
  }
  res.redirect(demoUrl);
});

app.get('/api/erp/open', (req, res) => {
  const config = readErpConfig();
  const launch = new URL(req.originalUrl, 'http://localhost');
  const erp = new URL('http://' + req.get('host'));
  erp.port = '5173';
  erp.search = launch.search;
  if (!erp.searchParams.get('companyCode')) {
    erp.searchParams.set('companyCode', config.defaultCompanyCode || 'MCE-CRANES');
  }
  res.set('Cache-Control', 'no-store');
  res.redirect(erp.href);
});

app.get('/api/erp/status', async (req, res) => {
  const cfg = readErpConfig();
  let erpOnline = false;
  let companies = [];
  try {
    const resp = await fetch(`${ERP_API_BASE}/companies/active`);
    if (resp.ok) {
      companies = await resp.json();
      erpOnline = true;
    }
  } catch {}
  res.json({
    success: true,
    erpOnline,
    defaultCompanyCode: cfg.defaultCompanyCode || 'MCE-CRANES',
    registeredCompanies: cfg.registeredCompanies || [],
    erpCompanies: companies
  });
});

app.post('/api/erp/register-company', async (req, res) => {
  try {
    const { code, name, city, adminName, adminLoginId, adminEmail, adminPassword } = req.body || {};
    if (!code || !name || !adminLoginId || !adminPassword) {
      return res.status(400).json({
        success: false,
        message: 'Company Code, Company Name, Admin Login ID, and Admin Password are required.'
      });
    }
    const resp = await fetch(`${ERP_API_BASE}/companies/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        city: String(city || '').trim(),
        adminName: String(adminName || '').trim(),
        adminLoginId: String(adminLoginId).trim(),
        adminEmail: String(adminEmail || '').trim(),
        adminPassword: String(adminPassword)
      })
    });
    const data = await resp.json();
    if (!resp.ok || !data.success) {
      return res.status(resp.status || 400).json(data);
    }

    const cfg = readErpConfig();
    const cleanCode = data.company?.code || String(code).trim().toUpperCase();
    const list = Array.isArray(cfg.registeredCompanies) ? cfg.registeredCompanies : [];
    if (!list.some(c => c.code === cleanCode)) {
      list.push({
        code: cleanCode,
        name: data.company?.name || String(name).trim(),
        city: data.company?.city || String(city || '').trim(),
        registeredAt: new Date().toISOString()
      });
    }
    cfg.defaultCompanyCode = cleanCode;
    cfg.registeredCompanies = list;
    writeErpConfig(cfg);

    res.json({
      success: true,
      message: data.message,
      company: data.company,
      active: data.active,
      launchParams: `?companyCode=${encodeURIComponent(cleanCode)}&loginId=${encodeURIComponent(String(adminLoginId).trim())}`
    });
  } catch (err) {
    res.status(502).json({
      success: false,
      message: 'Could not reach ERP backend on port 8080: ' + err.message
    });
  }
});

// ── API: PROJECTS & EXECUTION ACTIVITIES ─────────────────
function workflowActor(req, res, next) {
  const name = sessionUser(req);
  if (!name) return res.status(401).json({ message: 'Sign in again to open the project workflow.' });
  const users = hubUsersDb.getUsersMap();
  const user = typeof name === 'string' && Object.hasOwn(users, name) ? users[name] : null;
  if (!user || !Array.isArray(user.pages) || !user.pages.some(page => page === 'projects' || page === 'design')) {
    return res.status(403).json({ message: 'Projects or Design access required.' });
  }
  req.workflowActor = { name, pages: user.pages, admin: name === 'admin' };
  next();
}

app.get('/api/project-workflow', workflowActor, (req, res) => {
  try {
    res.json({ projects: projectsDb.listWorkflowProjects(req.workflowActor) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

function projectsActor(req, res, next) {
  if (!req.workflowActor.pages.includes('projects')) return res.status(403).json({ message: 'Projects access required.' });
  next();
}

app.get('/api/project-planning', workflowActor, projectsActor, (req, res) => {
  res.json({ rows: localWorkbooks.readPlanning(), fields: localWorkbooks.fields, dates: [...localWorkbooks.dates] });
});

app.post('/api/project-planning/import', workflowActor, projectsActor, (req, res) => {
  try {
    const data = String(req.body?.data || '').match(/^data:[^;]*;base64,([A-Za-z0-9+/=]+)$/);
    const buffer = data && Buffer.from(data[1],'base64');
    if (!buffer?.length || buffer.length > 15 * 1024 * 1024) return res.status(400).json({ message: 'Choose an Excel workbook under 15 MB.' });
    res.json(localWorkbooks.importPlanning(buffer));
  } catch (err) {
    res.status(400).json({message:err.message});
  }
});

app.post('/api/project-planning/bulk', workflowActor, projectsActor, (req, res) => {
  try {
    const {ids,action,changes} = req.body || {};
    res.json({count:localWorkbooks.changePlanningRows(ids,action,changes)});
  } catch (err) { res.status(400).json({message:err.message}); }
});

app.patch('/api/project-planning/:id', workflowActor, projectsActor, (req, res) => {
  const row = localWorkbooks.updatePlanning(req.params.id, req.body || {});
  if (!row) return res.status(404).json({message:'Planning row not found.'});
  res.json({row});
});

app.post('/api/project-workflow/:id', workflowActor, (req, res) => {
  try {
    const project = projectsDb.saveWorkflowAction(req.params.id, req.body || {}, req.workflowActor);
    if (!project) return res.status(404).json({ message: 'Project not found.' });
    res.json({ project });
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
});

app.get('/api/project-workflow/:id/files/:fileId', workflowActor, (req, res) => {
  const file = projectsDb.workflowFile(req.params.id, req.params.fileId, req.workflowActor);
  if (!file) return res.status(404).json({ message: 'Attachment not found.' });
  res.download(file.path, file.name);
});

function findLinkedProjectPo(project, orders) {
  if (project.poDocId) {
    const linked = orders.filter(order => order.id === project.poDocId);
    if (linked.length === 1) return linked[0];
  }
  if (!project.poNo) return null;
  const matches = orders.filter(order =>
    String(order.docNo || '').trim().toUpperCase() === String(project.poNo || '').trim().toUpperCase()
    && String(order.customer || '').trim().toUpperCase() === String(project.clientName || '').trim().toUpperCase()
  );
  return matches.length === 1 ? matches[0] : null;
}

function projectItemsForUser(username) {
  const canSeeValues = Boolean(username && hubUsersDb.getUsersMap()[username]?.pages?.includes('projects'));
  const items = projectsDb.listProjects(canSeeValues);
  const orders = salesDocs.loadSalesDocs().filter(doc => doc.docType === 'PO');
  for (const item of items) {
    const order = findLinkedProjectPo(item, orders);
    if (order) {
      item.poDate = String(order.date || order.docDate || '').slice(0, 10);
      if (item.expectedDeliverySource === 'AUTO' && item.poDate) {
        item.expectedDelivery = projectsDb.calculateDispatchDate(item.poDate);
      }
    }
    if (canSeeValues) {
      item.orderDescription = order ? order.product : item.projectName;
      item.projectValueInr = item.recordedValueInr ?? (order ? Number(order.basicValue) || null : null);
    }
  }
  return items;
}

app.get('/api/projects', (req, res) => {
  try {
    const items = projectItemsForUser(sessionUser(req));
    res.json({ success: true, count: items.length, items });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/projects', (req, res) => {
  try {
    const payload = {...req.body};
    const orders = salesDocs.loadSalesDocs().filter(doc => doc.docType === 'PO');
    const linkedPo = findLinkedProjectPo(payload, orders);
    payload.poDate = linkedPo ? String(linkedPo.date || linkedPo.docDate || '').slice(0, 10) : '';
    if (!hubUsersDb.getUsersMap()[sessionUser(req)]?.pages?.includes('projects')) delete payload.projectValueInr;
    const result = projectsDb.createProject(payload);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
});

app.put('/api/projects/:id', (req, res) => {
  try {
    const payload = {...req.body};
    const existing = projectsDb.listProjects(false).find(project => project.id === req.params.id);
    const orders = salesDocs.loadSalesDocs().filter(doc => doc.docType === 'PO');
    const linkedPo = existing && findLinkedProjectPo(existing, orders);
    payload.poDate = linkedPo
      ? String(linkedPo.date || linkedPo.docDate || '').slice(0, 10)
      : existing?.poDate || '';
    if (!hubUsersDb.getUsersMap()[sessionUser(req)]?.pages?.includes('projects')) delete payload.projectValueInr;
    const updated = projectsDb.updateProject(req.params.id, payload);
    if (!updated) return res.status(404).json({ success: false, message: 'Project not found' });
    res.json({ success: true, project: updated });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
});

app.delete('/api/projects/:id', (req, res) => {
  try {
    const user = sessionUser(req);
    const profile = user && hubUsersDb.getUsersMap()[user];
    const ok = projectsDb.deleteProject(req.params.id, profile?.pages?.includes('projects'));
    if (!ok) return res.status(404).json({ success: false, message: 'Project not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
});

app.post('/api/reports/projects', async (req, res) => {
  try {
    const body = req.body || {};
    const format = String(req.query.format || body.format || 'pdf').toLowerCase();
    if (!['pdf', 'word', 'doc', 'docx'].includes(format)) {
      return res.status(400).json({ message: 'Choose PDF or Word format.' });
    }
    if (!Array.isArray(body.projectIds) || body.projectIds.length > 5000) {
      return res.status(400).json({ message: 'Select projects from the current tracker results.' });
    }
    const projectIds = new Set(body.projectIds.filter(id => typeof id === 'string').map(id => id.trim()).filter(Boolean));
    if (!projectIds.size) return res.status(400).json({ message: 'No projects were selected for this report.' });

    const projects = projectItemsForUser(sessionUser(req)).filter(project => projectIds.has(String(project.id)));
    if (!projects.length) return res.status(404).json({ message: 'The selected projects could not be found.' });

    const options = {
      projects,
      filterSummary: String(body.filterSummary || 'Current tracker filters').slice(0, 500),
      includeData: body.includeData === true
    };
    const dateTag = new Date().toISOString().slice(0, 10);
    if (['word', 'doc', 'docx'].includes(format)) {
      const html = reportGen.renderProjectReportWordHtml(options);
      res.setHeader('Content-Type', 'application/msword; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="Malgudi_Project_Report_${dateTag}.doc"`);
      return res.send(Buffer.from('\uFEFF' + html, 'utf8'));
    }

    const pdf = await reportGen.renderProjectReportPdfBuffer(options);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Malgudi_Project_Report_${dateTag}.pdf"`);
    res.send(pdf);
  } catch (err) {
    console.error('[API] Error generating Project Report:', err);
    res.status(500).json({ message: err.message || 'The project report could not be generated.' });
  }
});

app.post('/api/projects/:id/activities', (req, res) => {
  try {
    const project = projectsDb.addActivity(req.params.id, req.body || {});
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
    res.json({ success: true, project });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/projects/:id/activities/:actId', (req, res) => {
  try {
    const project = projectsDb.updateActivity(req.params.id, req.params.actId, req.body || {});
    if (!project) return res.status(404).json({ success: false, message: 'Project or activity not found' });
    res.json({ success: true, project });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/projects/:id/activities/:actId', (req, res) => {
  try {
    const project = projectsDb.deleteActivity(req.params.id, req.params.actId);
    if (!project) return res.status(404).json({ success: false, message: 'Project or activity not found' });
    res.json({ success: true, project });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/projects/:id/attachment', (req, res) => {
  try {
    const profile = hubUsersDb.getUsersMap()[sessionUser(req)];
    if (!profile?.pages?.some(page => page === 'projects' || page === 'sales')) {
      return res.status(403).json({success:false,message:'Sign in to Projects or Sales to attach a project file.'});
    }
    const { fileName, base64 } = req.body || {};
    if (!base64) return res.status(400).json({ success: false, message: 'File data required' });
    const project = projectsDb.attachProjectFile(req.params.id, fileName, base64);
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
    res.json({ success: true, project });
  } catch (err) {
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
});

app.get('/api/projects/:id/attachment', (req, res) => {
  const profile = hubUsersDb.getUsersMap()[sessionUser(req)];
  if (!profile?.pages?.some(page => page === 'projects' || page === 'sales')) {
    return res.status(403).json({ message:'Sign in to Projects or Sales to open a project file.' });
  }
  const info = projectsDb.getProjectAttachmentPath(req.params.id);
  if (!info) return res.status(404).json({ error: 'Attachment not found' });
  if (/\.(pdf|png|jpe?g|webp)$/i.test(info.name)) res.sendFile(info.path);
  else res.download(info.path, info.name);
});

// ── API: HUB STAFF USERS & ADMIN MANAGEMENT ──────────────
const { saveGeneratedQuotation } = require('./quotationFiles');
const { estimateJibCost } = require('./jibCostEstimate');
const QUOT_FOLDERS_CFG = path.join(__dirname, 'data', 'quotation_folders_config.json');
function getCurrentFyLabel(dt = new Date()) {
  const y = dt.getFullYear();
  const m = dt.getMonth() + 1;
  return m >= 4 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

function resolveYearQuotationDir(baseDir) {
  const clean = String(baseDir || '').trim();
  if (!clean) return clean;
  if (/20\d{2}\s*-\s*(?:20)?\d{2}/i.test(path.basename(clean))) return clean;
  return path.join(clean, getCurrentFyLabel());
}

function readQuotationFoldersConfig() {
  const defaults = {
    salesQuotationDir: path.join(__dirname, 'data', 'quotations'),
    serviceQuotationDir: path.join(__dirname, 'data', 'service_quotations')
  };
  try {
    if (fs.existsSync(QUOT_FOLDERS_CFG)) {
      const saved = JSON.parse(fs.readFileSync(QUOT_FOLDERS_CFG, 'utf8'));
      return {
        salesQuotationDir: String(saved.salesQuotationDir || defaults.salesQuotationDir).trim(),
        serviceQuotationDir: String(saved.serviceQuotationDir || defaults.serviceQuotationDir).trim()
      };
    }
  } catch {}
  return defaults;
}

leadDb.setExtraQuotationDirs(() => {
  const cfg = readQuotationFoldersConfig();
  return [cfg.salesQuotationDir, cfg.serviceQuotationDir].flatMap(d => [resolveYearQuotationDir(d), d]);
});

function countPdfFiles(dirPath) {
  try {
    if (!dirPath || !fs.existsSync(dirPath)) return 0;
    return fs.readdirSync(dirPath).filter(f => /\.pdf$/i.test(f)).length;
  } catch { return 0; }
}

app.get('/api/admin/quotation-folders/list', (req, res) => {
  try {
    const cfg = readQuotationFoldersConfig();
    const isService = String(req.query.category || '').toUpperCase() === 'SERVICE';
    const baseDir = isService ? cfg.serviceQuotationDir : cfg.salesQuotationDir;
    const yrDir = resolveYearQuotationDir(baseDir);
    const dirs = yrDir !== baseDir ? [yrDir, baseDir] : [baseDir];
    const seen = new Set();
    const files = [];
    for (const d of dirs) {
      if (!d || !fs.existsSync(d)) continue;
      for (const name of fs.readdirSync(d)) {
        if (!/\.pdf$/i.test(name) || seen.has(name.toLowerCase())) continue;
        seen.add(name.toLowerCase());
        const base = name.replace(/\.pdf$/i, '').trim();
        const mSeq = base.match(/^(\d+)(?:-R(\d+))?/i);
        const parts = base.split('-');
        files.push({
          fileName: name,
          dir: d,
          quoteNumber: base,
          seq: mSeq ? Number(mSeq[1]) : null,
          rev: mSeq && mSeq[2] ? Number(mSeq[2]) : 0,
          customerName: (parts[1] || '').trim()
        });
      }
    }
    res.json({ success: true, dir: dirs[0], count: files.length, files });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

async function parseQuotationPdfBuffer(buf, fileName) {
  let text = '';
  try {
    const { PDFParse } = require('pdf-parse');
    const parser = new PDFParse({ data: buf });
    const parsedPdf = await parser.getText();
    text = (parsedPdf && parsedPdf.text) ? parsedPdf.text : '';
  } catch {}
  const base = String(fileName || '').replace(/\.pdf$/i, '').trim();
  const parts = base.split('-');
  const toNum = (s) => {
    const n = Number(String(s || '').replace(/[^\d.]/g, ''));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const grandMatch = text.match(/GRAND\s+TOTAL\s*(?:\([^)]*\))?[:\s₹Rs.]*([\d,]+(?:\.\d{1,2})?)/i) ||
    text.match(/TOTAL\s*\(Incl\.?\s*GST\)[:\s₹Rs.]*([\d,]+(?:\.\d{1,2})?)/i);
  const basicExplicitMatch = text.match(/(?:COMBINED\s+PROJECT\s+COST|PROJECT\s+COST\s*\(Basic\s+Ex-Works\)|Basic\s+(?:Ex-Works|Project\s+Cost)|Total\s+Basic\s+(?:Cost|Price|Amount)|Sub\s*-?\s*Total)[^\d\r\n]{0,35}(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  let projectCostSum = 0;
  const projectCostMatches = [...text.matchAll(/(?<!COMBINED\s)(?<!BASIC\s)PROJECT\s+COST[^\d\r\n]{0,30}(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)/gi)];
  for (const m of projectCostMatches) {
    const val = toNum(m[1]);
    if (val >= 1000) projectCostSum += val;
  }
  const fallbackTotalMatch = text.match(/(?:TOTAL\s+(?:PRICE|AMOUNT|VALUE)|NET\s+PAYABLE)[^\d\r\n]{0,30}(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  const explicitBasic = toNum(basicExplicitMatch?.[1]);
  const extractedBasic = explicitBasic || (projectCostSum > 0 ? Math.round(projectCostSum * 100) / 100 : 0) || toNum(fallbackTotalMatch?.[1]);
  const grandTotal = toNum(grandMatch?.[1]) || (extractedBasic ? Math.round(extractedBasic * 1.18) : 0);
  const basicTotal = extractedBasic || (grandTotal ? Math.round((grandTotal / 1.18) * 100) / 100 : 0);
  const isSoftwareGenerated = /COMBINED\s+PROJECT\s+COST|TOTAL\s*\(Incl\.?\s*GST\)|Generated\s+via\s+Malgudi|ANNEXURE\s*[–-]\s*1\.\d+\s*:\s*TECHNICAL\s+SPECIFICATIONS|SCOPE\s*&\s*COMMERCIAL\s+PRICE\s+SCHEDULE/i.test(text);
  const dMatch = base.match(/(\d{1,2})[-/]([A-Za-z]{3})[-/](\d{2,4})/);
  const months = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
  const quoteDate = dMatch && months[dMatch[2].toLowerCase()]
    ? `${dMatch[3].length === 2 ? '20' + dMatch[3] : dMatch[3]}-${months[dMatch[2].toLowerCase()]}-${dMatch[1].padStart(2, '0')}`
    : new Date().toISOString().slice(0, 10);

  const toBlockMatch = text.match(/\bTo,\s*\r?\n\s*([^\r\n]+)\r?\n\s*([^\r\n]+)/i);
  const custAttrMatch = text.match(/Name of the Customer\.?\s*([^\r\n]+)/i);
  let customerName = (toBlockMatch?.[1] || '').trim() || (parts[1] || 'CUSTOMER').trim();
  let customerLocation = (toBlockMatch?.[2] || '').trim();
  if (/^(Kind|Email|Enquiry|Sub|Dear|Plot|Village|Tal|MIDC)/i.test(customerLocation)) {
    const cityLine = text.match(/\bTo,\s*\r?\n\s*[^\r\n]+\r?\n\s*[^\r\n]+\r?\n\s*([^\r\n]+)/i);
    if (cityLine && !/^(Kind|Email|Enquiry|Sub|Dear|Contact)/i.test(cityLine[1].trim())) {
      customerLocation = cityLine[1].trim();
    } else if (/^(Kind|Email|Enquiry|Sub|Dear)/i.test(customerLocation)) {
      customerLocation = '';
    }
  }
  if (!customerLocation && custAttrMatch?.[1]) {
    const idx = custAttrMatch[1].indexOf(',');
    if (idx > 0) customerLocation = custAttrMatch[1].slice(idx + 1).trim();
  }
  const contactMatch = text.match(/Kind\s*(?:Attention|Attn)\s*[:\-\s]+([^\r\n]+)/i);
  const contactPerson = (contactMatch?.[1] || '').replace(/^[:\-\s]+/, '').trim();
  const emailMatches = [...text.matchAll(/([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi)]
    .map(m => m[1].trim())
    .filter(e => !/@malgudicranes\.com$/i.test(e));
  const customerEmail = emailMatches[0] || '';
  const rfqDateMatch = text.match(/(?:Enquiry\s*Date|Your\s*Enquiry\s*Dtd)\s*[:\-\s]+([^\r\n]+)/i);
  const rfqDate = (rfqDateMatch?.[1] || '').replace(/^[:\-\s]+/, '').trim();
  const subjectMatch = text.match(/Sub(?:ject)?\s*[:\-\s]+([^\r\n]+)/i);
  const subject = (subjectMatch?.[1] || '').replace(/^[:\-\s]+/, '').trim();
  const prepMatch = text.match(/PREPARED\s+BY\s*[:\-]?\s*([A-Z0-9 ._-]{2,25}?)(?=\s+TECHNICAL|\r?\n|$)/i) ||
    text.match(/PREPARED\s+BY[^\r\n]*\r?\n\s*([A-Z0-9 ._-]{2,25})/i);
  const preparedBy = (prepMatch?.[1] || '').split(/\s{2,}/)[0].trim();

  // Parse commercial line items (both single-line Word rows and multi-line ERP SCOPE & COMMERCIAL rows)
  const parsedItems = [];
  const itemLineRe = /^\s*\d+\s+(.+?)\s+(\d+(?:\.\d+)?)\s+(NOS|NO|MTR|MTRS|SET|SETS|LOT|KG|MT|EA|UNIT)\s+[₹Rs.\s]*([\d,]+(?:\.\d{1,2})?)\s+[₹Rs.\s]*([\d,]+(?:\.\d{1,2})?)\s*$/gim;
  let mItem;
  while ((mItem = itemLineRe.exec(text)) !== null) {
    const itemName = mItem[1].trim();
    const quantity = Number(mItem[2]) || 1;
    const unit = mItem[3].toUpperCase();
    const unitPrice = toNum(mItem[4]);
    if (itemName && unitPrice > 0) {
      parsedItems.push({ itemName, description: '', quantity, unit, unitPrice });
    }
  }
  if (parsedItems.length === 0) {
    const schedStart = text.search(/SCOPE\s*&\s*COMMERCIAL\s+PRICE\s+SCHEDULE/i);
    if (schedStart >= 0) {
      const schedEnd = text.search(/PROJECT\s+COST\s*\(Basic|OUR\s+SCOPE|ANNEXURE\s+STC/i);
      const schedBlock = text.slice(schedStart, schedEnd > schedStart ? schedEnd : schedStart + 5000);
      const multiRe = /(?:^|\r?\n)\s*(\d+)\s*\r?\n([\s\S]*?)\r?\n\s*(\d+(?:\.\d+)?)\s+(NOS|NO|MTR|MTRS|SET|SETS|LOT|KG|MT|EA|UNIT)\s+[₹Rs.\s]*([\d,]+(?:\.\d{1,2})?)\s+[₹Rs.\s]*([\d,]+(?:\.\d{1,2})?)/gi;
      let mm;
      while ((mm = multiRe.exec(schedBlock)) !== null) {
        const lines = mm[2].split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const itemName = lines[0] || 'Equipment';
        const description = lines.slice(1).join(' | ');
        const quantity = Number(mm[3]) || 1;
        const unit = mm[4].toUpperCase();
        const unitPrice = toNum(mm[5]);
        if (unitPrice > 0) parsedItems.push({ itemName, description, quantity, unit, unitPrice });
      }
    }
  }
  // Safety check: if extracted line items don't add up to the printed basicTotal, don't under-report the total
  if (parsedItems.length > 0 && basicTotal > 0) {
    const itemsSum = parsedItems.reduce((s, it) => s + (Number(it.quantity) || 1) * (Number(it.unitPrice) || 0), 0);
    if (Math.abs(itemsSum - basicTotal) > 100) {
      parsedItems.length = 0;
    }
  }

  // Parse Technical Sheet rows (supports BOTH Word "Technical Sheet" AND ERP "ANNEXURE - 1.x : TECHNICAL SPECIFICATIONS")
  const parsedSpecs = [];
  const wordTechStart = text.search(/Technical\s*Sheet/i);
  const erpTechMatches = [...text.matchAll(/ANNEXURE\s*[–-]\s*1(?:\.\d+)?\s*:\s*TECHNICAL\s+SPECIFICATIONS\s*\(([^)]+)\)/gi)];
  const sectionNames = ['Cranes Technical', 'Parameter', 'Hoisting Unit', 'Cross Travel Unit', 'Long travel Unit', 'Long Travel Unit', 'Safety Features', 'Hoist Technical', 'Jib Crane', 'LCS Crane Structure - Malgudi Scope'];
  const paramNames = [
    'Cranes Technical Type', 'Cross Travel & Long Travel Brake Type', 'Lifting Speed Fast / Slow (m/min)',
    'Hoisting Motor Power – Contactor', 'Hoisting Control Supply – Contactor', 'Class of Duty (FEM / ISO)',
    'Chain (BS EN818-7) DAT Type', 'Height of Clear Lift', 'Runway Support Beam', 'Cross Support Beam',
    'Crane Capacity (SWL)', 'Load Capacity (SWL)', 'Overload Protection', 'Overload protection',
    'Motors (Carl Stahl Make)', 'Motors (SEW/NORD MAKE)', 'Surface Treatment', 'Over Travel Limit',
    'Vacuum Lifter 250KG', 'Class X Duty', 'Height of Lift', 'Lifting Height', 'Service Platforms',
    'Painting (Std.)', 'Crane Weight', 'Hoist Motor Rating', 'LT hooter /Flasher', 'Emergency switch',
    'Radio Remote', 'Anti-Collusion', 'Anti-Collision', 'Hook - MAIN', 'No. Of Falls', 'Rope Diameter',
    'Limit switch', 'Limit Switch', 'Hoist Speed', 'Hoist Make', 'Hoist Type', 'Hoist Weight (Kg)',
    'Hoist Brake Type', 'Motor Enclosure', 'Bay Length', 'C.T. Speed', 'C.T. Brake', 'CT Wheel',
    'CT supply', 'LT speed', 'LT Wheel', 'Wheel Load', 'Hoist Nos.', 'Gear Box', 'HT Height',
    'Type of Crane', 'Span / Width', 'Number of CT', 'Number of Hoists', 'Head Room (mm)',
    'Ambient Temp.', 'Power Supply', 'Long Travel', 'Cross Travel', 'Connectors', 'Application',
    'Operation', 'MPCB Box', 'Model No.', 'Hardware', 'Standard', 'Capacity', 'Location',
    'Painting', 'Column', 'Speed', 'Busbar', 'Motors', 'Height', 'Paint', 'Make', 'Hook',
    'Span', 'Type', 'VFD', 'Qty'
  ];

  const parseTechChunk = (chunkText, defaultSection) => {
    let currentSection = defaultSection || 'Parameter';
    for (const rawLine of chunkText.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || /^(Technical Sheet|Description Specification|Parameter Technical Specification|Friday,|MALGUDI|Plot No\.|mallesh@|\d+\s*\|\s*P a g e|-- \d+ of|REF:)/i.test(line)) continue;
      const secHit = sectionNames.find(s => s.toLowerCase() === line.toLowerCase());
      if (secHit) { currentSection = secHit; continue; }
      const pHit = paramNames.find(p => line.toLowerCase().startsWith(p.toLowerCase() + ' '));
      if (pHit) {
        const val = line.slice(pHit.length).trim();
        const cleanParam = pHit === 'Cranes Technical Type' ? 'Type' : pHit;
        if (val) parsedSpecs.push({ key: cleanParam, section: currentSection, parameter: cleanParam, value: val });
      }
    }
  };

  if (erpTechMatches.length > 0) {
    for (let i = 0; i < erpTechMatches.length; i++) {
      const startIdx = erpTechMatches[i].index;
      const nextAnnex = i + 1 < erpTechMatches.length ? erpTechMatches[i + 1].index : text.length;
      const schedIdx = text.indexOf('SCOPE & COMMERCIAL PRICE SCHEDULE', startIdx);
      const endIdx = schedIdx > startIdx && schedIdx < nextAnnex ? schedIdx : nextAnnex;
      parseTechChunk(text.slice(startIdx, endIdx), erpTechMatches[i][1].trim());
    }
  } else if (wordTechStart >= 0) {
    const techEnd = text.search(/ANNEXURE\s*[–-]\s*1|\bPRICE\s+QTY\s+UOM/i);
    parseTechChunk(text.slice(wordTechStart, techEnd > wordTechStart ? techEnd : wordTechStart + 4000), 'Parameter');
  }

  const findSpecVal = (re) => (parsedSpecs.find(s => re.test(s.parameter))?.value || '');
  const rfqInputs = {
    cap: (findSpecVal(/^(Capacity|Crane Capacity \(SWL\)|Load Capacity \(SWL\))$/i).match(/[\d.]+/) || [''])[0],
    span: (findSpecVal(/^(Span|Span \/ Width)$/i).match(/[\d.]+/) || [''])[0],
    hol: (findSpecVal(/^(Height of Lift|Lifting Height|Height|Height of Clear Lift)$/i).match(/[\d.]+/) || [''])[0],
    bayLength: (findSpecVal(/^Bay Length$/i).match(/[\d.]+/) || [''])[0],
    hoistMake: findSpecVal(/^(Hoist Make|Make)$/i),
    dutyClass: findSpecVal(/Duty/i)
  };

  return {
    success: true,
    quoteNumber: base,
    customerName,
    customerLocation,
    contactPerson,
    customerEmail,
    rfqDate,
    subject,
    preparedBy,
    productCode: (parts[2] || '').trim(),
    quoteDate,
    basicTotal,
    grandTotal,
    isSoftwareGenerated,
    items: parsedItems,
    specs: parsedSpecs,
    rfqInputs
  };
}

app.post('/api/admin/quotation-folders/parse-file', async (req, res) => {
  try {
    const { fileName, category } = req.body || {};
    if (!fileName) return res.status(400).json({ success: false, error: 'fileName is required.' });
    const cfg = readQuotationFoldersConfig();
    const isService = String(category || '').toUpperCase() === 'SERVICE';
    const baseDir = isService ? cfg.serviceQuotationDir : cfg.salesQuotationDir;
    const yrDir = resolveYearQuotationDir(baseDir);
    const candidates = [path.join(yrDir, fileName), path.join(baseDir, fileName)];
    const fullPath = candidates.find(p => fs.existsSync(p));
    if (!fullPath) return res.status(404).json({ success: false, error: 'PDF not found in configured folder.' });
    const buf = fs.readFileSync(fullPath);
    const parsed = await parseQuotationPdfBuffer(buf, fileName);
    res.json(parsed);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/quotation-folders/parse-upload', async (req, res) => {
  try {
    const { fileName, dataUrl } = req.body || {};
    if (!dataUrl) return res.status(400).json({ success: false, error: 'dataUrl is required.' });
    const base64 = String(dataUrl).includes(',') ? String(dataUrl).split(',')[1] : String(dataUrl);
    const buf = Buffer.from(base64, 'base64');
    const parsed = await parseQuotationPdfBuffer(buf, fileName || 'quotation.pdf');
    res.json(parsed);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/admin/quotation-folders/view', (req, res) => {
  try {
    const fileName = String(req.query.fileName || '').trim();
    if (!fileName) return res.status(400).send('fileName is required');
    const cfg = readQuotationFoldersConfig();
    const isService = String(req.query.category || '').toUpperCase() === 'SERVICE';
    const baseDir = isService ? cfg.serviceQuotationDir : cfg.salesQuotationDir;
    const yrDir = resolveYearQuotationDir(baseDir);
    const candidates = [path.join(yrDir, fileName), path.join(baseDir, fileName)];
    const fullPath = candidates.find(p => fs.existsSync(p));
    if (!fullPath) return res.status(404).send('PDF not found in configured folder');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${path.basename(fullPath)}"`);
    fs.createReadStream(fullPath).pipe(res);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.get('/api/admin/quotation-folders', (req, res) => {
  const cfg = readQuotationFoldersConfig();
  res.json({
    success: true,
    ...cfg,
    salesCount: countPdfFiles(cfg.salesQuotationDir),
    serviceCount: countPdfFiles(cfg.serviceQuotationDir)
  });
});

app.post('/api/admin/quotation-folders', (req, res) => {
  try {
    const { salesQuotationDir, serviceQuotationDir } = req.body || {};
    const cfg = readQuotationFoldersConfig();
    if (typeof salesQuotationDir === 'string' && salesQuotationDir.trim()) {
      cfg.salesQuotationDir = salesQuotationDir.trim();
      fs.mkdirSync(cfg.salesQuotationDir, { recursive: true });
    }
    if (typeof serviceQuotationDir === 'string' && serviceQuotationDir.trim()) {
      cfg.serviceQuotationDir = serviceQuotationDir.trim();
      fs.mkdirSync(cfg.serviceQuotationDir, { recursive: true });
    }
    fs.mkdirSync(path.dirname(QUOT_FOLDERS_CFG), { recursive: true });
    fs.writeFileSync(QUOT_FOLDERS_CFG, JSON.stringify(cfg, null, 2), 'utf8');
    res.json({
      success: true,
      ...cfg,
      salesCount: countPdfFiles(cfg.salesQuotationDir),
      serviceCount: countPdfFiles(cfg.serviceQuotationDir)
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/quotation-folders/sync', async (req, res) => {
  try {
    const cfg = readQuotationFoldersConfig();
    const found = new Map();
    const scanDir = (dirPath, isService) => {
      if (!dirPath || !fs.existsSync(dirPath)) return;
      for (const fileName of fs.readdirSync(dirPath)) {
        if (/\.pdf$/i.test(fileName)) found.set(`${isService}|${fileName.toLowerCase()}`, { fileName, isService });
      }
    };
    for (const [dir, isService] of [[cfg.salesQuotationDir, false], [cfg.serviceQuotationDir, true]]) {
      scanDir(resolveYearQuotationDir(dir), isService);
      scanDir(dir, isService);
    }
    const scanned = found.size;
    const linked = leadDb.linkFolderQuotations([...found.values()]);
    res.json({ success: true, scanned, linked, ...cfg });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Approximate jib crane price from past quotations (Jib Crane Cost List on the Y: drive)
app.get('/api/jib-cost-estimate', (req, res) => {
  try {
    res.json({ success: true, ...estimateJibCost(req.query) });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

// Carl Stahl spare part and hoist prices for service quotations (private, sign-in needed)
app.get('/api/price-catalog', (req, res) => {
  try {
    res.json({ success: true, ...getPriceCatalog() });
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.message });
  }
});

app.post('/api/quotations/save-pdf', async (req, res) => {
  try {
    const { fileName, pdfBase64, category, leadIds, quoteNo, quotationSharedValue, customerName } = req.body || {};
    if (!fileName || !pdfBase64) {
      return res.status(400).json({ success: false, error: 'fileName and pdfBase64 are required.' });
    }
    const cfg = readQuotationFoldersConfig();
    const isService = String(category || '').toUpperCase() === 'SERVICE';
    const targetDir = resolveYearQuotationDir(isService ? cfg.serviceQuotationDir : cfg.salesQuotationDir);
    fs.mkdirSync(targetDir, { recursive: true });
    const safeName = String(fileName).replace(/[\\/:*?"<>|]/g, '_').replace(/\.pdf$/i, '') + '.pdf';
    const base64Body = String(pdfBase64).replace(/^data:[^,]+,/, '');
    const buf = Buffer.from(base64Body, 'base64');
    const savedPath = path.join(targetDir, safeName);
    const saveResult = saveGeneratedQuotation(savedPath, buf);
    // 'kept-original': the folder already holds an original with this name, left exactly as it is
    const linkedCount = leadDb.linkSavedQuotation({
      fileName: safeName,
      quoteNo,
      refs: Array.isArray(leadIds) ? leadIds.filter(Boolean) : [],
      customerName,
      quotationSharedValue
    });
    res.json({ success: true, keptOriginal: saveResult === 'kept-original', savedPath, fileName: safeName, linkedCount, category: isService ? 'SERVICE' : 'SALES' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/hub/users', (req, res) => {
  res.json({ success: true, users: publicHubUsers() });
});

app.post('/api/hub/login', (req, res) => {
  const { username, password } = req.body || {};
  if (loginLimiter.blocked(req, username)) {
    return res.status(429).json({ success: false, message: 'Too many wrong tries. Wait 15 minutes, then try again.' });
  }
  const match = hubUsersDb.authenticate(username, password);
  if (!match) {
    loginLimiter.failed(req, username);
    return res.status(401).json({ success: false, message: 'Invalid username or password' });
  }
  loginLimiter.succeeded(req, username);
  startHubSession(req, res, match.username);
  res.json({ success: true, username: match.username, user: userProfile(match.user) });
});

app.post('/api/hub/logout', (req, res) => {
  hubSessions.delete(sessionId(req));
  res.clearCookie('mg_staff_session', {httpOnly: true, sameSite: 'lax', secure: req.secure});
  res.json({success: true});
});

app.post('/api/hub/change-password', (req, res) => {
  const activeUser = sessionUser(req);
  const { username, currentPassword, newPassword } = req.body || {};
  const targetUser = activeUser || String(username || '').trim();
  if (!targetUser) return res.status(401).json({ success: false, message: 'Please sign in first.' });
  if (activeUser && username && String(username).trim().toLowerCase() !== activeUser.toLowerCase()) {
    return res.status(403).json({ success: false, message: 'You can only change your own password.' });
  }
  const result = hubUsersDb.changePassword(targetUser, currentPassword, newPassword);
  if (result.error) return res.status(400).json({ success: false, message: result.error });
  res.json({ success: true, message: `Password updated for '${result.username}'.` });
});

app.post('/api/hub/users', requireHubAdmin, (req, res) => {
  const result = hubUsersDb.createUser(req.body || {});
  if (result.error) return res.status(400).json({ success: false, message: result.error });
  res.json({ success: true, users: publicHubUsers() });
});

app.put('/api/hub/users/:username', requireHubAdmin, (req, res) => {
  const result = hubUsersDb.updateUser(req.params.username, req.body || {});
  if (result.error) return res.status(400).json({ success: false, message: result.error });
  if (req.body?.pass && result.username !== sessionUser(req)) {
    // A new password signs that user out everywhere
    for (const [token, session] of hubSessions) if (session.username === result.username) hubSessions.delete(token);
  }
  res.json({ success: true, users: publicHubUsers() });
});

app.delete('/api/hub/users/:username', requireHubAdmin, (req, res) => {
  const result = hubUsersDb.deleteUser(req.params.username);
  if (result.error) return res.status(400).json({ success: false, message: result.error });
  res.json({ success: true, users: publicHubUsers() });
});

// ── API: SALES ───────────────────────────────────────────
// ── API: RFQ DEDICATED SHEET (ISOLATED FROM LEAD TRACKER) ─
app.get('/api/rfq', (req, res) => {
  try {
    const list = leadSync.getRFQList();
    res.json({ success: true, count: list.length, data: list });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/rfq/:sr', (req, res) => {
  try {
    const ok = leadSync.deleteRFQRow(req.params.sr);
    if (!ok) return res.status(404).json({ error: 'RFQ row not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rfq/bulk-delete', (req, res) => {
  try {
    const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids : [];
    let deleted = 0;
    ids.forEach(sr => { if (leadSync.deleteRFQRow(sr)) deleted++; });
    res.json({ success: true, deleted });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/rfqs/bulk-update', (req, res) => {
  try {
    const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids : [];
    const status = String((req.body && req.body.status) || '').trim();
    if (!ids.length || !status) return res.status(400).json({ error: 'ids and status required' });
    let updated = 0;
    // "Moved to tracker" must really put the RFQ in the tracker, not only change its label
    const apply = id => status === 'MOVED_TO_TRACKER' ? leadDb.acceptIncomingRfq(id) : leadDb.updateIncomingRfq(id, { status });
    ids.forEach(id => { if (apply(id)) updated++; });
    res.json({ success: true, updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rfq', async (req, res) => {
  try {
    const { rfqSheet, ...rfqData } = req.body;
    const dup = leadDb.findDuplicateIncomingRfq(rfqData);
    if (dup) {
      return res.status(409).json({
        success: false,
        duplicate: true,
        existingId: dup.id,
        error: `Duplicate RFQ blocked: An RFQ for "${dup['Company Name']}" (${dup['Product Type']}) with identical specifications was already submitted.`
      });
    }
    const result = leadSync.addRFQ(rfqData);
    const inboxItem = leadDb.addIncomingRfq({
      ...rfqData,
      sharedBy: rfqData.sharedBy || rfqData['Lead Owner'] || 'Website RFQ'
    });
    // Send email & WhatsApp notifications asynchronously (wait at most 2.5s so RFQ confirmation popup appears immediately)
    const notifyPromise = notifier.sendRfqNotifications(result.rfq, rfqSheet).catch(() => ({}));
    const notifications = await Promise.race([
      notifyPromise,
      new Promise(resolve => setTimeout(() => resolve({ queued: true }), 2500))
    ]);
    res.json({ ...result, inboxItem, notifications });
  } catch (err) {
    console.error('[API] Error saving RFQ:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── API: INCOMING RFQ INBOX (SALES POPUP -> MOVE TO NEW LEAD) ─
app.get('/api/rfqs/all', (req, res) => {
  try {
    const items = leadDb.getAllIncomingRfqs();
    res.json({ success: true, count: items.length, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/rfqs/pending', (req, res) => {
  try {
    const items = leadDb.getPendingIncomingRfqs();
    res.json({ success: true, count: items.length, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rfqs/pending', (req, res) => {
  try {
    const dup = leadDb.findDuplicateIncomingRfq(req.body);
    if (dup) {
      return res.status(409).json({
        success: false,
        duplicate: true,
        existingId: dup.id,
        error: `Duplicate RFQ blocked: "${dup['Company Name']}" (${dup['Product Type']}) with the same details was already submitted by ${dup.sharedBy || dup['Lead Owner'] || 'team'}.`
      });
    }
    const item = leadDb.addIncomingRfq(req.body);
    const submitter = String((req.body && (req.body.submittedByUser || req.body.sharedBy || req.body['Lead Owner'])) || '').toLowerCase().replace(/\s+/g, '_');
    const inqSt = String((req.body && (req.body['Inquiry Status'] || req.body.inquiryStatus)) || '').toUpperCase();
    let autoMovedLead = null;
    if ((submitter === 'sales_1' || submitter === 'sales_2') && inqSt.includes('QUOTATION REQ')) {
      autoMovedLead = leadDb.addLead({
        ...item,
        'Inquiry Status': 'QUOTATION REQ.'
      });
      leadDb.updateIncomingRfq(item.id, {
        autoMovedToLead: true,
        movedLeadId: autoMovedLead.id,
        movedAt: new Date().toISOString()
      });
      item.autoMovedToLead = true;
      item.movedLeadId = autoMovedLead.id;
    }
    res.json({ success: true, item, autoMovedLead });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rfqs/pending/:id/accept', (req, res) => {
  try {
    const result = leadDb.acceptIncomingRfq(req.params.id, req.body || {});
    if (!result) return res.status(404).json({ error: 'Incoming RFQ not found' });
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rfqs/pending/:id/dismiss', (req, res) => {
  try {
    const ok = leadDb.dismissIncomingRfq(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Incoming RFQ not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/rfqs/:id', (req, res) => {
  try {
    const updated = leadDb.updateIncomingRfq(req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'RFQ not found' });
    res.json({ success: true, item: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/rfqs/:id', (req, res) => {
  try {
    const ok = leadDb.deleteIncomingRfq(req.params.id);
    if (!ok) return res.status(404).json({ error: 'RFQ not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rfqs/bulk-delete', (req, res) => {
  try {
    const { ids } = req.body || {};
    const result = leadDb.bulkDeleteIncomingRfqs(ids);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/rfq/download', (req, res) => {
  const stdFp = path.join(DATA_DIR, 'RFQ_Standardized.xlsx');
  const fp = fs.existsSync(stdFp) ? stdFp : path.join(DATA_DIR, 'RFQ.xlsx');
  if (fs.existsSync(fp)) {
    res.download(fp, 'RFQ.xlsx');
  } else {
    res.status(404).send('RFQ.xlsx not found');
  }
});

app.post('/api/rfq/pdf', async (req, res) => {
  try {
    const payload = req.body || {};
    const pdfBuf = await rfqPdf.renderRfqSheetPdfBuffer(payload);
    const safeComp = String(payload.company || 'RFQ').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'RFQ';
    const dateStr = rfqPdf.formatAutoDate(payload.date);
    const fname = `Malgudi_RFQ_${safeComp}_${dateStr}.pdf`;
    const disp = (req.query.inline === '1' || req.query.inline === 'true') ? 'inline' : 'attachment';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disp}; filename="${fname}"`);
    res.send(pdfBuf);
  } catch (err) {
    console.error('[API] Error generating RFQ PDF:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── API: EXECUTIVE LEAD REPORT GENERATOR (PDF & WORD) ────
app.post('/api/reports/leads', async (req, res) => {
  try {
    const body = req.body || {};
    const format = String(req.query.format || body.format || 'pdf').toLowerCase();
    const fy = body.fy || '2026-2027';
    const filterSummary = body.filterSummary || 'All Leads';
    const title = body.title || 'Lead Management & Pipeline Report';
    const dateFrom = body.dateFrom || '';
    const dateTo = body.dateTo || '';
    const leads = Array.isArray(body.leads) && body.leads.length ? body.leads : leadDb.getLeads(fy);
    const dateTag = new Date().toISOString().slice(0, 10);

    if (format === 'word' || format === 'doc' || format === 'docx') {
      const html = reportGen.renderLeadReportWordHtml({ leads, fy, filterSummary, title, dateFrom, dateTo });
      const fname = `Malgudi_Lead_Report_${fy}_${dateTag}.doc`;
      res.setHeader('Content-Type', 'application/msword; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
      return res.send(Buffer.from('\uFEFF' + html, 'utf8'));
    }

    const pdfBuf = await reportGen.renderLeadReportPdfBuffer({ leads, fy, filterSummary, title, dateFrom, dateTo });
    const fname = `Malgudi_Lead_Report_${fy}_${dateTag}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
    res.send(pdfBuf);
  } catch (err) {
    console.error('[API] Error generating Lead Report:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/brochure/download', (req, res) => {
  const fp = path.join(__dirname, '../frontend/shared/Malgudi_Cranes_Brochure.pdf');
  if (fs.existsSync(fp)) {
    res.download(fp, 'Malgudi_Cranes_Official_Brochure.pdf');
  } else {
    res.status(404).send('Brochure PDF not found');
  }
});

// ── API: ADMIN-ONLY COMPLIANCE CERTIFICATES VAULT ────────
app.get('/api/admin/compliance/:docKey', (req, res) => {
  const staffUser = req.headers['x-staff-user'] || req.query.user || '';
  if (staffUser !== 'admin') {
    return res.status(403).json({ error: 'Access denied. Admin privileges required to view compliance PDFs.' });
  }
  const docMap = {
    gst: 'GST_Certificate_Malgudi.pdf',
    coi: 'Certificate_of_Incorporation_Malgudi.pdf',
    pan: 'Company_PAN_Malgudi.pdf',
    udyam: 'Udyam_Registration_Malgudi.pdf'
  };
  const filename = docMap[req.params.docKey];
  if (!filename) {
    return res.status(404).json({ error: 'Document not found' });
  }
  const fp = path.join(DATA_DIR, 'compliance_docs', filename);
  if (!fs.existsSync(fp)) {
    return res.status(404).json({ error: 'PDF file missing on server' });
  }
  res.sendFile(fp);
});

// ── API: SITE MEDIA & PHOTO VISIBILITY MANAGER (ADMIN CMS) ──
const MEDIA_CONFIG_FILE = path.join(DATA_DIR, 'site_media_config.json');
const DEFAULT_MEDIA_CONFIG = [
  { id: 'carlstahl_cert', title: 'Carl Stahl Craftsman Channel Partner Certificate (2026–27)', category: 'Certificate & Partnership', file: 'shared/carlstahl_certificate_2026_27.jpg', visible: true },
  { id: 'leadership_award', title: 'Leadership & Carl Stahl Award Photo', category: 'Leadership', file: 'shared/leadership_award.jpg', visible: true },
  { id: 'hero_1', title: 'Hero Slide 1 — Double Girder EOT Crane', category: 'Hero Slider', file: 'shared/overhead_crane.jpg', visible: true },
  { id: 'hero_2', title: 'Hero Slide 2 — Gantry & Goliath Crane', category: 'Hero Slider', file: 'shared/gantry_crane.jpg', visible: true },
  { id: 'hero_3', title: 'Hero Slide 3 — Workstation Jib Crane', category: 'Hero Slider', file: 'shared/jib_crane.jpg', visible: true },
  { id: 'hero_4', title: 'Hero Slide 4 — Semi-Goliath / Factory Bay', category: 'Hero Slider', file: 'shared/factory_crane.jpg', visible: true },
  { id: 'cat_dg', title: 'Catalog Card 1 — Double Girder EOT', category: 'Product Catalog', file: 'shared/overhead_crane.jpg', visible: true },
  { id: 'cat_sg', title: 'Catalog Card 2 — Single Girder EOT', category: 'Product Catalog', file: 'shared/single_girder_crane.jpg', visible: true },
  { id: 'cat_gantry', title: 'Catalog Card 3 — Gantry & Semi-Gantry', category: 'Product Catalog', file: 'shared/gantry_crane.jpg', visible: true },
  { id: 'cat_jib', title: 'Catalog Card 4 — Jib Cranes', category: 'Product Catalog', file: 'shared/jib_crane.jpg', visible: true },
  { id: 'hoist_1', title: 'Hoist Slide 1 — Malgudi SWL-5T Wire Rope Hoist', category: 'Hoist Slider', file: 'shared/hoists/malgudi_swl5t_hoist.jpg', visible: true },
  { id: 'hoist_2', title: 'Hoist Slide 2 — Carl Stahl Chain Hoist', category: 'Hoist Slider', file: 'shared/hoists/carlstahl_chain_hoist.jpg', visible: true },
  { id: 'hoist_3', title: 'Hoist Slide 3 — Carl Stahl ST Wire Rope Hoist', category: 'Hoist Slider', file: 'shared/hoists/carlstahl_st_wire_rope.jpg', visible: true },
  { id: 'hoist_4', title: 'Hoist Slide 4 — Malgudi Double Girder Crab', category: 'Hoist Slider', file: 'shared/hoists/malgudi_dg_crab.jpg', visible: true },
  { id: 'hoist_5', title: 'Hoist Slide 5 — Carl Stahl ST Double Girder Trolley', category: 'Hoist Slider', file: 'shared/hoists/carlstahl_double_girder_trolley.jpg', visible: true },
  { id: 'hoist_6', title: 'Hoist Slide 6 — Carl Stahl Twin Chain Hoist', category: 'Hoist Slider', file: 'shared/hoists/carlstahl_twin_hoist.jpg', visible: true }
];

function getSiteMediaConfig() {
  try {
    if (fs.existsSync(MEDIA_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(MEDIA_CONFIG_FILE, 'utf8'));
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch (e) {}
  fs.writeFileSync(MEDIA_CONFIG_FILE, JSON.stringify(DEFAULT_MEDIA_CONFIG, null, 2));
  return DEFAULT_MEDIA_CONFIG;
}

app.get('/api/site-media', (req, res) => {
  res.json({ success: true, items: getSiteMediaConfig() });
});

app.post('/api/admin/site-media/toggle', (req, res) => {
  const staffUser = req.headers['x-staff-user'] || req.body.user || '';
  if (staffUser !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  const { id, visible, title } = req.body;
  const items = getSiteMediaConfig();
  const idx = items.findIndex(x => x.id === id);
  if (idx === -1) return res.status(404).json({ error: 'Media item not found' });
  if (typeof visible === 'boolean') items[idx].visible = visible;
  if (typeof title === 'string' && title.trim()) items[idx].title = title.trim();
  fs.writeFileSync(MEDIA_CONFIG_FILE, JSON.stringify(items, null, 2));
  res.json({ success: true, item: items[idx], items });
});

app.post('/api/admin/site-media/upload', (req, res) => {
  const staffUser = req.headers['x-staff-user'] || req.body.user || '';
  if (staffUser !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  const { id, dataUrl, filename } = req.body;
  if (!id || !dataUrl || !dataUrl.startsWith('data:image/')) {
    return res.status(400).json({ error: 'Invalid image payload.' });
  }
  const matches = dataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
  if (!matches) return res.status(400).json({ error: 'Unsupported base64 image format.' });

  const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
  const buf = Buffer.from(matches[2], 'base64');
  const uploadsDir = path.join(__dirname, '../frontend/shared/uploads');
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

  const safeName = `${id}_${Date.now()}.${ext}`;
  fs.writeFileSync(path.join(uploadsDir, safeName), buf);

  const items = getSiteMediaConfig();
  const idx = items.findIndex(x => x.id === id);
  if (idx !== -1) {
    items[idx].file = `shared/uploads/${safeName}`;
    fs.writeFileSync(MEDIA_CONFIG_FILE, JSON.stringify(items, null, 2));
  }
  res.json({ success: true, file: `shared/uploads/${safeName}`, items });
});

// ── API: ADD LEAD DIRECTLY TO JSON DB (NEVER HARMS ORIGINAL EXCEL) ──
app.post('/api/leads', (req, res) => {
  try {
    const dup = leadDb.findDuplicateLead(req.body);
    if (dup) {
      return res.status(409).json({
        success: false,
        duplicate: true,
        existingSr: dup.Sr,
        error: `Duplicate RFQ Lead blocked: "${dup['Company Name']}" (${dup['Product Type']}) with identical details already exists as Sr #${dup.Sr}.`
      });
    }
    const jsonLead = leadDb.addLead(req.body);
    const rfqRes = leadSync.addRFQ(req.body);
    res.json({
      success: true,
      mode: 'json_db',
      lead: jsonLead,
      copyRowText: rfqRes.copyRowText,
      message: `Lead Sr #${jsonLead.Sr} added directly to active Lead Tracker JSON!`
    });
  } catch (err) {
    console.error('[API] Error adding lead:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── API: UPDATE LEAD STATUS, QUOTATION SHARED VALUE & ORDER VALUE ──
app.post('/api/leads/bulk-delete', (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids) || !ids.length) {
      return res.status(400).json({ error: 'ids array is required' });
    }
    const result = leadDb.bulkDeleteLeads(ids);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[API] Error bulk deleting leads:', err);
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/leads/:idOrSr', (req, res) => {
  try {
    const result = leadDb.deleteLead(req.params.idOrSr, req.query.year);
    if (!result.removed) return res.status(404).json({ error: 'Lead not found' });
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[API] Error deleting lead:', err);
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/leads/bulk-update', (req, res) => {
  try {
    const { ids, updates } = req.body;
    if (!Array.isArray(ids) || !ids.length || !updates) {
      return res.status(400).json({ error: 'ids array and updates object are required' });
    }
    const result = leadDb.bulkUpdateLeads(ids, updates);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[API] Error bulk updating leads:', err);
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/leads/:idOrSr', (req, res) => {
  try {
    const fy = req.query.year || req.body.FY || '2026-2027';
    const updated = leadDb.updateLead(req.params.idOrSr, req.body, fy);
    if (!updated) return res.status(404).json({ error: 'Lead not found' });
    res.json({ success: true, lead: updated });
  } catch (err) {
    console.error('[API] Error updating lead:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/leads/bulk-quotation', async (req, res) => {
  try {
    const { ids, dataUrl, fileName, filename } = req.body || {};
    const result = await leadDb.bulkAttachQuotation(ids, dataUrl, fileName || filename);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[API] Error bulk attaching quotation:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── API: ATTACH & SERVE QUOTATION FILE FOR ERP & WEB VIEW ──
app.post('/api/leads/:idOrSr/quotation-file', async (req, res) => {
  try {
    const { dataUrl, fileName, filename, year, isRevision } = req.body;
    const updated = await leadDb.attachQuotationFile(req.params.idOrSr, dataUrl, fileName || filename, year || '2026-2027', Boolean(isRevision));
    if (!updated) return res.status(404).json({ error: 'Lead not found' });
    res.json({ success: true, lead: updated, fileName: updated['Quotation File Name'] });
  } catch (err) {
    console.error('[API] Error attaching quotation file:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/leads/:idOrSr/quotation-word', (req, res) => {
  try {
    const { dataUrl, fileName, filename, year } = req.body;
    const updated = leadDb.attachQuotationWord(req.params.idOrSr, dataUrl, fileName || filename, year || '2026-2027');
    if (!updated) return res.status(404).json({ error: 'Lead not found' });
    res.json({ success: true, lead: updated, fileName: updated['Quotation Word File Name'] });
  } catch (err) {
    console.error('[API] Error attaching quotation Word file:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/leads/:idOrSr/quotation-word', async (req, res) => {
  try {
    const found = leadDb.getLeads('all').find(l => l.id === req.params.idOrSr);
    const fp = found?.['Quotation File'] && leadDb.resolveQuotFilePath(found['Quotation File']);
    if (!fp) return res.status(404).json({ success: false, error: 'No quotation file found for this lead.' });
    if (/\.docx?$/i.test(fp)) return res.download(fp);
    await sendPdfAsWord(res, await fs.promises.readFile(fp), path.basename(fp));
  } catch (err) {
    console.error('[API] Word download failed:', err.message);
    res.status(500).json({ success: false, error: 'Could not read the quotation file.' });
  }
});
app.get('/api/leads/:idOrSr/quotation-file', (req, res) => {
  try {
    const all = leadDb.getLeads('all');
    const found = all.find(l => l.id === req.params.idOrSr || String(l.Sr) === String(req.params.idOrSr));
    if (!found || !found['Quotation File']) {
      return res.status(404).send('No quotation file attached for this lead');
    }
    const fp = leadDb.resolveQuotFilePath(found['Quotation File']);
    if (!fp) return res.status(404).send('Quotation file missing on disk');
    res.sendFile(fp);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.get('/api/leads/:idOrSr/quotation-word', (req, res) => {
  try {
    const all = leadDb.getLeads('all');
    const found = all.find(l => l.id === req.params.idOrSr || String(l.Sr) === String(req.params.idOrSr));
    if (!found || !found['Quotation Word File']) {
      return res.status(404).send('No Word quotation file attached for this lead');
    }
    const fp = leadDb.resolveQuotFilePath(found['Quotation Word File']);
    if (!fp) return res.status(404).send('Word file missing on disk');
    res.download(fp, found['Quotation Word File Name'] || found['Quotation Word File']);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.post('/api/leads/sync-quotation-folder', (req, res) => {
  try {
    const result = leadDb.syncQuotationFolderToLeads();
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: ADD LEAD FROM SHARED QUOTATION PDF ───────────────
app.post('/api/leads/parse-quotation', async (req, res) => {
  try {
    const { dataUrl, fileName, sharedFileName } = req.body || {};
    let buf = null;
    let orig = fileName || sharedFileName || 'quotation.pdf';
    if (sharedFileName) {
      const fp = path.join(leadDb.SHARED_QUOT_DIR, path.basename(sharedFileName));
      if (!fs.existsSync(fp)) return res.status(404).json({ error: 'Shared quotation file not found' });
      buf = fs.readFileSync(fp);
    } else if (dataUrl && typeof dataUrl === 'string') {
      const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (!m) return res.status(400).json({ error: 'Invalid base64 quotation file' });
      buf = Buffer.from(m[2], 'base64');
    } else {
      return res.status(400).json({ error: 'No quotation file provided' });
    }
    const parsed = await leadDb.parseQuotationDetails(buf, orig);
    res.json({ success: true, parsed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/leads/from-quotation', async (req, res) => {
  try {
    const body = req.body || {};
    const opts = { ...body };
    if (body.sharedFileName) {
      opts.filePath = path.join(leadDb.SHARED_QUOT_DIR, path.basename(body.sharedFileName));
      opts.fileName = path.basename(body.sharedFileName);
    }
    const lead = await leadDb.createLeadFromQuotation(opts);
    res.json({ success: true, lead });
  } catch (err) {
    console.error('[API] Error creating lead from quotation:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/quotations/unlinked', (req, res) => {
  try {
    res.json({ success: true, ...leadDb.listUnlinkedSharedQuotations() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: INQUIRY IMAGE / DRAWING ATTACHMENT ───────────────
app.post('/api/leads/:idOrSr/attachment', (req, res) => {
  try {
    const { dataUrl, fileName, filename, year } = req.body;
    const updated = leadDb.attachLeadFile(req.params.idOrSr, dataUrl, fileName || filename, year || '2026-2027');
    if (!updated) return res.status(404).json({ error: 'Lead not found' });
    res.json({ success: true, lead: updated, fileName: updated['Attachment File Name'] });
  } catch (err) {
    console.error('[API] Error attaching inquiry file:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/leads/:idOrSr/attachment', (req, res) => {
  try {
    const all = leadDb.getLeads('all');
    const found = all.find(l => l.id === req.params.idOrSr || String(l.Sr) === String(req.params.idOrSr));
    if (!found || !found['Attachment File']) {
      return res.status(404).send('No image/file attached for this inquiry');
    }
    const fp = path.join(leadDb.ATTACH_DIR, found['Attachment File']);
    if (!fs.existsSync(fp)) return res.status(404).send('Attachment file missing on disk');
    res.sendFile(fp);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

// ── API: ORDER CONFIRMATION -> PROJECT / DESIGN / SERVICE HANDOFF ──
app.post('/api/leads/:idOrSr/assign-project', (req, res) => {
  try {
    const updated = leadDb.assignToProject(req.params.idOrSr, req.body, req.query.year || req.body.fy);
    if (!updated) return res.status(404).json({ error: 'Lead not found' });
    res.json({ success: true, lead: updated });
  } catch (err) {
    console.error('[API] Error assigning order to project:', err);
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/leads/:idOrSr/workflow', (req, res) => {
  try {
    const updated = leadDb.updateWorkflowStage(req.params.idOrSr, req.body, req.query.year || req.body.fy);
    if (!updated) return res.status(404).json({ error: 'Lead not found' });
    res.json({ success: true, lead: updated });
  } catch (err) {
    console.error('[API] Error updating workflow stage:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/leads/:idOrSr/po-file/:type', (req, res) => {
  try {
    const all = leadDb.getLeads('all');
    const found = all.find(l => l.id === req.params.idOrSr || String(l.Sr) === String(req.params.idOrSr));
    const field = req.params.type === 'install' ? 'Install PO File' : 'Supply PO File';
    if (!found || !found[field]) return res.status(404).send('No PO file uploaded for this type');
    const fp = path.join(leadDb.PO_DIR, found[field]);
    if (!fs.existsSync(fp)) return res.status(404).send('PO file missing on disk');
    res.sendFile(fp);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

// Strict Design Team feed: Technical Sheet & Specs ONLY (no PO or Quotation access)
app.get('/api/design/handoffs', (req, res) => {
  try {
    const list = leadDb.getDesignHandoffs(req.query.year || 'all');
    res.json({ count: list.length, handoffs: list });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: IMPORT / MERGE RFQ EXCEL INTO JSON DB ───────────
app.post('/api/leads/import-rfq', (req, res) => {
  try {
    const result = leadDb.mergeRfqExcelToDb();
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[API] Error merging RFQ Excel:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── API: UPLOAD EXCEL LEADS (INDIAMART / TRADEINDIA / ETC) ─
app.post('/api/leads/import-excel', (req, res) => {
  try {
    const { dataUrl, fileName, columnMap, leadSource, leadOwner, inquiryStatus, fy } = req.body;
    if (!dataUrl) return res.status(400).json({ error: 'No Excel/CSV file provided' });
    const result = leadDb.importExcelLeads({ dataUrl, fileName, columnMap, leadSource, leadOwner, inquiryStatus, fy });
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[API] Error importing Excel leads:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/leads/import-excel/last', (req, res) => {
  try {
    const batch = leadDb.getLastImportBatch();
    res.json({ success: true, batch });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/leads/import-excel/undo', (req, res) => {
  try {
    const result = leadDb.undoLastExcelImport();
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[API] Error undoing Excel import:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── API: SYNC STAGED LEADS TO EXCEL ──────────────────────
app.post('/api/leads/sync', (req, res) => {
  try {
    const targetFY = req.body.year || '2026-2027';
    const result = leadSync.syncStagedLeads(targetFY);
    res.json(result);
  } catch (err) {
    console.error('[API] Error syncing leads:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── API: PARSE RFQ TEXT / EMAIL ──────────────────────────
app.post('/api/rfq/parse', (req, res) => {
  try {
    const { text } = req.body;
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'No text provided for RFQ parsing.' });
    }
    const parsed = leadSync.parseRFQText(text);
    res.json({ success: true, data: parsed });
  } catch (err) {
    console.error('[API] Error parsing RFQ:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── API: UPLOAD & PARSE RFQ FILE (PDF / TEXT / CSV) ──────
function parseMalgudiRfqPdfText(rawText) {
  const text = String(rawText || '').replace(/\r/g, '');
  const isMalgudi = /MALGUDI\s+CRANES|TECHNICAL\s+RFQ\s+SHEET|CUSTOMER\s*&\s*INQUIRY\s*DETAILS/i.test(text);
  const fallback = leadSync.parseRFQText(text) || {};
  const result = {
    'Company Name': fallback['Company Name'] || '',
    'Contact Person': fallback['Contact Person'] || '',
    Phone: fallback.Phone || '',
    Email: fallback.Email || '',
    Location: fallback.Location || '',
    State: fallback.State || '',
    Date: fallback.Date || '',
    'Product Type': fallback['Product Type'] || '',
    'Capacity / Specs': fallback['Capacity / Specs'] || '',
    'Inquiry Status': '',
    'Lead Owner': '',
    'Lead Source': '',
    Remarks: '',
    specMap: {},
    scopeMap: {},
    isMalgudiPdf: isMalgudi
  };

  if (!isMalgudi) return result;

  const grabLine = (labelRe) => {
    const m = text.match(new RegExp(`${labelRe}\\s*:\\s*([^\\n]+)`, 'i'));
    return m ? m[1].trim() : '';
  };

  const comp = grabLine('Company\\s+Name');
  if (comp && comp !== '-') result['Company Name'] = comp;

  const contact = grabLine('Contact\\s+Person');
  if (contact && contact !== '-') result['Contact Person'] = contact;

  const phoneEmail = grabLine('Phone\\s*\\/\\s*Email');
  if (phoneEmail && phoneEmail !== '-') {
    const parts = phoneEmail.split('|').map(s => s.trim()).filter(s => s && s !== '-');
    parts.forEach(p => {
      if (/@/.test(p)) result.Email = p;
      else if (/\d{6,}/.test(p.replace(/\D/g, ''))) result.Phone = p;
    });
  }

  const siteLoc = grabLine('Site\\s+Location');
  if (siteLoc && siteLoc !== '-') {
    const parts = siteLoc.split(',').map(s => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      result.State = parts.pop();
      result.Location = parts.join(', ');
    } else if (parts.length === 1) {
      result.Location = parts[0];
    }
  }

  const statusOwner = grabLine('Status\\s*\\/\\s*Owner');
  if (statusOwner && statusOwner !== '-') {
    const parts = statusOwner.split('·').map(s => s.trim()).filter(Boolean);
    if (parts[0]) result['Inquiry Status'] = parts[0];
    if (parts[1]) result['Lead Owner'] = parts[1];
    if (parts[2]) result['Lead Source'] = parts[2];
  }

  const rfqDate = grabLine('RFQ\\s+Date');
  if (rfqDate) {
    const mDate = rfqDate.match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})/);
    if (mDate) {
      const months = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
      const mm = months[mDate[2].toLowerCase()];
      if (mm) result.Date = `${mDate[3]}-${mm}-${String(mDate[1]).padStart(2, '0')}`;
    }
  }

  const techHdr = text.match(/TECHNICAL\s+SPECIFICATIONS\s*[—\-–]\s*([^\n]+)/i);
  if (techHdr && techHdr[1]) {
    result['Product Type'] = techHdr[1].trim();
  }

  // Parse known spec labels (pdf-parse separates columns with spaces/tabs)
  const knownSpecLabels = [
    'Equipment / Product Type', 'Capacity & Specifications',
    'Crane Type', 'SWL \\(Capacity\\)', 'Qty \\(Nos\\.\\)', 'Span \\(Width\\)',
    'Travel / Bay Length', 'Height of Lift \\(HOL\\)', 'Control Type', 'Operating Environment',
    'Jib Arm Span', 'Rotation Angle & Type', 'JIB Crane Type', 'Mounting Type',
    'Hoist Trolley', 'Hoist Make', 'Ship / Delivery Location',
    'Capacity', 'Lifting Height', 'Bay Length', 'Columns', 'Monorail Type', 'Type',
    'LCS Height', 'KBK / LCS Height', 'Number of CT', 'Number of Hoists', 'Operation Mode', 'Location'
  ];
  knownSpecLabels.forEach(lblRe => {
    const cleanKey = lblRe.replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/\\\./g, '.');
    const re = new RegExp(`(?:^|\\n)\\s*(?:\\d+\\s+)?${lblRe}\\s+([^\\n]+)`, 'i');
    const m = text.match(re);
    if (m && m[1] && m[1].trim() !== '-') {
      result.specMap[cleanKey] = m[1].trim();
    }
  });

  // Parse Scope pairs (Vendor Scope / Customer Scope)
  const scopeRe = /([A-Za-z0-9 /&().-]+?)\s+(Vendor Scope|Customer Scope|Our Scope)\b/gi;
  let sm;
  while ((sm = scopeRe.exec(text)) !== null) {
    const k = sm[1].replace(/^\d+\s+/, '').trim();
    const v = /customer/i.test(sm[2]) ? 'Customer Scope' : 'Vendor Scope';
    if (k && k.length <= 50) result.scopeMap[k] = v;
  }

  const remM = text.match(/ADDITIONAL\s+REMARKS\s*(?:\/\s*NOTES)?\s*\n([^\n]+)/i);
  if (remM && remM[1] && !/Generated on/i.test(remM[1])) {
    result.Remarks = remM[1].trim();
  }

  if (Object.keys(result.specMap).length) {
    result['Capacity / Specs'] = Object.entries(result.specMap)
      .filter(([k, v]) => v && v !== 'N/A' && !/^(Crane Type|Type|Equipment)/i.test(k))
      .map(([k, v]) => `${k}: ${v}`)
      .join(' | ');
  }

  return result;
}

app.post('/api/rfq/upload-parse', async (req, res) => {
  try {
    const { fileName, dataUrl, text: rawInputText } = req.body || {};
    let extractedText = typeof rawInputText === 'string' ? rawInputText : '';

    if (!extractedText && dataUrl && typeof dataUrl === 'string') {
      const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      const mime = m ? m[1].toLowerCase() : '';
      const base64Body = m ? m[2] : dataUrl.replace(/^data:[^,]+,/, '');
      const buf = Buffer.from(base64Body, 'base64');

      if (mime.includes('pdf') || /\.pdf$/i.test(fileName || '')) {
        const { PDFParse } = require('pdf-parse');
        const parser = new PDFParse({ data: buf });
        const parsedPdf = await parser.getText();
        extractedText = (parsedPdf && parsedPdf.text) ? parsedPdf.text : '';
      } else {
        extractedText = buf.toString('utf8');
      }
    }

    if (!extractedText || !extractedText.trim()) {
      return res.status(400).json({ error: 'Could not extract readable text from the uploaded RFQ file. If it is a scanned PDF or image, please upload it as an image (PNG/JPG) for OCR.' });
    }

    const parsed = parseMalgudiRfqPdfText(extractedText);
    res.json({ success: true, text: extractedText, parsed, isMalgudiPdf: Boolean(parsed.isMalgudiPdf) });
  } catch (err) {
    console.error('[API] Error uploading/parsing RFQ file:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── API: REMINDERS - QUOTATION REQUIRED ──────────────────
app.route('/api/reminders/quotation-req').get(quotationReminder).post(quotationReminder);
function quotationReminder(req, res) {
  try {
    const activeYear = req.query.year || '2026-2027';
    const data = leadDb.getLeads(activeYear) || [];
    let rfqLeads = data.filter(l => LeadStages.stage(l) === 'QUOTATION REQ.');
    if (req.method === 'POST') {
      if (!Array.isArray(req.body?.ids)) return res.status(400).json({error: 'Lead IDs required'});
      const selected = new Set(req.body.ids);
      rfqLeads = rfqLeads.filter(lead => selected.has(lead.id));
    } else if (!rfqLeads.length) {
      rfqLeads = leadSync.getRFQList();
    }

    const summary = leadSync.buildQuotationReqWhatsAppSummary(rfqLeads);

    const subject = `Pending Quotations List (${summary.count} RFQs) — Malgudi Cranes`;
    const mailtoUrl = `mailto:sales@malgudicranes.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(summary.text)}`;

    res.json({
      success: true,
      count: summary.count,
      summaryText: summary.text,
      whatsappUrl: summary.encodedUrl,
      mailtoUrl,
      leads: rfqLeads
    });
  } catch (err) {
    console.error('[API] Error generating quotation req reminders:', err);
    res.status(500).json({ error: err.message });
  }
}

// ── API: REMINDERS - QUOTATION SHARED FOLLOW-UP ──────────
app.get('/api/reminders/quotation-shared', (req, res) => {
  try {
    const activeYear = req.query.year || '2026-2027';
    const data = leadDb.getLeads(activeYear) || [];
    const followUps = leadSync.buildQuotationSharedFollowUps(data);
    res.json({
      success: true,
      count: followUps.length,
      leads: followUps
    });
  } catch (err) {
    console.error('[API] Error generating quotation shared follow-ups:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/sales', (req, res) => {
  let dataSource = 'api';
  let data = readExcel('Sales.xlsx', 'Sales');
  if (!data || !data.length) {
    data = readJSON('sales.json');
    dataSource = 'sample';
  }
  res.json({ total: data ? data.length : 0, data: data || [], source: dataSource });
});

// ── API: SALES UPLOADED INVOICES & POs ───────────────────
app.get('/api/sales/docs', (req, res) => {
  try {
    salesDocs.ensureExcelPOsSeeded();
    const items = salesDocs.loadSalesDocs();
    res.json({ success: true, count: items.length, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/sales/history/:fy', (req, res) => {
  const user = sessionUser(req);
  if (!user || !hubUsersDb.getUsersMap()[user]?.pages?.includes('sales')) {
    return res.status(401).json({ message:'Sign in to Sales to load historical records.' });
  }
  if (!/^\d{4}-\d{4}$/.test(req.params.fy)) return res.status(400).json({message:'Choose a financial year.'});
  res.json(localWorkbooks.readHistory(req.params.fy) || {rows:[]});
});

app.post('/api/sales/docs/sync-excel', (req, res) => {
  try {
    const result = salesDocs.syncMasterPOsToSalesDocs(true);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sales/docs/bulk-import', (req, res) => {
  try {
    const result = salesDocs.bulkImportInvoices(req.body || {});
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sales/docs/parse', async (req, res) => {
  try {
    const { dataUrl, fileName, docType, currency, gstMode } = req.body || {};
    let buf = null;
    if (dataUrl && typeof dataUrl === 'string') {
      const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (m) buf = Buffer.from(m[2], 'base64');
    }
    const parsed = await salesDocs.parseSalesDocFile(buf, fileName || 'doc.pdf', docType || '', { currency, gstMode });
    res.json({ success: true, parsed });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sales/docs', (req, res) => {
  try {
    const item = salesDocs.addSalesDoc(req.body || {});
    res.json({ success: true, item });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

app.patch('/api/sales/docs/:id', (req, res) => {
  try {
    const updated = salesDocs.updateSalesDoc(req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Document not found' });
    res.json({ success: true, item: updated });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

app.get('/api/sales/docs/report', async (req, res) => {
  try {
    const format = String(req.query.format || 'pdf').toLowerCase();
    const opts = {
      docType: req.query.docType || 'ALL',
      poStatus: req.query.poStatus || '',
      invoiceStatus: req.query.invoiceStatus || '',
      entity: req.query.entity || '',
      includeSheet: req.query.includeSheet === '1' || req.query.includeSheet === 'true'
    };
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'docx' || format === 'word' || format === 'doc') {
      const html = salesDocs.renderSalesDocsReportWordHtml(opts);
      res.setHeader('Content-Type', 'application/msword');
      res.setHeader('Content-Disposition', `attachment; filename="Malgudi_PO_Invoice_Report_${stamp}.doc"`);
      return res.send(html);
    }
    const pdfBuf = await salesDocs.generateSalesDocsReportPdf(opts);
    const disp = req.query.inline === '1' ? 'inline' : 'attachment';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disp}; filename="Malgudi_PO_Invoice_Report_${stamp}.pdf"`);
    res.send(pdfBuf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/sales/docs/:id/file', (req, res) => {
  try {
    const info = salesDocs.getSalesDocFilePath(req.params.id);
    if (!info) return res.status(404).send('Document file not found');
    const ext = path.extname(info.fileName || info.fp).toLowerCase();
    if (ext === '.pdf') res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${path.basename(info.fileName)}"`);
    fs.createReadStream(info.fp).pipe(res);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.delete('/api/sales/docs/:id', (req, res) => {
  try {
    const ok = salesDocs.deleteSalesDoc(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Document not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: PROJECTS ────────────────────────────────────────
app.get('/api/sales/master-pos', (req, res) => {
  try {
    const data = salesDocs.getLiveMasterPOs();
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── API: SERVICES ────────────────────────────────────────
app.get('/api/services', (req, res) => {
  const data = readExcel('Services.xlsx', 'Services') || readJSON('services.json');
  if (!data) return res.json({ total: 0, data: [], source: 'sample' });
  res.json({ total: data.length, data, source: 'api' });
});

// ── API: DESIGN ──────────────────────────────────────────
app.get('/api/design', (req, res) => {
  const data = readExcel('Design.xlsx', 'Design') || readJSON('design.json');
  if (!data) return res.json({ total: 0, data: [], source: 'sample' });
  res.json({ total: data.length, data, source: 'api' });
});

// ── API: ACCOUNTS ────────────────────────────────────────
app.get('/api/accounts', (req, res) => {
  const data = readExcel('Accounts.xlsx', 'Accounts') || readJSON('accounts.json');
  if (!data) return res.json({ total: 0, data: [], source: 'sample' });
  res.json({ total: data.length, data, source: 'api' });
});

// ── HEALTH CHECK ─────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', version: '2.0', timestamp: new Date().toISOString() });
});

// ── CATCHALL → serve index.html ──────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ── START ────────────────────────────────────────────────
app.listen(PORT, '0.0.0.0', () => {
  console.log('\n🏗️  ═══════════════════════════════════════════');
  console.log(`    MALGUDI CRANES BI HUB — v2.0`);
  console.log('    ═══════════════════════════════════════════');
  console.log(`\n🚀  Server running at: http://localhost:${PORT}`);
  console.log(`📁  Data folder: ${DATA_DIR}`);
  
  // Check which data files exist
  if (fs.existsSync(DATA_DIR)) {
    const files = fs.readdirSync(DATA_DIR);
    if (files.length) {
      console.log(`\n📊  Data files found:`);
      files.forEach(f => console.log(`     ✅  ${f}`));
    } else {
      console.log(`\n⚠️   No data files in ${DATA_DIR}`);
      console.log(`     → Drop your Excel files there (Lead Tracker.xlsx, etc.)`);
      console.log(`     → Or use Google Sheets (see SETUP_GUIDE.md)`);
    }
  }

  // Find local IP for LAN sharing
  const { networkInterfaces } = require('os');
  const nets = networkInterfaces();
  const lanIPs = [];
  for (const iface of Object.values(nets)) {
    for (const net of iface) {
      if (net.family === 'IPv4' && !net.internal) lanIPs.push(net.address);
    }
  }
  if (lanIPs.length) {
    console.log(`\n🌐  Share with office (same WiFi):`);
    lanIPs.forEach(ip => console.log(`     📡  http://${ip}:${PORT}`));
  }
  
  console.log('\n📖  Docs: see SETUP_GUIDE.md');
  console.log('     Press Ctrl+C to stop\n');
});
