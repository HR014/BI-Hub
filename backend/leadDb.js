/**
 * Malgudi Cranes — JSON Lead Tracker Database Engine
 * Stores all Lead Tracker records in backend/data/lead_tracker_db.json
 * NEVER writes to or locks original Lead Tracker.xlsx.
 * Supports:
 *  - Safe one-time / manual read-only import from Lead Tracker.xlsx + RFQ_Standardized.xlsx
 *  - Direct web Add Lead, Inline Status Change, Quotation Shared Value & Order Value (Order Received) edits
 *  - Quotation file attachment storage (backend/data/quotations/) for future ERP linking
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const XLSX = require('xlsx');
const { saveUploadedQuotation } = require('./quotationFiles');
const { leadsForSavedQuotation, leadForFolderPdf } = require('./quotationLinks');
const { PDFParse } = require('pdf-parse');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'lead_tracker_db.json');
const EXCEL_FILE = require('./leadTrackerFile').leadTrackerFile();
const RFQ_FILE = path.join(DATA_DIR, 'RFQ_Standardized.xlsx');
const QUOT_DIR = path.join(DATA_DIR, 'quotations');
const SHARED_QUOT_DIR = 'Y:\\PC2\\2026-27 Malgudi Pvt Ltd';
const PO_DIR = path.join(DATA_DIR, 'pos');

function getQuotSaveDir() {
  try {
    if (fs.existsSync(SHARED_QUOT_DIR)) return SHARED_QUOT_DIR;
  } catch {}
  return QUOT_DIR;
}

function resolveQuotFilePath(fileName) {
  if (!fileName) return null;
  try {
    const sharedPath = path.join(SHARED_QUOT_DIR, fileName);
    if (fs.existsSync(sharedPath)) return sharedPath;
  } catch {}
  const localPath = path.join(QUOT_DIR, fileName);
  if (fs.existsSync(localPath)) return localPath;
  // Folders set in Admin (Sales and Service, including their year sub-folder)
  for (const dir of extraQuotDirs()) {
    const p = path.join(dir, fileName);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

let extraQuotDirs = () => [];
function setExtraQuotationDirs(fn) { extraQuotDirs = fn; }

// Point a lead at a PDF that is already in a quotation folder. Never writes the PDF itself.
function linkQuotationToLead(lead, fileName) {
  if (lead['Quotation File'] === fileName) return false;
  if (lead['Quotation File']) {
    lead['Quotation History'] = lead['Quotation History'] || [];
    lead['Quotation History'].push({
      quotationNo: lead['Quotation No'] || '',
      quotationDate: lead['Quotation Date'] || '',
      quotationSharedValue: lead['Quotation Shared Value'] || 0,
      file: lead['Quotation File'],
      fileName: lead['Quotation File Name'] || '',
      revision: lead['Quotation Revision'] || 'R0',
      archivedAt: new Date().toISOString()
    });
  }
  lead['Quotation File'] = fileName;
  lead['Quotation File Name'] = fileName;
  if (!lead['Quotation Date']) lead['Quotation Date'] = extractDateFromName(fileName) || '';
  lead.updatedAt = new Date().toISOString();
  return true;
}

/** Link a PDF the ERP has just saved. Returns how many leads now point at it. */
function linkSavedQuotation({ fileName, quoteNo, refs, customerName, quotationSharedValue }) {
  const db = loadDb();
  const targets = leadsForSavedQuotation(db.leads, { quoteNo, refs, customerName, currentFy: getCurrentFY() });
  let changed = 0;
  for (const lead of targets) {
    if (!linkQuotationToLead(lead, fileName)) continue;
    if (!lead['Quotation No'] && quoteNo) lead['Quotation No'] = quoteNo;
    if (!Number(lead['Quotation Shared Value']) && Number(quotationSharedValue) > 0) lead['Quotation Shared Value'] = Number(quotationSharedValue);
    changed++;
  }
  if (changed) saveDb(db);
  return targets.length;
}

/** Link PDFs found in the folders to leads that have no quotation file yet. */
function linkFolderQuotations(files) {
  const db = loadDb();
  const used = new Set(db.leads.map(l => String(l['Quotation File'] || '').toLowerCase()).filter(Boolean));
  let linked = 0;
  for (const { fileName, isService } of files) {
    if (used.has(fileName.toLowerCase())) continue;
    const lead = leadForFolderPdf(db.leads, fileName, isService);
    if (lead && linkQuotationToLead(lead, fileName)) { used.add(fileName.toLowerCase()); linked++; }
  }
  if (linked) saveDb(db);
  return linked;
}
const ATTACH_DIR = path.join(DATA_DIR, 'attachments');
const INBOX_FILE = path.join(DATA_DIR, 'incoming_rfqs.json');

if (!fs.existsSync(QUOT_DIR)) {
  fs.mkdirSync(QUOT_DIR, { recursive: true });
}
if (!fs.existsSync(PO_DIR)) {
  fs.mkdirSync(PO_DIR, { recursive: true });
}
if (!fs.existsSync(ATTACH_DIR)) {
  fs.mkdirSync(ATTACH_DIR, { recursive: true });
}

function getCurrentFY() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  return m >= 4 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

function cleanHeader(h) {
  return String(h || '').replace(/\s+/g, ' ').trim();
}

function normalizePhone(raw) {
  const s = String(raw || '').replace(/[\u200B\s\-()]/g, '').trim();
  if (!s || s === '0' || s === '-') return '';
  const digits = s.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.length >= 10 ? digits : s;
}

