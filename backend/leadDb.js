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
const XLSX = require('xlsx');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'lead_tracker_db.json');
const EXCEL_FILE = path.join(DATA_DIR, 'Lead Tracker.xlsx');
const RFQ_FILE = path.join(DATA_DIR, 'RFQ_Standardized.xlsx');
const QUOT_DIR = path.join(DATA_DIR, 'quotations');
const PO_DIR = path.join(DATA_DIR, 'pos');
const INBOX_FILE = path.join(DATA_DIR, 'incoming_rfqs.json');

if (!fs.existsSync(QUOT_DIR)) {
  fs.mkdirSync(QUOT_DIR, { recursive: true });
}
if (!fs.existsSync(PO_DIR)) {
  fs.mkdirSync(PO_DIR, { recursive: true });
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
  if (!raw) return '';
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
  const expVal = pick('Quotation Shared Value', 'Expected Order Value', 'Quotation Value');
  const ordVal = pick('Order Value', 'Order Received Value', 'PO Value');

  // If status is WON/CONFIRMED and Order Value is present, keep it; otherwise keep both distinct
  return {
    id: row.id || `${fyTag}_${pick('Sr', 'Sr no', 'Sr No') || Date.now()}`,
    FY: row.FY || fyTag || getCurrentFY(),
    Sr: Number(pick('Sr', 'Sr no', 'Sr No', 'SR NO', 'S.No', 'Serial No')) || pick('Sr', 'Sr no') || '',
    Date: normalizeDate(pick('Date', 'Lead Date', 'Inquiry Date')),
    'Company Name': String(pick('Company Name', 'Company', 'Customer Name', 'Client Name')).trim(),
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
    'Quotation No': String(pick('Quotation No', 'Quote No', 'Quotation Number')).trim(),
    'Quotation Date': normalizeDate(pick('Quotation Date', 'Quote Date')),
    'Quotation Shared Value': expVal !== '' ? expVal : (status.toUpperCase().includes('QUOTATION') ? ordVal : ''),
    'Expected Order Value': expVal !== '' ? expVal : ordVal,
    'Order Value': status.toUpperCase().includes('WON') || status.toUpperCase().includes('CONFIRMED') || status.toUpperCase().includes('PO') ? (ordVal || '') : (row['Order Value'] || ''),
    'PO Date': normalizeDate(pick('PO Date', 'PO DATE', 'PO DAT', 'Purchase Order Date', 'Order Date')),
    'Quotation Status': String(pick('Quotation Status', 'Quote Status')).trim(),
    'Order Loss Analysis': String(pick('Order Loss Analysis', 'Order loss Analysis', 'Loss Analysis', 'Order Loss', 'Order Analysis')).trim(),
    Remarks: String(pick('Remarks', 'Remark', 'Notes')).trim(),
    'Quotation File': row['Quotation File'] || '',
    'Quotation File Name': row['Quotation File Name'] || '',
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

  // Keep Expected Order Value synced with Quotation Shared Value for analytics compatibility
  if (updates['Quotation Shared Value'] !== undefined) {
    merged['Expected Order Value'] = updates['Quotation Shared Value'];
  }
  if (updates['Order Value'] !== undefined) {
    merged['Order Value'] = updates['Order Value'];
  }

  db.leads[idx] = merged;
  saveDb(db);
  return merged;
}

function attachQuotationFile(idOrSr, dataUrl, originalName, fy) {
  const db = loadDb();
  const idx = db.leads.findIndex(l =>
    l.id === idOrSr || (String(l.Sr) === String(idOrSr) && (!fy || fy === 'all' || l.FY === fy))
  );
  if (idx === -1) return null;

  const matches = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
  if (!matches) throw new Error('Invalid base64 file payload');

  const safeOrig = String(originalName || 'quotation.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
  const savedName = `Quote_Sr${db.leads[idx].Sr}_${Date.now()}_${safeOrig}`;
  fs.writeFileSync(path.join(QUOT_DIR, savedName), Buffer.from(matches[2], 'base64'));

  db.leads[idx]['Quotation File'] = savedName;
  db.leads[idx]['Quotation File Name'] = originalName || savedName;
  db.leads[idx].updatedAt = new Date().toISOString();
  saveDb(db);
  return db.leads[idx];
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
  const now = new Date().toISOString();
  db.leads = db.leads.map(l => {
    if (idSet.has(String(l.id)) || idSet.has(`${l.FY}_${l.Sr}`)) {
      updated++;
      return { ...l, ...updates, updatedAt: now };
    }
    return l;
  });
  if (updated > 0) saveDb(db);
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
  const created = addLead({
    ...item,
    ...overrides,
    'Inquiry Status': 'NEW'
  });
  items[idx].status = 'MOVED_TO_TRACKER';
  items[idx].movedLeadId = created.id;
  items[idx].movedAt = new Date().toISOString();
  saveInbox(items);
  return created;
}

function dismissIncomingRfq(id) {
  const items = loadInbox();
  const idx = items.findIndex(i => i.id === id);
  if (idx === -1) return false;
  items[idx].status = 'DISMISSED';
  saveInbox(items);
  return true;
}

module.exports = {
  DB_FILE,
  QUOT_DIR,
  PO_DIR,
  loadDb,
  importFromExcelReadOnly,
  getLeads,
  addLead,
  updateLead,
  attachQuotationFile,
  mergeRfqExcelToDb,
  importExcelLeads,
  assignToProject,
  updateWorkflowStage,
  getDesignHandoffs,
  addIncomingRfq,
  getPendingIncomingRfqs,
  acceptIncomingRfq,
  dismissIncomingRfq,
  getLastImportBatch,
  undoLastExcelImport,
  bulkUpdateLeads,
  deleteLead,
  bulkDeleteLeads
};
