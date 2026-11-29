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
const XLSX     = require('xlsx');
const leadSync = require('./leadSync');
const leadDb   = require('./leadDb');
const notifier = require('./notifier');
require('dotenv').config();

const app  = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

// ── MIDDLEWARE ──────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});
app.use(express.static(path.join(__dirname, '../frontend')));  // serve frontend

// ── PATHS ───────────────────────────────────────────────
const DATA_DIR = path.join(__dirname, 'data');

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
app.post('/api/auth/send-otp', async (req, res) => {
  try {
    const result = await notifier.sendOtpEmail(req.body.email);
    res.json({ success: true, ...result });
  } catch (err) {
    console.error('[API] Send OTP error:', err);
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/verify-otp', (req, res) => {
  const result = notifier.verifyOtp(req.body.email, req.body.otp);
  if (!result.verified) return res.status(400).json({ success: false, ...result });
  res.json({ success: true, verified: true });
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

app.post('/api/rfq', async (req, res) => {
  try {
    const result = leadSync.addRFQ(req.body);
    const inboxItem = leadDb.addIncomingRfq({
      ...req.body,
      sharedBy: req.body.sharedBy || req.body['Lead Owner'] || 'Website RFQ'
    });
    // Fire automated Email (sales@malgudicranes.com + Customer Ack) & optional WhatsApp Business API
    const notifications = await notifier.sendRfqNotifications(result.rfq);
    res.json({ ...result, inboxItem, notifications });
  } catch (err) {
    console.error('[API] Error saving RFQ:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── API: INCOMING RFQ INBOX (SALES POPUP -> MOVE TO NEW LEAD) ─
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
    const item = leadDb.addIncomingRfq(req.body);
    res.json({ success: true, item });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rfqs/pending/:id/accept', (req, res) => {
  try {
    const created = leadDb.acceptIncomingRfq(req.params.id, req.body || {});
    if (!created) return res.status(404).json({ error: 'Incoming RFQ not found' });
    res.json({ success: true, lead: created });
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

app.get('/api/rfq/download', (req, res) => {
  const stdFp = path.join(DATA_DIR, 'RFQ_Standardized.xlsx');
  const fp = fs.existsSync(stdFp) ? stdFp : path.join(DATA_DIR, 'RFQ.xlsx');
  if (fs.existsSync(fp)) {
    res.download(fp, 'RFQ.xlsx');
  } else {
    res.status(404).send('RFQ.xlsx not found');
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

// ── API: ATTACH & SERVE QUOTATION FILE FOR ERP & WEB VIEW ──
app.post('/api/leads/:idOrSr/quotation-file', (req, res) => {
  try {
    const { dataUrl, fileName, filename, year } = req.body;
    const updated = leadDb.attachQuotationFile(req.params.idOrSr, dataUrl, fileName || filename, year || '2026-2027');
    if (!updated) return res.status(404).json({ error: 'Lead not found' });
    res.json({ success: true, lead: updated, fileName: updated['Quotation File Name'] });
  } catch (err) {
    console.error('[API] Error attaching quotation file:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/leads/:idOrSr/quotation-file', (req, res) => {
  try {
    const all = leadDb.getLeads('all');
    const found = all.find(l => l.id === req.params.idOrSr || String(l.Sr) === String(req.params.idOrSr));
    if (!found || !found['Quotation File']) {
      return res.status(404).send('No quotation file attached for this lead');
    }
    const fp = path.join(leadDb.QUOT_DIR, found['Quotation File']);
    if (!fs.existsSync(fp)) return res.status(404).send('Quotation file missing on disk');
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

// ── API: REMINDERS - QUOTATION REQUIRED ──────────────────
app.get('/api/reminders/quotation-req', (req, res) => {
  try {
    const activeYear = req.query.year || '2026-2027';
    const data = leadDb.getLeads(activeYear) || [];
    let rfqLeads = data.filter(l => String(l['Inquiry Status'] || '').toUpperCase().includes('QUOTATION REQ'));
    if (!rfqLeads.length) {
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
});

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

// ── API: PROJECTS ────────────────────────────────────────
app.get('/api/projects', (req, res) => {
  const data = readExcel('Projects.xlsx', 'Projects') || readJSON('projects.json');
  if (!data) return res.json({ total: 0, data: [], source: 'sample' });
  res.json({ total: data.length, data, source: 'api' });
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
  const files = fs.existsSync(DATA_DIR) ? fs.readdirSync(DATA_DIR) : [];
  res.json({ status: 'ok', version: '2.0', dataFiles: files, timestamp: new Date().toISOString() });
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