function normalizeDate(value) {
  const rawStr = String(value || '').trim();
  const numVal = typeof value === 'number' ? value : (/^\d{5}(?:\.\d+)?$/.test(rawStr) ? Number(rawStr) : NaN);
  if (!isNaN(numVal) && numVal > 20000 && numVal < 100000) {
    const parsed = XLSX.SSF.parse_date_code(numVal);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  if (value instanceof Date && !isNaN(value)) return value.toISOString().slice(0, 10);
  const raw = rawStr;
  if (!raw || /^req\s*date$/i.test(raw)) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const m = raw.match(/^(\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\d{2,4})$/);
  if (m) {
    const months = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
    const month = months[m[2].slice(0, 3).toLowerCase()];
    const year = Number(m[3].length === 2 ? `20${m[3]}` : m[3]);
    if (month !== undefined) return new Date(Date.UTC(year, month, Number(m[1]))).toISOString().slice(0, 10);
  }
  const dt = new Date(raw);
  return isNaN(dt) ? raw : dt.toISOString().slice(0, 10);
}

/** Extract YYYY-MM-DD from a quotation number or filename such as 460-R3-TATA AUTOCOMP-JC-1MT-25-Nov-26. */
function extractDateFromName(text) {
  const m = String(text || '').match(/(\d{1,2}[-/\s]+[A-Za-z]{3,}[-/\s]+\d{2,4}|\d{1,2}[-/]\d{1,2}[-/]20\d{2})/);
  const d = m ? normalizeDate(m[1]) : '';
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
}

function normalizeLead(row, fyTag) {
  const compact = {};
  Object.entries(row).forEach(([k, v]) => {
    if (!k.startsWith('__EMPTY')) compact[cleanHeader(k).toLowerCase()] = v;
  });
  const pick = (...keys) => {
    for (const k of keys) {
      const v = compact[cleanHeader(k).toLowerCase()];
      if (v !== undefined && v !== null && String(v).trim() !== '') return v;
    }
    return '';
  };

  const status = String(pick('Inquiry Status', 'Status', 'Lead Status')).trim();
  const qNo = String(pick('Quotation No', 'Quote No', 'Quotation Number')).trim();
  const expVal = pick('Quotation Shared Value', 'Expected Order Value', 'Quotation Value');
  const ordVal = pick('Order Value', 'Order Received Value', 'PO Value');

  // If status is WON/CONFIRMED and Order Value is present, keep it; otherwise keep both distinct
  return {
    id: row.id || `${fyTag}_${pick('Sr', 'Sr no', 'Sr No') || Date.now()}`,
    FY: row.FY || fyTag || getCurrentFY(),
    Sr: Number(pick('Sr', 'Sr no', 'Sr No', 'SR NO', 'S.No', 'Serial No')) || pick('Sr', 'Sr no') || '',
    Date: normalizeDate(pick('Date', 'Lead Date', 'Inquiry Date')),
    'Company Name': String(pick('Company Name', 'Company', 'Customer Name', 'Client Name')).trim().toUpperCase(),
    Location: String(pick('Location', 'City', 'Place')).trim(),
    State: String(pick('State', 'States', 'Others', 'STATE')).trim(),
    'Product Type': String(pick('Product Type', 'Product', 'Product/Service')).trim(),
    'Capacity / Specs': String(pick('Capacity / Specs', 'Capacity', 'Specs', 'Requirement')).trim(),
    Phone: String(pick('Phone', 'Mobile', 'Contact No', 'Contact Number')).trim(),
    Email: String(pick('Email', 'Mail')).trim(),
    'Inquiry Status': status || 'QUOTATION REQ.',
    'Contact Person': String(pick('Contact Person', 'Contact', 'Person')).trim(),
    'Lead Source': String(pick('Lead Source', 'Source', 'Channel')).trim(),
    'Lead Owner': String(pick('Lead Owner', 'Owner', 'Sales Person', 'Salesperson')).trim(),
    'Quotation No': qNo,
    'Quotation Date': normalizeDate(pick('Quotation Date', 'Quote Date')) || extractDateFromName(qNo),
    'Quotation Shared Value': expVal !== '' ? expVal : (status.toUpperCase().includes('QUOTATION') ? ordVal : ''),
    'Expected Order Value': expVal !== '' ? expVal : ordVal,
    'Order Value': status.toUpperCase().includes('WON') || status.toUpperCase().includes('CONFIRMED') || status.toUpperCase().includes('PO') ? (ordVal || '') : (row['Order Value'] || ''),
    'PO Date': normalizeDate(pick('PO Date', 'PO DATE', 'PO DAT', 'Purchase Order Date', 'Order Date')),
    'Quotation Status': String(pick('Quotation Status', 'Quote Status')).trim(),
    'Order Loss Analysis': String(pick('Order Loss Analysis', 'Order loss Analysis', 'Loss Analysis', 'Order Loss', 'Order Analysis')).trim(),
    Remarks: String(pick('Remarks', 'Remark', 'Notes')).trim(),
    'Quotation File': row['Quotation File'] || '',
    'Quotation File Name': row['Quotation File Name'] || '',
    ...(row.rfqDetails && typeof row.rfqDetails === 'object' ? { rfqDetails: row.rfqDetails } : {}),
    updatedAt: row.updatedAt || new Date().toISOString()
  };
}

/**
 * Read-only import from Lead Tracker.xlsx + RFQ_Standardized.xlsx into JSON DB
 * Never modifies original Excel files!
 */
function importFromExcelReadOnly() {
  const db = { lastImportedAt: new Date().toISOString(), leads: [] };
  let uidCounter = 1;

  if (fs.existsSync(EXCEL_FILE)) {
    const wb = XLSX.readFile(EXCEL_FILE);
    wb.SheetNames.forEach(sheetName => {
      const isFY = /^\d{2,4}-\d{2,4}$/.test(sheetName.trim());
      const isMain = sheetName.trim().toLowerCase() === 'lead tracker';
      if (isFY || isMain) {
        const fy = isFY ? sheetName.trim() : getCurrentFY();
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
        rows.forEach(r => {
          const norm = normalizeLead(r, fy);
          if (norm.Sr || norm.Date || norm['Company Name']) {
            norm.id = `L_${fy}_${norm.Sr || uidCounter++}`;
            db.leads.push(norm);
          }
        });
      }
    });
  }

  // Also merge any RFQs from RFQ_Standardized.xlsx for current FY if not already present by Company+Date
  if (fs.existsSync(RFQ_FILE)) {
    try {
      const rwb = XLSX.readFile(RFQ_FILE);
      const rrows = XLSX.utils.sheet_to_json(rwb.Sheets[rwb.SheetNames[0]], { defval: '' });
      const currentFY = getCurrentFY();
      const existingKeys = new Set(db.leads.map(l => `${l['Company Name'].toLowerCase()}|${l.Date}`));
      let maxSr = db.leads.filter(l => l.FY === currentFY).reduce((m, l) => Math.max(m, Number(l.Sr) || 0), 0);

      rrows.forEach(r => {
        const norm = normalizeLead(r, currentFY);
        const key = `${norm['Company Name'].toLowerCase()}|${norm.Date}`;
        if (norm['Company Name'] && !existingKeys.has(key)) {
          maxSr++;
          norm.Sr = maxSr;
          norm.id = `L_${currentFY}_${maxSr}`;
          db.leads.push(norm);
          existingKeys.add(key);
        }
      });
    } catch (e) {
      console.warn('[LeadDB] RFQ merge skipped:', e.message);
    }
  }

  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  console.log(`[LeadDB] Imported ${db.leads.length} leads into lead_tracker_db.json (read-only from Excel)`);
  return db;
}

function loadDb() {
  if (!fs.existsSync(DB_FILE)) {
    return importFromExcelReadOnly();
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (parsed && Array.isArray(parsed.leads)) return parsed;
  } catch (e) {
    console.error('[LeadDB] Corrupt JSON, re-importing:', e.message);
  }
  return importFromExcelReadOnly();
}

function saveDb(db) {
  db.lastUpdatedAt = new Date().toISOString();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function getLeads(fy = 'all') {
  const db = loadDb();
  if (!fy || fy === 'all') return db.leads;
  return db.leads.filter(l => l.FY === fy);
}

function addLead(leadPayload) {
  const db = loadDb();
  const fy = leadPayload.FY || getCurrentFY();
  const fyLeads = db.leads.filter(l => l.FY === fy);
  const maxSr = fyLeads.reduce((m, l) => Math.max(m, Number(l.Sr) || 0), 0);
  const nextSr = maxSr + 1;

  const newLead = normalizeLead({
    ...leadPayload,
    Sr: nextSr,
    FY: fy,
    Date: leadPayload.Date || new Date().toISOString().slice(0, 10),
    'Inquiry Status': leadPayload['Inquiry Status'] || 'QUOTATION REQ.'
  }, fy);
  newLead.id = `L_${fy}_${nextSr}_${Date.now().toString().slice(-4)}`;

  db.leads.push(newLead);
  saveDb(db);
  return newLead;
}

function updateLead(idOrSr, updates, fy) {
  const db = loadDb();
  const idx = db.leads.findIndex(l =>
    l.id === idOrSr || (String(l.Sr) === String(idOrSr) && (!fy || fy === 'all' || l.FY === fy))
  );
  if (idx === -1) return null;

  const current = db.leads[idx];
  const merged = { ...current, ...updates, updatedAt: new Date().toISOString() };
  if (updates.Date !== undefined) merged.Date = normalizeDate(updates.Date);
  if (updates['Quotation Date'] !== undefined) merged['Quotation Date'] = normalizeDate(updates['Quotation Date']);
  if (updates['PO Date'] !== undefined) merged['PO Date'] = normalizeDate(updates['PO Date']);
  if (updates['Quotation No'] !== undefined && updates['Quotation Date'] === undefined) {
    const inferredQDate = extractDateFromName(updates['Quotation No']);
    if (inferredQDate) merged['Quotation Date'] = inferredQDate;
  }

  // Keep Expected Order Value synced with Quotation Shared Value for analytics compatibility
  if (updates['Quotation Shared Value'] !== undefined) {
    merged['Expected Order Value'] = updates['Quotation Shared Value'];
  }
  if (updates['Order Value'] !== undefined) {
    merged['Order Value'] = updates['Order Value'];
  }

  db.leads[idx] = merged;
  saveDb(db);
  syncLeadsToRfqs([merged], updates);
  return merged;
}

function extractTextFromPdfBuffer(buf) {
  let text = '';
  const raw = buf.toString('latin1');
  // 1. Decompress FlateDecode streams
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m;
  while ((m = streamRe.exec(raw)) !== null) {
    const chunk = Buffer.from(m[1], 'latin1');
    try {
      const inflated = zlib.inflateSync(chunk).toString('latin1');
      const lit = inflated.match(/\(([^()]{1,200})\)/g);
      if (lit) text += ' ' + lit.map(s => s.slice(1, -1)).join(' ');
    } catch {
      const lit = m[1].match(/\(([^()]{1,200})\)/g);
      if (lit) text += ' ' + lit.map(s => s.slice(1, -1)).join(' ');
    }
  }
  return text.replace(/\\[()\\]/g, ' ').replace(/\s+/g, ' ').trim();
}

function quotationValueBeforeGst(text) {
  const compactText = text.replace(/\s+/g, ' ');
  const amount = '(?:INR|Rs\\.?|₹)?[ \\t]*([\\d,]+(?:\\.\\d{1,2})?)';
  const readAmount = (label) => {
    const matches = [...compactText.matchAll(new RegExp(label + '[ \\t]*[:–-]?[ \\t]*' + amount, 'gi'))];
    const value = matches.at(-1)?.[1];
    return value == null ? null : Number(value.replace(/,/g, ''));
  };

  const explicit = readAmount('(?:taxable[ \\t]+(?:value|amount)|(?:grand[ \\t]+|project[ \\t]+)?total[ \\t]*\\(?[ \\t]*(?:before|excluding|excl\\.?)[ \\t]+GST[ \\t]*\\)?)');
  if (explicit != null) return explicit;

  const gst = readAmount('(?:CGST[ \\t]*\\+[ \\t]*SGST|IGST|GST)[ \\t]*@[ \\t]*\\d+(?:\\.\\d+)?[ \\t]*%');
  const total = readAmount('grand[ \\t]+total[ \\t]*(?:\\(incl\\.?[ \\t]+GST\\))?');
  if (gst != null && total != null && total >= gst) return Math.round((total - gst) * 100) / 100;

  const basic = readAmount('(?:project[ \\t]+cost|sub[ \\t]*total)[ \\t]*(?:\\(basic[ \\t]+ex[- \\t]*works\\))?');
  const packing = readAmount('packing[ \\t]*(?:&|and)[ \\t]*forwarding');
  return basic == null ? 0 : Math.round((basic + (packing ?? 0)) * 100) / 100;
}

async function extractQuotationMeta(buf, originalName) {
  let pdfText = '';
  if (/\.pdf$/i.test(originalName || '')) {
    try {
      const parser = new PDFParse({ data: buf });
      const parsed = await parser.getText();
      pdfText = parsed && parsed.text ? parsed.text : '';
    } catch {
      try { pdfText = extractTextFromPdfBuffer(buf); } catch {}
    }
  }
  // Quotation No from PDF text (REF: / OUR OFFER NO. / Quotation No) or filename
  let quotationNo = '';
  const qNoMatch = pdfText.match(/(?:REF\s*:\s*|OUR\s+OFFER\s+NO\.?\s*|Quotation\s*No\.?|Quote\s*No\.?)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\s\/\-_]{2,50}?)(?=\s*(?:DT:|Date|\r|\n|$))/i);
  if (qNoMatch) quotationNo = qNoMatch[1].trim();
  else if (originalName) {
    quotationNo = String(originalName).replace(/\.[^.]+$/, '').replace(/[_]+/g, '-').slice(0, 50);
  }

  const quotationSharedValue = quotationValueBeforeGst(pdfText);

  return { quotationNo, quotationSharedValue };
}

async function parseQuotationDetails(buf, originalName) {
  let pdfText = '';
  if (buf && /\.pdf$/i.test(originalName || '')) {
    try {
      const parser = new PDFParse({ data: buf });
      const parsed = await parser.getText();
      pdfText = parsed && parsed.text ? parsed.text : '';
    } catch {
      try { pdfText = extractTextFromPdfBuffer(buf); } catch {}
    }
  }
  const meta = buf ? await extractQuotationMeta(buf, originalName) : { quotationNo: '', quotationSharedValue: 0 };

  // Parse filename pattern e.g. "601-APEX_HEAVY-10T_SGEOT--30-Nov-26.pdf" or "588-R1-ZENITH-3MT_PG-30-Nov-26.pdf"
  const baseName = String(originalName || '').replace(/\.[^.]+$/, '').replace(/^Quote_Sr\d+_\d+_/i, '');
  const cleanTokens = baseName.replace(/--+/g, '-').split('-').map(s => s.trim()).filter(Boolean);
  let fileQuoteNo = '';
  let fileCompany = '';
  let fileProduct = '';
  if (cleanTokens.length >= 2 && /^\d{1,5}$/.test(cleanTokens[0])) {
    fileQuoteNo = cleanTokens[0];
    let idx = 1;
    if (/^R\d+$/i.test(cleanTokens[idx])) {
      fileQuoteNo = `${cleanTokens[0]}-${cleanTokens[idx].toUpperCase()}`;
      idx++;
    }
    if (cleanTokens[idx]) fileCompany = cleanTokens[idx].replace(/_/g, ' ').trim();
    if (cleanTokens[idx + 1] && !/^\d{1,2}$/.test(cleanTokens[idx + 1])) {
      fileProduct = cleanTokens[idx + 1].replace(/_/g, ' ').trim();
    }
  }

  // Extract Company Name from PDF text ("M/s ..." or "To, ...")
  let companyName = '';
  const msMatch = pdfText.match(/(?:M\/s\.?|To\s*[:,]?)\s*\n?\s*([A-Z0-9][A-Za-z0-9\s&.,'()\-]{2,70})/i);
  if (msMatch) {
    companyName = msMatch[1].split(/\r?\n/)[0].replace(/,\s*$/, '').trim();
  }
  if (!companyName || /malgudi|pcntda|bhosari|plot\s*no|sector|r\s*no\.|maharashtra|4110/i.test(companyName)) {
    companyName = fileCompany || '';
  }

  // Contact Person
  let contactPerson = '';
  const attnM = pdfText.match(/(?:Kind\s*Attn\.?|Attn\.?|Contact\s*Person)\s*[:\-]?\s*([^\n\r]{2,50})/i);
  if (attnM) contactPerson = attnM[1].replace(/^(?:Mr\.?|Ms\.?|Mrs\.?|Shri)\s*/i, '').trim();

  // Phone & Email
  const emailM = pdfText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
  const email = emailM.find(e => !/malgudicranes/i.test(e)) || '';
  const phoneM = pdfText.match(/(?:\+91[\s-]?)?[6-9]\d{9}/g) || [];
  const phone = phoneM.find(p => !/8956947817|89569\s*47817/.test(p.replace(/\s+/g, ''))) || '';

  // Subject / Product / Specs
  let subject = '';
  const subM = pdfText.match(/(?:Sub(?:ject)?|Offer\s*for|Quotation\s*for)\s*[:\-]\s*([^\n\r]{3,120})/i);
  if (subM) subject = subM[1].trim();

  let productType = 'EOT Crane';
  const prodSrc = `${subject} ${fileProduct} ${baseName}`.toLowerCase();
  if (/kbk|lcs|light\s*crane/.test(prodSrc)) productType = 'LCS';
  else if (/monorail/.test(prodSrc)) productType = 'Monorail System';
  else if (/jib/.test(prodSrc)) productType = 'Jib Crane';
  else if (/goliath/.test(prodSrc)) productType = 'Goliath';
  else if (/gantry|\bpg\b/.test(prodSrc)) productType = 'Portable Gantry Crane';
  else if (/dg|double\s*girder/.test(prodSrc)) productType = 'Double Girder EOT Crane';
  else if (/sg|single\s*girder|sgeot/.test(prodSrc)) productType = 'Single Girder EOT Crane';
  else if (/hoist/.test(prodSrc)) productType = 'Electric Hoist';

  const quotationDate = extractDateFromName(originalName) || extractDateFromName(meta.quotationNo) || new Date().toISOString().slice(0, 10);
  const quotationNo = meta.quotationNo || fileQuoteNo || baseName.slice(0, 40);

  return {
    companyName: companyName.toUpperCase(),
    contactPerson,
    phone: normalizePhone(phone),
    email,
    productType,
    capacitySpecs: subject || fileProduct || '',
    quotationNo,
    quotationDate,
    quotationSharedValue: meta.quotationSharedValue || 0,
    fileName: originalName || ''
  };
}

async function createLeadFromQuotation({ fileName, dataUrl, filePath, year, ...overrides } = {}) {
  let buf = null;
  let origName = fileName || (filePath ? path.basename(filePath) : 'quotation.pdf');
  if (filePath && fs.existsSync(filePath)) {
    buf = fs.readFileSync(filePath);
  } else if (dataUrl && typeof dataUrl === 'string') {
    const matches = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!matches) throw new Error('Invalid base64 quotation payload');
    buf = Buffer.from(matches[2], 'base64');
  } else {
    throw new Error('No quotation file provided');
  }

  const parsed = await parseQuotationDetails(buf, origName);
  const company = String(overrides.companyName || overrides['Company Name'] || parsed.companyName || '').trim().toUpperCase();
  if (!company) throw new Error('Could not detect Company Name — please enter Company Name.');

  const lead = addLead({
    FY: year || getCurrentFY(),
    Date: overrides.date || overrides.Date || parsed.quotationDate || new Date().toISOString().slice(0, 10),
    'Company Name': company,
    'Contact Person': overrides.contactPerson ?? overrides['Contact Person'] ?? parsed.contactPerson,
    Phone: overrides.phone ?? overrides.Phone ?? parsed.phone,
    Email: overrides.email ?? overrides.Email ?? parsed.email,
    Location: overrides.location ?? overrides.Location ?? '',
    State: overrides.state ?? overrides.State ?? '',
    'Product Type': overrides.productType || overrides['Product Type'] || parsed.productType,
    'Capacity / Specs': overrides.capacitySpecs ?? overrides['Capacity / Specs'] ?? parsed.capacitySpecs,
    'Inquiry Status': 'QUOTATION SHARED',
    'Quotation No': overrides.quotationNo || overrides['Quotation No'] || parsed.quotationNo,
    'Quotation Date': overrides.quotationDate || overrides['Quotation Date'] || parsed.quotationDate,
    'Quotation Shared Value': Number(overrides.quotationSharedValue ?? overrides['Quotation Shared Value'] ?? parsed.quotationSharedValue) || 0,
    'Lead Source': overrides.leadSource || overrides['Lead Source'] || 'SHARED QUOTATION',
    'Lead Owner': overrides.leadOwner || overrides['Lead Owner'] || 'SALES',
    Remarks: overrides.remarks || overrides.Remarks || `Created from Shared Quotation: ${origName}`
  });

  // Save & link the quotation PDF to the newly created lead
  const dataUrlToSave = dataUrl || (`data:application/pdf;base64,${buf.toString('base64')}`);
  const updatedLead = await attachQuotationFile(lead.id, dataUrlToSave, origName, lead.FY, false);
  return updatedLead || lead;
}

function listUnlinkedSharedQuotations() {
  if (!fs.existsSync(SHARED_QUOT_DIR)) {
    return { accessible: false, folder: SHARED_QUOT_DIR, files: [] };
  }
  const files = fs.readdirSync(SHARED_QUOT_DIR).filter(f => /\.pdf$/i.test(f));
  const db = loadDb();
  const linkedFiles = new Set();
  const linkedQuotes = new Set();
  for (const l of db.leads) {
    if (l['Quotation File']) linkedFiles.add(String(l['Quotation File']).toLowerCase());
    if (l['Quotation File Name']) linkedFiles.add(String(l['Quotation File Name']).toLowerCase());
    const qn = String(l['Quotation No'] || '').trim();
    const m = qn.match(/^(\d{1,5})/);
    if (m) linkedQuotes.add(String(Number(m[1])));
  }
  const unlinked = [];
  for (const f of files) {
    if (linkedFiles.has(f.toLowerCase())) continue;
    const fm = f.match(/^(\d{1,5})/);
    if (fm && linkedQuotes.has(String(Number(fm[1])))) continue;
    unlinked.push({
      fileName: f,
      date: extractDateFromName(f) || '',
      quoteNo: fm ? fm[1] : ''
    });
  }
  return { accessible: true, folder: SHARED_QUOT_DIR, files: unlinked.slice(0, 100) };
}

function saveQuotationBufferNoDup(saveDir, originalName, buf) {
  const safeOrig = String(originalName || 'quotation.pdf').replace(/[^a-zA-Z0-9._\-\s]/g, '_').trim();
  // An existing original (e.g. on the Y: drive) is never overwritten
  return saveUploadedQuotation(saveDir, QUOT_DIR, safeOrig, buf);
}

async function attachQuotationFile(idOrSr, dataUrl, originalName, fy, isRevision = false) {
  const db = loadDb();
  const idx = db.leads.findIndex(l =>
    l.id === idOrSr || (String(l.Sr) === String(idOrSr) && (!fy || fy === 'all' || l.FY === fy))
  );
  if (idx === -1) return null;

  const matches = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
  if (!matches) throw new Error('Invalid base64 file payload');

  const buf = Buffer.from(matches[2], 'base64');
  const saveDir = getQuotSaveDir();
  const savedName = saveQuotationBufferNoDup(saveDir, originalName || 'quotation.pdf', buf);

  const meta = await extractQuotationMeta(buf, originalName);
  const lead = db.leads[idx];
  const hadPrevious = Boolean(lead['Quotation File']);

  // Save previous quotation into history if replacing/revising
  if (hadPrevious) {
    lead['Quotation History'] = lead['Quotation History'] || [];
    lead['Quotation History'].push({
      quotationNo: lead['Quotation No'] || '',
      quotationDate: lead['Quotation Date'] || '',
      quotationSharedValue: lead['Quotation Shared Value'] || 0,
      file: lead['Quotation File'],
      fileName: lead['Quotation File Name'] || '',
      revision: lead['Quotation Revision'] || 'R0',
      archivedAt: new Date().toISOString()
    });
  }

  // Detect revision tag (e.g. 601-R1-..., R2, REV 1) from filename or PDF or isRevision flag
  const revMatch = String(originalName || '').match(/(?:^|[-_\s])(R\d+)(?:[-_\s.]|$)/i) ||
                   String(meta.quotationNo || '').match(/(?:^|[-_\s])(R\d+)(?:[-_\s.]|$)/i);
  let revTag = revMatch ? revMatch[1].toUpperCase() : '';
  if (!revTag && (isRevision || hadPrevious)) {
    const prevNum = parseInt(String(lead['Quotation Revision'] || 'R0').replace(/\D/g, ''), 10) || 0;
    revTag = `R${prevNum + 1}`;
  }

  lead['Quotation File'] = savedName;
  lead['Quotation File Name'] = originalName || savedName;
  if (revTag) {
    lead['Quotation Revision'] = revTag;
    lead['Quotation Status'] = `REVISED (${revTag})`;
  }
  if (meta.quotationNo && (!lead['Quotation No'] || isRevision || revTag)) {
    lead['Quotation No'] = meta.quotationNo;
  }
  lead['Quotation Date'] = extractDateFromName(originalName) || extractDateFromName(lead['Quotation No']) || new Date().toISOString().slice(0, 10);
  if (meta.quotationSharedValue > 0 && (!Number(lead['Quotation Shared Value']) || isRevision || revTag)) {
    lead['Quotation Shared Value'] = meta.quotationSharedValue;
    lead['Expected Order Value'] = meta.quotationSharedValue;
  }
  const curSt = String(lead['Inquiry Status'] || '').trim().toUpperCase();
  if (isRevision || revTag || !curSt || ['NEW', 'WHATSAPP', 'IN PROCESS', 'SITE VISIT REQ.', 'QUOTATION REQ.'].includes(curSt)) {
    lead['Inquiry Status'] = 'QUOTATION SHARED';
  }
  lead.updatedAt = new Date().toISOString();
  saveDb(db);
  return lead;
}

function attachLeadFile(idOrSr, dataUrl, originalName, fy) {
  const db = loadDb();
  const idx = db.leads.findIndex(l =>
    l.id === idOrSr || (String(l.Sr) === String(idOrSr) && (!fy || fy === 'all' || l.FY === fy))
  );
  if (idx === -1) return null;

  const doc = saveBase64Doc(ATTACH_DIR, `Attach_Sr${db.leads[idx].Sr}`, dataUrl, originalName);
  if (!doc) throw new Error('Invalid base64 file payload');

  db.leads[idx]['Attachment File'] = doc.savedName;
  db.leads[idx]['Attachment File Name'] = doc.originalName;
  db.leads[idx].updatedAt = new Date().toISOString();
  saveDb(db);
  return db.leads[idx];
}

async function bulkAttachQuotation(ids = [], dataUrl, originalName) {
  const idSet = new Set((Array.isArray(ids) ? ids : []).map(String));
  if (!idSet.size) return { updated: 0 };
  const matches = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
  if (!matches) throw new Error('Invalid base64 file payload');

  const buf = Buffer.from(matches[2], 'base64');
  const saveDir = getQuotSaveDir();
  const savedName = saveQuotationBufferNoDup(saveDir, originalName || 'quotation.pdf', buf);
  const meta = await extractQuotationMeta(buf, originalName);
  const inferredDate = extractDateFromName(originalName) || extractDateFromName(meta.quotationNo) || new Date().toISOString().slice(0, 10);

  const db = loadDb();
  let updated = 0;
  for (const lead of db.leads) {
    const lid = lead.id || `${lead.FY}_${lead.Sr}`;
    if (!idSet.has(String(lid)) && !idSet.has(String(lead.Sr))) continue;
    lead['Quotation File'] = savedName;
    lead['Quotation File Name'] = originalName || savedName;
    if (meta.quotationNo) lead['Quotation No'] = meta.quotationNo;
    if (meta.quotationSharedValue > 0) lead['Quotation Shared Value'] = meta.quotationSharedValue;
    if (inferredDate) lead['Quotation Date'] = inferredDate;
    const curSt = String(lead['Inquiry Status'] || '').toUpperCase();
    if (!/win|assigned|dispatched/i.test(curSt)) {
      lead['Inquiry Status'] = 'QUOTATION SHARED';
    }
    lead.updatedAt = new Date().toISOString();
    updated++;
  }
  if (updated > 0) saveDb(db);
  return { updated, fileName: savedName, quotationNo: meta.quotationNo, quotationSharedValue: meta.quotationSharedValue };
}

function attachQuotationWord(idOrSr, dataUrl, originalName, fy) {
  const db = loadDb();
  const idx = db.leads.findIndex(l =>
    l.id === idOrSr || (String(l.Sr) === String(idOrSr) && (!fy || fy === 'all' || l.FY === fy))
  );
  if (idx === -1) return null;

  const matches = String(dataUrl || '').match(/^data:([^;]*);base64,(.+)$/);
  if (!matches) throw new Error('Invalid base64 Word file payload');
  const buf = Buffer.from(matches[2], 'base64');
  const saveDir = getQuotSaveDir();
  const savedName = saveQuotationBufferNoDup(saveDir, originalName || 'quotation.docx', buf);

  db.leads[idx]['Quotation Word File'] = savedName;
  db.leads[idx]['Quotation Word File Name'] = originalName || savedName;
  db.leads[idx].updatedAt = new Date().toISOString();
  saveDb(db);
  return db.leads[idx];
}

async function bulkAttachQuotation(ids = [], dataUrl, originalName) {
  const idSet = new Set((Array.isArray(ids) ? ids : []).map(String));
  if (!idSet.size) return { updated: 0 };
  const matches = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
  if (!matches) throw new Error('Invalid base64 file payload');

  const buf = Buffer.from(matches[2], 'base64');
  const saveDir = getQuotSaveDir();
  const savedName = saveQuotationBufferNoDup(saveDir, originalName || 'quotation.pdf', buf);
  const meta = await extractQuotationMeta(buf, originalName);
  const inferredDate = extractDateFromName(originalName) || extractDateFromName(meta.quotationNo) || new Date().toISOString().slice(0, 10);

  const db = loadDb();
  let updated = 0;
  for (const lead of db.leads) {
    const lid = lead.id || `${lead.FY}_${lead.Sr}`;
    if (!idSet.has(String(lid)) && !idSet.has(String(lead.Sr))) continue;
    lead['Quotation File'] = savedName;
    lead['Quotation File Name'] = originalName || savedName;
    if (meta.quotationNo) lead['Quotation No'] = meta.quotationNo;
    if (meta.quotationSharedValue > 0) lead['Quotation Shared Value'] = meta.quotationSharedValue;
    if (inferredDate) lead['Quotation Date'] = inferredDate;
    const curSt = String(lead['Inquiry Status'] || '').toUpperCase();
    if (!/win|assigned|dispatched/i.test(curSt)) {
      lead['Inquiry Status'] = 'QUOTATION SHARED';
    }
    lead.updatedAt = new Date().toISOString();
    updated++;
  }
  if (updated > 0) saveDb(db);
  return { updated, fileName: savedName, quotationNo: meta.quotationNo, quotationSharedValue: meta.quotationSharedValue };
}

function syncQuotationFolderToLeads() {
  if (!fs.existsSync(SHARED_QUOT_DIR)) {
    return { accessible: false, scanned: 0, linkedPdf: 0, linkedWord: 0 };
  }
  const files = fs.readdirSync(SHARED_QUOT_DIR).filter(f => /\.(pdf|docx?)$/i.test(f));
  const db = loadDb();
  let linkedPdf = 0;
  let linkedWord = 0;
  let updatedDates = 0;

  // Index leads by leading quotation number token (e.g. "601", "100", "02")
  const byQuotePrefix = new Map();
  for (const l of db.leads) {
    const qn = String(l['Quotation No'] || '').trim();
    if (!qn) continue;
    const m = qn.match(/^(\d{1,5})/);
    if (m) {
      const numKey = String(Number(m[1]));
      if (!byQuotePrefix.has(numKey)) byQuotePrefix.set(numKey, []);
      byQuotePrefix.get(numKey).push(l);
    }
  }

  for (const f of files) {
    const fm = f.match(/^(\d{1,5})/);
    if (!fm) continue;
    const numKey = String(Number(fm[1]));
    const candidates = byQuotePrefix.get(numKey);
    if (!candidates || !candidates.length) continue;

    // Pick best matching candidate (check if company token appears in filename if multiple)
    const fUpper = f.toUpperCase();
    let target = candidates[0];
    if (candidates.length > 1) {
      const better = candidates.find(c => {
        const firstWord = String(c['Company Name'] || '').trim().split(/\s+/)[0];
        return firstWord && firstWord.length >= 3 && fUpper.includes(firstWord.toUpperCase());
      });
      if (better) target = better;
    }

    if (/\.pdf$/i.test(f)) {
      if (!target['Quotation File']) {
        target['Quotation File'] = f;
        target['Quotation File Name'] = f;
        linkedPdf++;
      }
      if (!target['Quotation Date']) {
        const inferredDate = extractDateFromName(f) || extractDateFromName(target['Quotation No']);
        if (inferredDate) {
          target['Quotation Date'] = inferredDate;
          updatedDates++;
        }
      }
    } else if (/\.docx?$/i.test(f)) {
      if (!target['Quotation Word File']) {
        target['Quotation Word File'] = f;
        target['Quotation Word File Name'] = f;
        linkedWord++;
      }
    }
  }

  if (linkedPdf > 0 || linkedWord > 0 || updatedDates > 0) saveDb(db);
  return { accessible: true, scanned: files.length, linkedPdf, linkedWord };
}

function mergeRfqExcelToDb() {
  const db = loadDb();
  const rfqFiles = [
    path.join(DATA_DIR, 'RFQ.xlsx'),
    RFQ_FILE
  ];
  const currentFy = getCurrentFY();
  let checked = 0;
  let merged = 0;
  let skipped = 0;
  const mergedCompanies = [];

  const normStr = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const existingKeys = new Set(
    db.leads.map(l => `${normStr(l['Company Name'])}|${normStr(l.Date)}|${normStr(l['Product Type'])}`)
  );
  const existingCompanies = new Set(
    db.leads.filter(l => l.FY === currentFy).map(l => `${normStr(l['Company Name'])}|${normStr(l.Phone || l.Email)}`)
  );

  let maxSr = db.leads.filter(l => l.FY === currentFy).reduce((m, l) => Math.max(m, Number(l.Sr) || 0), 0);

  for (const filePath of rfqFiles) {
    if (!fs.existsSync(filePath)) continue;
    const wb = XLSX.readFile(filePath);
    for (const sName of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sName], { defval: '' });
      for (const r of rows) {
        const comp = r['Company Name'] || r['Company'] || r['Customer Name'] || '';
        if (!String(comp).trim()) continue;
        checked++;
        const normLead = normalizeLead({
          ...r,
          'Company Name': comp,
          'Inquiry Status': r['Inquiry Status'] || r['Status'] || 'QUOTATION REQ.',
          'Lead Source': r['Lead Source'] || 'WEBSITE RFQ'
        }, currentFy);

        const k1 = `${normStr(normLead['Company Name'])}|${normStr(normLead.Date)}|${normStr(normLead['Product Type'])}`;
        const k2 = `${normStr(normLead['Company Name'])}|${normStr(normLead.Phone || normLead.Email)}`;

        if (existingKeys.has(k1) || (normLead.Phone || normLead.Email ? existingCompanies.has(k2) : false)) {
          skipped++;
          continue;
        }

        maxSr += 1;
        normLead.Sr = maxSr;
        normLead.FY = currentFy;
        normLead.id = `L_${currentFy}_${maxSr}_RFQ`;
        db.leads.push(normLead);
        existingKeys.add(k1);
        if (normLead.Phone || normLead.Email) existingCompanies.add(k2);
        merged++;
        mergedCompanies.push(normLead['Company Name']);
      }
    }
  }

  if (merged > 0) saveDb(db);
  return { checked, merged, skipped, mergedCompanies };
}

function importExcelLeads({ dataUrl, fileName = 'upload.xlsx', columnMap = {}, leadSource = 'INDIAMART', leadOwner = '', inquiryStatus = 'QUOTATION REQ.', fy }) {
  const matches = String(dataUrl || '').match(/^data:([^;]*);base64,(.+)$/);
  if (!matches) throw new Error('Invalid file payload');

  const buf = Buffer.from(matches[2], 'base64');
  const wb = XLSX.read(buf, { type: 'buffer' });
  const db = loadDb();
  const targetFy = fy || getCurrentFY();
  const batchId = `IMP_${Date.now()}`;

  const normStr = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const existingKeys = new Set(
    db.leads.map(l => `${normStr(l['Company Name'])}|${normStr(l.Date)}|${normStr(l['Product Type'])}`)
  );
  const existingContacts = new Set(
    db.leads.filter(l => l.FY === targetFy).map(l => `${normStr(l['Company Name'])}|${normStr(normalizePhone(l.Phone) || l.Email)}`)
  );

  let maxSr = db.leads.filter(l => l.FY === targetFy).reduce((m, l) => Math.max(m, Number(l.Sr) || 0), 0);
  let totalRows = 0;
  let imported = 0;
  let skipped = 0;

  const pickAny = (row, fieldKey, keys) => {
    if (columnMap && columnMap[fieldKey]) {
      const exactKey = columnMap[fieldKey];
      if (row[exactKey] !== undefined && row[exactKey] !== null && String(row[exactKey]).trim() !== '') {
        return String(row[exactKey]).trim();
      }
      // Case-insensitive match for mapped header
      const foundK = Object.keys(row).find(k => cleanHeader(k).toLowerCase() === cleanHeader(exactKey).toLowerCase());
      if (foundK && row[foundK] !== undefined && row[foundK] !== null && String(row[foundK]).trim() !== '') {
        return String(row[foundK]).trim();
      }
    }
    const map = {};
    Object.entries(row).forEach(([k, v]) => { map[cleanHeader(k).toLowerCase()] = v; });
    for (const k of keys) {
      const val = map[k.toLowerCase()];
      if (val !== undefined && val !== null && String(val).trim() !== '') return String(val).trim();
    }
    return '';
  };

  for (const sName of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sName], { defval: '' });
    for (const r of rows) {
      const company = pickAny(r, 'Company Name', ['Company Name', 'Company', 'Sender Company', 'Buyer Company', 'Party Name', 'Organization', 'Buyer Name', 'Sender Name']);
      const contact = pickAny(r, 'Contact Person', ['Contact Person', 'Sender Name', 'Buyer Name', 'Name', 'Enquiry By']);
      const phone = normalizePhone(pickAny(r, 'Phone', ['Phone', 'Mobile', 'Mobile No', 'Contact No', 'Phone Number', 'Sender Mobile', 'Tel']));
      const email = pickAny(r, 'Email', ['Email', 'Email ID', 'Sender Email', 'E-mail']);
      if (!company && !contact && !phone && !email) continue;
      totalRows++;

      const compName = company || contact || 'Unknown Company';
      const dateVal = normalizeDate(pickAny(r, 'Date', ['Date', 'Enquiry Date', 'Query Time', 'Created Date', 'Lead Date', 'Received Date'])) || new Date().toISOString().slice(0, 10);
      const prodType = pickAny(r, 'Product Type', ['Product Type', 'Product Name', 'Query Product', 'Subject', 'Category', 'Product']) || 'EOT Crane';
      const specs = pickAny(r, 'Capacity / Specs', ['Capacity / Specs', 'Requirement Details', 'Enquiry Details', 'Description', 'Message', 'Query', 'Requirement', 'Remarks']);
      const loc = pickAny(r, 'Location', ['Location', 'City', 'Sender City', 'Address', 'Town']);
      const state = pickAny(r, 'State', ['State', 'Sender State', 'States', 'Region']);
      const owner = pickAny(r, 'Lead Owner', ['Lead Owner', 'Owner', 'Assigned To']) || leadOwner || 'SALES';
      const src = leadSource || pickAny(r, 'Lead Source', ['Lead Source', 'Source']) || 'INDIAMART';
      const status = inquiryStatus || pickAny(r, 'Inquiry Status', ['Inquiry Status', 'Status']) || 'QUOTATION REQ.';
      const quotNo = pickAny(r, 'Quotation No', ['Quotation No', 'Quote No']);
      const quotVal = pickAny(r, 'Quotation Shared Value', ['Quotation Shared Value', 'Expected Order Value', 'Quotation Value']);
      const ordVal = pickAny(r, 'Order Value', ['Order Value', 'Order Received Value', 'PO Value']);
      const remarks = pickAny(r, 'Remarks', ['Remarks', 'Notes']);

      const k1 = `${normStr(compName)}|${normStr(dateVal)}|${normStr(prodType)}`;
      const k2 = `${normStr(compName)}|${normStr(phone || email)}`;
      if (existingKeys.has(k1) || ((phone || email) && existingContacts.has(k2))) {
        skipped++;
        continue;
      }

      maxSr += 1;
      const newLead = normalizeLead({
        Sr: maxSr,
        FY: targetFy,
        Date: dateVal,
        'Company Name': compName,
        'Contact Person': contact,
        Phone: phone,
        Email: email,
        Location: loc,
        State: state,
        'Product Type': prodType,
        'Capacity / Specs': specs,
        'Lead Source': src,
        'Lead Owner': owner,
        'Inquiry Status': status,
        'Quotation No': quotNo,
        'Quotation Shared Value': quotVal,
        'Order Value': ordVal,
        Remarks: remarks || (specs ? `Imported (${src})` : `Imported from ${src}`)
      }, targetFy);
      newLead.id = `L_${targetFy}_${maxSr}_IMP`;
      newLead.importBatchId = batchId;

      db.leads.push(newLead);
      existingKeys.add(k1);
      if (phone || email) existingContacts.add(k2);
      imported++;
    }
  }

  if (imported > 0) {
    db.lastImportBatch = {
      batchId,
      fileName,
      leadSource,
      count: imported,
      fy: targetFy,
      importedAt: new Date().toISOString()
    };
    saveDb(db);
  }
  return { totalRows, imported, skipped, leadSource, fy: targetFy, batchId: imported > 0 ? batchId : null };
}

function getLastImportBatch() {
  const db = loadDb();
  return db.lastImportBatch || null;
}

function undoLastExcelImport() {
  const db = loadDb();
  const batch = db.lastImportBatch;
  if (!batch || !batch.batchId) {
    return { removed: 0, batch: null };
  }
  const before = db.leads.length;
  db.leads = db.leads.filter(l => l.importBatchId !== batch.batchId);
  const removed = before - db.leads.length;
  db.lastImportBatch = null;
  saveDb(db);
  return { removed, batch };
}

function bulkUpdateLeads(ids, updates) {
  if (!Array.isArray(ids) || !ids.length) return { updated: 0 };
  const idSet = new Set(ids.map(String));
  const db = loadDb();
  let updated = 0;
  const changed = [];
  const now = new Date().toISOString();
  db.leads = db.leads.map(l => {
    if (idSet.has(String(l.id)) || idSet.has(`${l.FY}_${l.Sr}`)) {
      updated++;
      const next = { ...l, ...updates, updatedAt: now };
      changed.push(next);
      return next;
    }
    return l;
  });
  if (updated > 0) {
    saveDb(db);
    syncLeadsToRfqs(changed, updates);
  }
  return { updated };
}

function deleteLead(idOrSr, fy) {
  const db = loadDb();
  const before = db.leads.length;
  db.leads = db.leads.filter(l =>
    !(l.id === idOrSr || (String(l.Sr) === String(idOrSr) && (!fy || fy === 'all' || l.FY === fy)))
  );
  const removed = before - db.leads.length;
  if (removed > 0) saveDb(db);
  return { removed };
}

function bulkDeleteLeads(ids) {
  if (!Array.isArray(ids) || !ids.length) return { removed: 0 };
  const idSet = new Set(ids.map(String));
  const db = loadDb();
  const before = db.leads.length;
  db.leads = db.leads.filter(l => !(idSet.has(String(l.id)) || idSet.has(`${l.FY}_${l.Sr}`)));
  const removed = before - db.leads.length;
  if (removed > 0) saveDb(db);
  return { removed };
}

function saveBase64Doc(dir, prefix, dataUrl, originalName) {
  if (!dataUrl) return null;
  const matches = String(dataUrl).match(/^data:([^;]*);base64,(.+)$/);
  if (!matches) return null;
  const safeOrig = String(originalName || 'document.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  const savedName = `${prefix}_${Date.now()}_${safeOrig}`;
  fs.writeFileSync(path.join(dir, savedName), Buffer.from(matches[2], 'base64'));
  return { savedName, originalName: originalName || savedName };
}

function assignToProject(idOrSr, payload, fy) {
  const db = loadDb();
  const idx = db.leads.findIndex(l =>
    l.id === idOrSr || (String(l.Sr) === String(idOrSr) && (!fy || fy === 'all' || l.FY === fy))
  );
  if (idx === -1) return null;

  const lead = db.leads[idx];
  const supplyDoc = saveBase64Doc(PO_DIR, `SupplyPO_Sr${lead.Sr}`, payload.supplyPoDataUrl, payload.supplyPoFileName);
  const installDoc = saveBase64Doc(PO_DIR, `InstallPO_Sr${lead.Sr}`, payload.installPoDataUrl, payload.installPoFileName);

  const supplyVal = Number(payload.supplyPoValue || 0);
  const installVal = Number(payload.installPoValue || 0);
  const totalOrderVal = supplyVal + installVal;

  const updated = {
    ...lead,
    'Inquiry Status': 'WIN',
    'PO Date': payload.poDate || lead['PO Date'] || new Date().toISOString().slice(0, 10),
    'Order Value': totalOrderVal > 0 ? totalOrderVal : (lead['Order Value'] || 0),
    'Workflow Stage': payload.workflowStage || 'Assigned to Project',
    'PO Type': payload.poType || 'combined',
    'Supply PO No': payload.supplyPoNo || lead['Supply PO No'] || '',
    'Supply PO Value': supplyVal || lead['Supply PO Value'] || 0,
    'Supply PO File': supplyDoc ? supplyDoc.savedName : (lead['Supply PO File'] || ''),
    'Supply PO File Name': supplyDoc ? supplyDoc.originalName : (lead['Supply PO File Name'] || ''),
    'Install PO No': payload.installPoNo || lead['Install PO No'] || '',
    'Install PO Value': installVal || lead['Install PO Value'] || 0,
    'Install PO File': installDoc ? installDoc.savedName : (lead['Install PO File'] || ''),
    'Install PO File Name': installDoc ? installDoc.originalName : (lead['Install PO File Name'] || ''),
    'Project Owner': payload.projectOwner || lead['Project Owner'] || '',
    'Technical Sheet': payload.technicalSheet || lead['Technical Sheet'] || lead['Capacity / Specs'] || '',
    updatedAt: new Date().toISOString()
  };

  db.leads[idx] = updated;
  saveDb(db);
  return updated;
}

function updateWorkflowStage(idOrSr, payload, fy) {
  const db = loadDb();
  const idx = db.leads.findIndex(l =>
    l.id === idOrSr || (String(l.Sr) === String(idOrSr) && (!fy || fy === 'all' || l.FY === fy))
  );
  if (idx === -1) return null;

  const current = db.leads[idx];
  const updated = {
    ...current,
    'Workflow Stage': payload.workflowStage || current['Workflow Stage'] || 'Assigned to Project',
    'Design Owner': payload.designOwner !== undefined ? payload.designOwner : (current['Design Owner'] || ''),
    'Service Owner': payload.serviceOwner !== undefined ? payload.serviceOwner : (current['Service Owner'] || ''),
    'Technical Sheet': payload.technicalSheet !== undefined ? payload.technicalSheet : (current['Technical Sheet'] || current['Capacity / Specs'] || ''),
    'Dispatch Invoice No': payload.billedInvoiceNo !== undefined ? payload.billedInvoiceNo : (current['Dispatch Invoice No'] || ''),
    updatedAt: new Date().toISOString()
  };
  db.leads[idx] = updated;
  saveDb(db);
  return updated;
}

function getDesignHandoffs(fy = 'all') {
  // STRICT DATA BOUNDARY: Design Team sees ONLY Technical Sheet & Engineering Specs — NO PO or Quotation data!
  return getLeads(fy)
    .filter(l => l['Workflow Stage'])
    .map(l => ({
      id: l.id,
      fy: l.FY,
      sr: l.Sr,
      companyName: l['Company Name'],
      location: l.Location,
      state: l.State,
      productType: l['Product Type'],
      capacitySpecs: l['Capacity / Specs'],
      technicalSheet: l['Technical Sheet'] || l['Capacity / Specs'] || '',
      projectOwner: l['Project Owner'] || '',
      designOwner: l['Design Owner'] || '',
      workflowStage: l['Workflow Stage'],
      updatedAt: l.updatedAt || null
    }));
}

function loadInbox() {
  if (!fs.existsSync(INBOX_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(INBOX_FILE, 'utf8')) || []; } catch { return []; }
}

function saveInbox(items) {
  fs.writeFileSync(INBOX_FILE, JSON.stringify(items, null, 2));
}

function normalizeRfqFingerprint(payload = {}) {
  const norm = (v) => String(v || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const phoneDigits = String(payload.Phone || payload.phone || '').replace(/\D/g, '').slice(-10);
  const comp = norm(payload['Company Name'] || payload.company);
  const prod = norm(payload['Product Type'] || payload.productType);
  const specs = norm(payload['Capacity / Specs'] || payload.specs);
  const dt = norm(payload.Date || new Date().toISOString().slice(0, 10));
  return `${comp}|${phoneDigits}|${prod}|${specs}|${dt}`;
}

function findDuplicateIncomingRfq(payload = {}) {
  const fp = normalizeRfqFingerprint(payload);
  if (!fp.split('|')[0]) return null;
  const items = loadInbox();
  return items.find(i => i.status !== 'DISMISSED' && normalizeRfqFingerprint(i) === fp) || null;
}

function findDuplicateLead(payload = {}) {
  const fp = normalizeRfqFingerprint(payload);
  if (!fp.split('|')[0]) return null;
  const db = loadDb();
  return (db.leads || []).find(l => normalizeRfqFingerprint(l) === fp) || null;
}

// Details that an RFQ and its lead share. The lead's status is not one of them: once the
// lead exists, its status is managed only on Lead Tracker / Lead Register.
const RFQ_LEAD_FIELDS = ['Company Name', 'Contact Person', 'Phone', 'Email', 'Location', 'State', 'Product Type',
  'Capacity / Specs', 'Lead Source', 'Lead Owner', 'Date', 'Remarks', 'rfqDetails'];

// The lead that already belongs to this RFQ: the linked one, or one with the same details.
function findLeadForRfq(item) {
  const linked = item.movedLeadId && loadDb().leads.find(l => l.id === item.movedLeadId);
  return linked || findDuplicateLead(item);
}

// A lead was edited: show the same details on its RFQ.
function syncLeadsToRfqs(leads, updates) {
  const fields = RFQ_LEAD_FIELDS.filter(f => updates[f] !== undefined);
  if (!fields.length) return;
  const byId = new Map(leads.map(l => [l.id, l]));
  const items = loadInbox();
  let changed = false;
  items.forEach(item => {
    const lead = item.movedLeadId && byId.get(item.movedLeadId);
    if (!lead) return;
    fields.forEach(f => { item[f] = lead[f]; });
    item.updatedAt = lead.updatedAt;
    changed = true;
  });
  if (changed) saveInbox(items);
}

function getAllIncomingRfqs() {
  return loadInbox();
}

function addIncomingRfq(payload) {
  const items = loadInbox();
  const item = {
    id: `IN_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    'Company Name': payload['Company Name'] || payload.company || '',
    'Contact Person': payload['Contact Person'] || payload.contactPerson || '',
    Phone: payload.Phone || payload.phone || '',
    Email: payload.Email || payload.email || '',
    Location: payload.Location || payload.location || '',
    State: payload.State || payload.state || '',
    'Product Type': payload['Product Type'] || payload.productType || 'EOT Crane',
    'Capacity / Specs': payload['Capacity / Specs'] || payload.specs || '',
    'Lead Source': payload['Lead Source'] || 'WEBSITE RFQ',
    'Lead Owner': payload['Lead Owner'] || payload.sharedBy || 'SALES',
    sharedBy: payload.sharedBy || payload['Lead Owner'] || 'Website Visitor',
    Date: payload.Date || new Date().toISOString().slice(0, 10),
    Remarks: payload.Remarks || payload.remarks || '',
    ...(payload.rfqDetails && typeof payload.rfqDetails === 'object' ? { rfqDetails: payload.rfqDetails } : {}),
    status: 'PENDING',
    createdAt: new Date().toISOString()
  };
  items.unshift(item);
  saveInbox(items);
  return item;
}

function getPendingIncomingRfqs() {
  return loadInbox().filter(i => i.status === 'PENDING');
}

function acceptIncomingRfq(id, overrides = {}) {
  const items = loadInbox();
  const idx = items.findIndex(i => i.id === id);
  if (idx === -1) return null;
  const item = items[idx];
  const preservedStatus = String(
    overrides['Inquiry Status'] || item['Inquiry Status'] || item.inquiryStatus || 'QUOTATION REQ.'
  ).trim() || 'QUOTATION REQ.';
  // An RFQ gives one lead only. RFQs from SALES_1 / SALES_2 are added to the tracker when they
  // are submitted, so confirming one links it to that lead instead of adding it again.
  const existing = findLeadForRfq(item);
  let lead;
  if (existing) {
    const blanks = {};
    RFQ_LEAD_FIELDS.forEach(f => { if (!existing[f] && item[f]) blanks[f] = item[f]; });
    lead = Object.keys(blanks).length ? updateLead(existing.id, blanks, existing.FY) : existing;
  } else {
    lead = addLead({
      ...item,
      ...overrides,
      updatedAt: undefined,
      'Inquiry Status': preservedStatus
    });
  }
  items[idx].status = 'MOVED_TO_TRACKER';
  items[idx].movedLeadId = lead.id;
  items[idx].movedAt = new Date().toISOString();
  saveInbox(items);
  return { lead, merged: Boolean(existing) };
}

function dismissIncomingRfq(id) {
  const items = loadInbox();
  const idx = items.findIndex(i => i.id === id);
  if (idx === -1) return false;
  // Clearing the notice of an RFQ that is already in the tracker does not reject the RFQ.
  const inTracker = items[idx].autoMovedToLead && loadDb().leads.some(l => l.id === items[idx].movedLeadId);
  items[idx].status = inTracker ? 'MOVED_TO_TRACKER' : 'DISMISSED';
  saveInbox(items);
  return true;
}

function updateIncomingRfq(id, updates = {}) {
  const items = loadInbox();
  const idx = items.findIndex(i => i.id === id);
  if (idx === -1) return null;
  const clean = { ...updates };
  delete clean.id;
  const before = items[idx];
  items[idx] = {
    ...before,
    ...clean,
    updatedAt: new Date().toISOString()
  };
  // Looked up from the details before this edit, so an RFQ whose linked lead was deleted as a
  // duplicate finds the lead that was kept.
  const lead = before.movedLeadId && findLeadForRfq(before);
  if (lead) items[idx].movedLeadId = lead.id;
  saveInbox(items);

  // Details changed on the RFQ are changed on its lead too, so every page shows the same.
  const forLead = {};
  RFQ_LEAD_FIELDS.forEach(f => {
    if (clean[f] !== undefined && JSON.stringify(clean[f]) !== JSON.stringify(before[f])) forLead[f] = clean[f];
  });
  if (lead && Object.keys(forLead).length) updateLead(lead.id, forLead);
  return items[idx];
}

function deleteIncomingRfq(id) {
  const items = loadInbox();
  const next = items.filter(i => i.id !== id);
  if (next.length === items.length) return false;
  saveInbox(next);
  return true;
}

function bulkDeleteIncomingRfqs(ids = []) {
  const idSet = new Set((Array.isArray(ids) ? ids : []).map(String));
  if (!idSet.size) return { deleted: 0 };
  const items = loadInbox();
  const next = items.filter(i => !idSet.has(String(i.id)));
  const deleted = items.length - next.length;
  if (deleted > 0) saveInbox(next);
  return { deleted };
}

module.exports = {
  DB_FILE,
  QUOT_DIR,
  SHARED_QUOT_DIR,
  resolveQuotFilePath,
  syncQuotationFolderToLeads,
  PO_DIR,
  ATTACH_DIR,
  loadDb,
  importFromExcelReadOnly,
  getLeads,
  addLead,
  updateLead,
  attachQuotationFile,
  setExtraQuotationDirs,
  linkSavedQuotation,
  linkFolderQuotations,
  bulkAttachQuotation,
  parseQuotationDetails,
  createLeadFromQuotation,
  listUnlinkedSharedQuotations,
  mergeRfqExcelToDb,
  importExcelLeads,
  assignToProject,
  updateWorkflowStage,
  getDesignHandoffs,
  addIncomingRfq,
  getPendingIncomingRfqs,
  getAllIncomingRfqs,
  findDuplicateIncomingRfq,
  findDuplicateLead,
  acceptIncomingRfq,
  dismissIncomingRfq,
  updateIncomingRfq,
  deleteIncomingRfq,
  bulkDeleteIncomingRfqs,
  getLastImportBatch,
  undoLastExcelImport,
  bulkUpdateLeads,
  deleteLead,
  bulkDeleteLeads,
  attachLeadFile,
  attachQuotationWord
};
