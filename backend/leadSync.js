/**
 * Malgudi BI Hub - Lead Synchronization & RFQ Processing Engine
 * Handles:
 * - Safe Excel writing with automatic backups and Excel file lock (EBUSY) handling
 * - Staged leads buffer when Excel is open by user
 * - RFQ parsing from text/email/screenshots
 * - WhatsApp reminder message generation for QUOTATION REQ. and QUOTATION SHARED leads
 */

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const DATA_DIR = path.join(__dirname, 'data');
const EXCEL_FILE = path.join(DATA_DIR, 'Lead Tracker.xlsx');
const RFQ_FILE = path.join(DATA_DIR, 'RFQ.xlsx');
const RFQ_STANDARDIZED_FILE = path.join(DATA_DIR, 'RFQ_Standardized.xlsx');
const STAGED_FILE = path.join(DATA_DIR, 'staged_leads.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

const RFQ_HEADERS = [
  'Sr no',
  'Date',
  'Company Name',
  'Location',
  'State',
  'Product Type',
  'Capacity / Specs',
  'Phone',
  'Email',
  'Inquiry Status',
  'Contact Person',
  'Lead Source',
  'Lead Owner',
  'Quotation No',
  'Quotation Date',
  'Order Value',
  'Quotation Status',
  'PO DATE',
  'Order Analysis',
  'Remarks'
];

if (!fs.existsSync(BACKUP_DIR)) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

/**
 * Read all RFQs from RFQ sheet (prefers RFQ_Standardized.xlsx or RFQ.xlsx)
 */
function getRFQList() {
  const fileToRead = fs.existsSync(RFQ_STANDARDIZED_FILE) ? RFQ_STANDARDIZED_FILE : RFQ_FILE;
  if (!fs.existsSync(fileToRead)) return [];
  try {
    const wb = XLSX.readFile(fileToRead);
    const ws = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_json(ws, { defval: '' });
  } catch(e) {
    console.error('Error reading RFQ file:', e);
    return [];
  }
}

/**
 * Add an RFQ directly to RFQ sheet with standard 20 headers matching Lead Tracker.xlsx
 */
function addRFQ(rfqData) {
  const existing = getRFQList();
  const nextSr = existing.length + 1;

  const newRow = {
    'Sr no': nextSr,
    Date: rfqData.Date || new Date().toISOString().slice(0, 10),
    'Company Name': rfqData['Company Name'] || rfqData.Company || '',
    Location: rfqData.Location || '',
    State: rfqData.State || '',
    'Product Type': rfqData['Product Type'] || 'EOT Crane',
    'Capacity / Specs': rfqData['Capacity / Specs'] || rfqData.Specs || '',
    Phone: rfqData.Phone || '',
    Email: rfqData.Email || '',
    'Inquiry Status': 'QUOTATION REQ.',
    'Contact Person': rfqData['Contact Person'] || '',
    'Lead Source': rfqData['Lead Source'] || 'MAIL',
    'Lead Owner': rfqData['Lead Owner'] || 'SALES2',
    'Quotation No': rfqData['Quotation No'] || '',
    'Quotation Date': rfqData['Quotation Date'] || '',
    'Order Value': rfqData['Order Value'] || '',
    'Quotation Status': rfqData['Quotation Status'] || '',
    'PO DATE': rfqData['PO DATE'] || '',
    'Order Analysis': rfqData['Order Analysis'] || '',
    Remarks: rfqData.Remarks || ''
  };

  const updatedList = existing.concat([newRow]);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(updatedList, { header: RFQ_HEADERS });
  ws['!cols'] = [
    { wch: 8 },  // Sr no
    { wch: 12 }, // Date
    { wch: 35 }, // Company Name
    { wch: 18 }, // Location
    { wch: 15 }, // State
    { wch: 22 }, // Product Type
    { wch: 55 }, // Capacity / Specs
    { wch: 22 }, // Phone
    { wch: 28 }, // Email
    { wch: 16 }, // Inquiry Status
    { wch: 25 }, // Contact Person
    { wch: 14 }, // Lead Source
    { wch: 14 }, // Lead Owner
    { wch: 16 }, // Quotation No
    { wch: 14 }, // Quotation Date
    { wch: 14 }, // Order Value
    { wch: 16 }, // Quotation Status
    { wch: 14 }, // PO DATE
    { wch: 18 }, // Order Analysis
    { wch: 45 }  // Remarks
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'RFQ');
  XLSX.writeFile(wb, RFQ_STANDARDIZED_FILE);

  // If RFQ.xlsx is unlocked, also update it
  try {
    XLSX.writeFile(wb, RFQ_FILE);
  } catch(e) {}

  return {
    success: true,
    rfq: newRow,
    totalCount: updatedList.length,
    copyRowText: formatLeadTrackerPasteRow(newRow)
  };
}

/**
 * Format an RFQ into a Tab-Separated string matching exact 20 Lead Tracker.xlsx columns
 * for instant Ctrl+V pasting into Excel
 */
function formatLeadTrackerPasteRow(rfq) {
  const cols = [
    rfq['Sr no'] || '',
    rfq.Date || '',
    rfq['Company Name'] || '',
    rfq.Location || '',
    rfq.State || '',
    rfq['Product Type'] || '',
    rfq['Capacity / Specs'] || '',
    rfq.Phone || '',
    rfq.Email || '',
    rfq['Inquiry Status'] || 'QUOTATION REQ.',
    rfq['Contact Person'] || '',
    rfq['Lead Source'] || 'MAIL',
    rfq['Lead Owner'] || 'SALES2',
    rfq['Quotation No'] || '',
    rfq['Quotation Date'] || '',
    rfq['Order Value'] || '',
    rfq['Quotation Status'] || '',
    rfq['PO DATE'] || '',
    rfq['Order Analysis'] || '',
    rfq.Remarks || ''
  ];
  return cols.join('\t');
}

/**
 * Check if Lead Tracker.xlsx is currently writable or locked by Excel
 */
function isExcelWritable() {
  if (!fs.existsSync(EXCEL_FILE)) return false;
  try {
    const fd = fs.openSync(EXCEL_FILE, 'r+');
    fs.closeSync(fd);
    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Create a timestamped backup of Lead Tracker.xlsx
 */
function backupExcel() {
  if (!fs.existsSync(EXCEL_FILE)) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(BACKUP_DIR, `Lead_Tracker_${stamp}.xlsx`);
  fs.copyFileSync(EXCEL_FILE, backupPath);
  return backupPath;
}

/**
 * Convert Date or YYYY-MM-DD string to Excel date serial number
 */
function dateToExcelSerial(dateVal) {
  if (!dateVal) return '';
  if (typeof dateVal === 'number' && dateVal > 30000) return dateVal;
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return dateVal;
  // Excel epoch: 1899-12-30
  const excelEpoch = new Date(Date.UTC(1899, 11, 30));
  const diffDays = Math.round((d.getTime() - excelEpoch.getTime()) / (86400 * 1000));
  return diffDays;
}

/**
 * Read staged leads
 */
function getStagedLeads() {
  if (!fs.existsSync(STAGED_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(STAGED_FILE, 'utf8')) || [];
  } catch (e) {
    return [];
  }
}

/**
 * Save staged leads
 */
function saveStagedLeads(leads) {
  fs.writeFileSync(STAGED_FILE, JSON.stringify(leads, null, 2), 'utf8');
}

/**
 * Write a list of leads directly to Lead Tracker.xlsx
 */
function appendLeadsToExcel(newLeads, targetSheet = '2026-2027') {
  if (!isExcelWritable()) {
    throw new Error('EXCEL_LOCKED');
  }

  backupExcel();

  const wb = XLSX.readFile(EXCEL_FILE);
  const sheetName = wb.SheetNames.includes(targetSheet) ? targetSheet : wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws) throw new Error(`Sheet ${sheetName} not found`);

  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:V1');

  function setCell(r, c, val, type = 's') {
    if (val === undefined || val === null || val === '') return;
    const cellAddress = xlsxEncodeCell(r, c);
    ws[cellAddress] = { t: type, v: val };
  }

  function xlsxEncodeCell(r, c) {
    let col = '';
    let temp = c;
    while (temp >= 0) {
      col = String.fromCharCode((temp % 26) + 65) + col;
      temp = Math.floor(temp / 26) - 1;
    }
    return col + (r + 1);
  }

  let curRow = range.e.r;

  newLeads.forEach(lead => {
    curRow++;
    const srNo = lead.Sr || curRow;
    const dateSerial = dateToExcelSerial(lead.Date || new Date().toISOString().slice(0, 10));

    setCell(curRow, 0, Number(srNo) || curRow, 'n');
    setCell(curRow, 1, typeof dateSerial === 'number' ? dateSerial : lead.Date, typeof dateSerial === 'number' ? 'n' : 's');
    setCell(curRow, 2, lead['Company Name'] || lead.Company || '', 's');
    setCell(curRow, 3, lead.Location || '', 's');
    setCell(curRow, 4, lead.State || lead.States || '', 's');
    setCell(curRow, 5, lead['Product Type'] || '', 's');
    setCell(curRow, 6, lead['Capacity / Specs'] || lead.Specs || '', 's');
    setCell(curRow, 7, lead.Phone || '', 's');
    setCell(curRow, 8, lead.Email || '', 's');
    setCell(curRow, 9, lead['Inquiry Status'] || 'QUOTATION REQ.', 's');
    setCell(curRow, 10, lead['Contact Person'] || '', 's');
    setCell(curRow, 11, lead['Lead Source'] || 'MAIL', 's');
    setCell(curRow, 12, lead['Lead Owner'] || 'SALES2', 's');
    setCell(curRow, 13, lead['Quotation No'] || '', 's');
    setCell(curRow, 14, lead['Quotation Date'] || '', 's');
    if (lead['Order Value']) setCell(curRow, 15, Number(lead['Order Value']) || lead['Order Value'], 'n');
    setCell(curRow, 16, lead['Quotation Status'] || '', 's');
    if (lead['PO Date']) setCell(curRow, 17, dateToExcelSerial(lead['PO Date']), 'n');
    setCell(curRow, 18, lead['Order Analysis'] || lead['Order Loss Analysis'] || '', 's');
    setCell(curRow, 19, lead.Remarks || '', 's');
  });

  range.e.r = curRow;
  ws['!ref'] = XLSX.utils.encode_range(range);

  XLSX.writeFile(wb, EXCEL_FILE);
  return { success: true, count: newLeads.length, sheet: sheetName, lastSr: curRow };
}

/**
 * Add a new lead.
 * If Excel is writable, appends directly.
 * If locked, stages the lead in staged_leads.json.
 */
function addLead(leadData, targetSheet = '2026-2027') {
  // Determine next Sr No
  let nextSr = 2297;
  try {
    const wb = XLSX.readFile(EXCEL_FILE);
    const ws = wb.Sheets[targetSheet] || wb.Sheets[wb.SheetNames[0]];
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:V1');
    nextSr = range.e.r + 1;
  } catch (e) {}

  const staged = getStagedLeads();
  if (staged.length > 0) {
    const maxStaged = Math.max(...staged.map(s => Number(s.Sr) || 0));
    if (maxStaged >= nextSr) nextSr = maxStaged + 1;
  }

  const normalizedLead = {
    Sr: nextSr,
    Date: leadData.Date || new Date().toISOString().slice(0, 10),
    'Company Name': leadData['Company Name'] || leadData.Company || '',
    Location: leadData.Location || '',
    State: leadData.State || '',
    'Product Type': leadData['Product Type'] || 'EOT Crane',
    'Capacity / Specs': leadData['Capacity / Specs'] || leadData.Specs || '',
    Phone: leadData.Phone || '',
    Email: leadData.Email || '',
    'Inquiry Status': leadData['Inquiry Status'] || 'QUOTATION REQ.',
    'Contact Person': leadData['Contact Person'] || '',
    'Lead Source': leadData['Lead Source'] || 'MAIL',
    'Lead Owner': leadData['Lead Owner'] || 'SALES2',
    'Quotation No': leadData['Quotation No'] || '',
    'Quotation Date': leadData['Quotation Date'] || '',
    'Order Value': leadData['Order Value'] || '',
    'Quotation Status': leadData['Quotation Status'] || '',
    'PO Date': leadData['PO Date'] || '',
    'Order Loss Analysis': leadData['Order Loss Analysis'] || '',
    Remarks: leadData.Remarks || '',
    _staged: true,
    _createdAt: new Date().toISOString()
  };

  if (isExcelWritable()) {
    try {
      appendLeadsToExcel([normalizedLead], targetSheet);
      // Also flush any other staged leads if any
      if (staged.length > 0) {
        appendLeadsToExcel(staged, targetSheet);
        saveStagedLeads([]);
      }
      return { success: true, mode: 'excel_direct', lead: normalizedLead, message: 'Saved directly to Lead Tracker.xlsx!' };
    } catch (err) {
      // Fallback to staging
      staged.push(normalizedLead);
      saveStagedLeads(staged);
      return { success: true, mode: 'staged', lead: normalizedLead, message: 'Saved to dashboard. Excel is open; will sync when closed.' };
    }
  } else {
    staged.push(normalizedLead);
    saveStagedLeads(staged);
    return { success: true, mode: 'staged', lead: normalizedLead, message: 'Lead recorded in dashboard. Excel is currently open; will sync to file when Excel is closed.' };
  }
}

/**
 * Flush staged leads into Excel
 */
function syncStagedLeads(targetSheet = '2026-2027') {
  const staged = getStagedLeads();
  if (staged.length === 0) {
    return { success: true, synced: 0, message: 'No staged leads to sync.' };
  }
  if (!isExcelWritable()) {
    return { success: false, synced: 0, error: 'Excel file is currently locked/open. Please save & close Excel, then retry sync.' };
  }
  appendLeadsToExcel(staged, targetSheet);
  saveStagedLeads([]);
  return { success: true, synced: staged.length, message: `Successfully synced ${staged.length} leads to Lead Tracker.xlsx!` };
}

/**
 * Parse raw text/email from RFQs into structured fields
 */
function parseRFQText(rawText) {
  if (!rawText || typeof rawText !== 'string') return {};
  const text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const result = {
    'Company Name': '',
    'Contact Person': '',
    Phone: '',
    Email: '',
    'Product Type': 'EOT Crane',
    'Capacity / Specs': '',
    Location: '',
    State: '',
    Date: new Date().toISOString().slice(0, 10),
    'Lead Source': 'MAIL',
    'Inquiry Status': 'QUOTATION REQ.',
    'Quotation Date': '',
    Remarks: ''
  };

  // 1. Email extraction
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) {
    result.Email = emailMatch[0].trim();
  }

  // 2. Phone extraction (10-digit, +91, slash separated)
  const phoneRegex = /(?:\+91[\s-]?)?[6-9]\d{9}(?:\s*[\/&,]\s*(?:\+91[\s-]?)?[6-9]\d{9})*/g;
  const phones = text.match(phoneRegex);
  if (phones && phones.length > 0) {
    result.Phone = phones[0].trim();
  }

  // 3. Company Name extraction - prioritize formal registered company suffixes
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  
  // Look for dedicated company lines ending with Pvt Ltd / Limited / Industries etc.
  for (const line of lines) {
    if (/@/.test(line)) continue; // ignore email lines
    if (/\b(?:Pvt\.?\s*Ltd\.?|Private\s*Limited|Limited|Ltd\.?|Industries|Mining\s+Equipment|Corporation)\b/i.test(line)) {
      if (!/^(Dear|Please|Best|Regards|Sincerely|Crane|From|To|Cc)/i.test(line)) {
        result['Company Name'] = line.replace(/^(?:Company(?:\s*Name)?|Customer(?:\s*Name)?|Client(?:\s*Name)?)\s*[:\-|]\s*/i, '').replace(/^[,\-:\s]+|[,\-:\s]+$/g, '').trim();
        break;
      }
    }
  }

  if (!result['Company Name']) {
    for (const pat of [
      /(?:Company(?:\s*Name)?|Customer(?:\s*Name)?|Client(?:\s*Name)?)\s*[:\-]\s*([^\n\r,]+)/i,
      /([A-Z][A-Za-z0-9\s&.,'-]+(?:Pvt\.?\s*Ltd\.?|Private\s*Limited|Limited|Ltd\.?|Industries|Enterprises))/i
    ]) {
      const m = text.match(pat);
      if (m && m[1] && !/@/.test(m[1])) {
        result['Company Name'] = m[1].replace(/[\r\n]+/g, ' ').replace(/^[,\-:\s]+|[,\-:\s]+$/g, '').trim();
        break;
      }
    }
  }

  // 4. Contact Person extraction
  const explicitContact = text.match(/(?:Contact\s*Person|Kind\s*Attn\.?|Attn\.?)\s*[:\-|]?\s*([^\n\r]+)/i);
  if (explicitContact && explicitContact[1] && !/@/.test(explicitContact[1]) && !/^(?:Email|Phone|Company|Crane|Safe|Span)/i.test(explicitContact[1].trim())) {
    result['Contact Person'] = explicitContact[1].replace(/^(?:Mr\.|Ms\.|Mrs\.|Dr\.)\s*/i, '').trim();
  }
  // If Tesseract read column-by-column (e.g. Company Name / Contact Person / Email ID then values), look for 2-3 word Title-Case name near email or company
  if (!result['Contact Person']) {
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (/^(?:Best\s*regards|Regards|Thanks\s*&\s*regards|Sincerely)/i.test(l) && lines[i + 1]) {
        let nameCandidate = lines[i + 1].replace(/^(?:Mr\.|Ms\.|Mrs\.|Dr\.)\s*/i, '').trim();
        nameCandidate = nameCandidate.replace(/\s+(?:Factory Manager|General Manager|Manager|Director|Engineer).*$/i, '');
        if (nameCandidate.length > 2 && nameCandidate.length < 50 && !/@/.test(nameCandidate)) {
          result['Contact Person'] = nameCandidate;
          break;
        }
      }
      if (/^[A-Z][a-z]{2,18}\s+[A-Z][a-z]{2,18}$/.test(l) && !/Crane|Girder|Already|Present|Pendant|Technical|Requirement|Customer|Details|India|Private|Limited|Operating|System|Existing|Site/i.test(l)) {
        result['Contact Person'] = l;
        break;
      }
    }
  }

  if (!result['Contact Person']) {
    const m = text.match(/(?:Mr\.|Ms\.|Mrs\.)\s*([A-Za-z\s.]+?)(?=\n|<|\(|$)/i);
    if (m && m[1]) {
      result['Contact Person'] = m[1].trim();
    }
  }

  // 4. Product Type detection - prioritize explicit Crane Type line
  const explicitTypeMatch = text.match(/(?:Crane\s*Type(?:\s*\/\s*Requirement)?|Product\s*Type|Type)\s*[:\-|]\s*([^\n\r]+)/i);
  const typeText = explicitTypeMatch ? explicitTypeMatch[1] : text;

  if (/\bdgeot\b|dg\s*eot|double\s*girder/i.test(typeText)) {
    result['Product Type'] = 'Double Girder EOT Crane';
  } else if (/\bsgeot\b|sg\s*eot|single\s*girder/i.test(typeText)) {
    result['Product Type'] = 'Single Girder EOT Crane';
  } else if (/eot|overhead\s*crane/i.test(typeText)) {
    result['Product Type'] = 'EOT Crane';
  } else if (/gantry|goliath/i.test(typeText)) {
    result['Product Type'] = 'Gantry Crane';
  } else if (/jib/i.test(typeText)) {
    result['Product Type'] = 'Jib Crane';
  } else if (/hoist/i.test(typeText)) {
    result['Product Type'] = 'Hoist';
  } else if (/monorail/i.test(typeText)) {
    result['Product Type'] = 'Monorail';
  } else if (/underslung/i.test(typeText)) {
    result['Product Type'] = 'Underslung';
  }

  // 6. Capacity & Specs extraction
  const specsParts = [];
  const craneTypeMatch = text.match(/(?:Crane\s*Type(?:\s*\/\s*Requirement)?|Type)\s*[:\-|]\s*([^\n\r]+)/i);
  if (craneTypeMatch) specsParts.push(craneTypeMatch[1].trim());

  const qtyMatch = text.match(/(?:Quantity|Qty|Nos\.?)\s*[:\-|]\s*([^\n\r]+)/i);
  if (qtyMatch) specsParts.push(`Qty: ${qtyMatch[1].trim()}`);

  const capMatch = text.match(/(?:Safe\s*Working\s*Load\s*(?:\(SWL\))?|Capacity|SWL|Cap)\s*[:\-|]\s*(\d+(?:\.\d+)?\s*(?:Ton|Tons|T|tonne|MT|kg)[^\n\r]*)/i) || text.match(/(\d+(?:\.\d+)?\s*(?:Ton|Tons|tonne|MT|kg)\b)/i);
  if (capMatch) specsParts.push(`SWL: ${capMatch[1].trim()}`);

  const spanMatch = text.match(/(?:Span(?:\s*\/\s*Width)?)\s*[:\-|]\s*(\d+(?:\.\d+)?\s*(?:m|mtr|mtrs|meter|meters)[^\n\r]*)/i) || text.match(/span\s*(\d+(?:\.\d+)?\s*(?:m|mtr|meter))/i);
  if (spanMatch) specsParts.push(`Span: ${spanMatch[1].trim()}`);

  const liftMatch = text.match(/(?:Height\s*of\s*Lift\s*(?:\(HOL\))?|HOL|Lift)\s*[:\-|]\s*(\d+(?:\.\d+)?\s*(?:m|mtr|mtrs|meter|meters)[^\n\r]*)/i);
  if (liftMatch) specsParts.push(`HOL: ${liftMatch[1].trim()}`);

  const travelMatch = text.match(/(?:Long\s*Travel\s*(?:\(LT\))?|Travel\s*Length|Bay\s*Length)\s*[:\-|]\s*(\d+(?:\.\d+)?\s*(?:m|mtr|mtrs|meter|meters)[^\n\r]*)/i);
  if (travelMatch) specsParts.push(`Long Travel: ${travelMatch[1].trim()}`);

  // If Tesseract read column-by-column, collect standalone "<num> m" lines in order (Span, HOL, Long Travel)
  if (!spanMatch && !liftMatch && !travelMatch) {
    const meterLines = [...text.matchAll(/(?:^|\s)(\d+(?:\.\d+)?\s*(?:m|mtr|mtrs|meters))\b/gim)].map(m => m[1].trim());
    if (meterLines[0]) specsParts.push(`Span: ${meterLines[0]}`);
    if (meterLines[1]) specsParts.push(`HOL: ${meterLines[1]}`);
    if (meterLines[2]) specsParts.push(`Long Travel: ${meterLines[2]}`);
  }

  const opMatch = text.match(/(?:Operation|Control(?:\s*Type)?)\s*[:\-|]\s*([^\n\r]+)/i);
  if (opMatch) specsParts.push(`Control: ${opMatch[1].trim()}`);

  const colMatch = text.match(/(?:Column-to-Column\s*Distance|C-C)\s*[:\-|]\s*([^\n\r]+)/i);
  if (colMatch) specsParts.push(`Col Dist: ${colMatch[1].trim()}`);

  if (/rail\s*[:\-|]?\s*already\s*present/i.test(text)) specsParts.push('Rail: Already Present');
  if (/gantry\s*[:\-|]?\s*already\s*present/i.test(text)) specsParts.push('Gantry: Already Present');
  if (/gantry\s*included/i.test(text)) specsParts.push('Gantry Included');

  if (specsParts.length > 0) {
    result['Capacity / Specs'] = specsParts.join('; ');
  } else {
    // fallback: extract lines under "Crane Specifications" or similar
    const specBlockMatch = text.match(/(?:Crane\s*Specifications?|Requirement|Specs?)[:\s]*\n([\s\S]*?)(?=\n\n|Please|Best regards|Thanks|$)/i);
    if (specBlockMatch) {
      result['Capacity / Specs'] = specBlockMatch[1].replace(/\n+/g, '; ').replace(/-\s*/g, '').trim();
    }
  }

  // 7. Location & State detection
  const indianStates = [
    'Maharashtra', 'Gujarat', 'Karnataka', 'Tamil Nadu', 'Delhi', 'Haryana', 'Uttar Pradesh',
    'Rajasthan', 'Madhya Pradesh', 'Andhra Pradesh', 'Telangana', 'West Bengal', 'Odisha', 'Chhattisgarh', 'Punjab'
  ];
  for (const st of indianStates) {
    const re = new RegExp(`\\b${st}\\b`, 'i');
    if (re.test(text)) {
      result.State = st;
      break;
    }
  }

  const cities = ['Nagpur', 'Pune', 'Mumbai', 'Chennai', 'Bengaluru', 'Bangalore', 'Hyderabad', 'Ahmedabad', 'Surat', 'Vadodara', 'Nashik', 'Aurangabad', 'Kolhapur', 'Coimbatore'];
  for (const city of cities) {
    const re = new RegExp(`\\b${city}\\b`, 'i');
    if (re.test(text)) {
      result.Location = city;
      if (!result.State) {
        if (/nagpur|pune|mumbai|nashik|aurangabad|kolhapur/i.test(city)) result.State = 'Maharashtra';
        if (/ahmedabad|surat|vadodara/i.test(city)) result.State = 'Gujarat';
        if (/chennai|coimbatore/i.test(city)) result.State = 'Tamil Nadu';
        if (/bengaluru|bangalore/i.test(city)) result.State = 'Karnataka';
      }
      break;
    }
  }

  return result;
}

function formatDisplayDate(val) {
  if (!val) return 'N/A';
  if (typeof val === 'number' && val > 30000) {
    const p = XLSX.SSF.parse_date_code(val);
    if (p && p.y && p.m && p.d) {
      const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      return `${String(p.d).padStart(2,'0')}-${months[p.m-1]}-${p.y}`;
    }
  }
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
    const parts = val.split('-');
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${parts[2]}-${months[parseInt(parts[1])-1]}-${parts[0]}`;
  }
  return String(val);
}

/**
 * Format WhatsApp reminder message for all Quotation Required leads
 */
function buildQuotationReqWhatsAppSummary(leads) {
  const reqLeads = leads.filter(l => String(l['Inquiry Status'] || '').toUpperCase().includes('QUOTATION REQ'));
  if (reqLeads.length === 0) {
    return {
      count: 0,
      text: '✅ *MALGUDI CRANES - RFQ REMINDER*\n\nGreat news! There are currently NO pending Quotation Requests. All RFQs have been processed.'
    };
  }

  let msg = `🚨 *MALGUDI CRANES - PENDING QUOTATION REQUESTS (${reqLeads.length})*\n`;
  msg += `📅 *Date:* ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}\n`;
  msg += `📊 *Source:* RFQ.xlsx (RFQ Register) & Lead Tracker\n`;
  msg += `━━━━━━━━━━━━━━━━━━━━━\n\n`;

  reqLeads.forEach((l, idx) => {
    const company = l['Company Name'] || l.Company || 'Unknown Company';
    const contact = l['Contact Person'] || 'N/A';
    const phone = l.Phone || 'N/A';
    const prod = l['Product Type'] || 'Crane';
    const specs = l['Capacity / Specs'] || 'Specs not detailed';
    const date = formatDisplayDate(l.Date);
    const owner = l['Lead Owner'] || 'SALES TEAM';
    const refTag = l['Sr no'] ? `Sr #${l['Sr no']}` : (l['RFQ ID'] ? `Ref: ${l['RFQ ID']}` : `Row #${idx + 1}`);

    msg += `*${idx + 1}. ${company}* (${refTag})\n`;
    msg += `   ▫️ *Product:* ${prod}\n`;
    msg += `   ▫️ *Specs:* ${specs}\n`;
    msg += `   ▫️ *Contact:* ${contact} | 📞 ${phone}\n`;
    msg += `   ▫️ *Inquiry Date:* ${date}\n`;
    msg += `   ▫️ *Owner:* ${owner}\n\n`;
  });

  msg += `━━━━━━━━━━━━━━━━━━━━━\n`;
  msg += `⚠️ *Action Required:* Please expedite technical estimation and share formal proposals promptly to prevent deal slippage.\n`;
  msg += `🔗 *Malgudi BI Hub:* http://localhost:3000/leads.html`;

  return {
    count: reqLeads.length,
    text: msg,
    encodedUrl: `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`
  };
}

/**
 * Format WhatsApp follow-up reminder for Quotation Shared leads
 */
function buildQuotationSharedFollowUps(leads) {
  const sharedLeads = leads.filter(l => {
    const inq = String(l['Inquiry Status'] || '').toUpperCase();
    const quot = String(l['Quotation Status'] || '').toUpperCase();
    const isShared = inq.includes('QUOTATION SHARED') || quot.includes('QUOTATION SENT') || quot.includes('OFFERED');
    const isClosed = inq.includes('WIN') || inq.includes('LOST') || quot.includes('PO RECEIVED') || quot.includes('CLOSED');
    return isShared && !isClosed;
  });

  const now = new Date();

  const categorized = sharedLeads.map(l => {
    let quoteDate = l['Quotation Date'] || l.Date;
    let daysAgo = 0;
    if (quoteDate && typeof quoteDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(quoteDate)) {
      const qd = new Date(quoteDate);
      daysAgo = Math.max(0, Math.floor((now - qd) / (86400 * 1000)));
    } else if (typeof quoteDate === 'number' && quoteDate > 30000) {
      // Excel serial date
      const epoch = new Date(Date.UTC(1899, 11, 30));
      const qd = new Date(epoch.getTime() + quoteDate * 86400 * 1000);
      daysAgo = Math.max(0, Math.floor((now - qd) / (86400 * 1000)));
    }

    let urgency = 'RECENT';
    let urgencyLabel = 'Recent (< 3 days)';
    if (daysAgo >= 14) {
      urgency = 'CRITICAL';
      urgencyLabel = 'Critical (> 14 days)';
    } else if (daysAgo >= 7) {
      urgency = 'DUE';
      urgencyLabel = 'Follow-up Due (7-14 days)';
    } else if (daysAgo >= 3) {
      urgency = 'UPCOMING';
      urgencyLabel = 'First Follow-up (3-7 days)';
    }

    // Client WhatsApp template
    const contactName = l['Contact Person'] || 'Sir/Madam';
    const compName = l['Company Name'] || 'your esteemed organization';
    const quoteNo = l['Quotation No'] || 'our recent crane quotation';
    const prod = l['Product Type'] || 'Crane & Hoist';

    const clientMsg = `Dear ${contactName},\n\nGreetings from Malgudi Cranes & Equipments Pvt. Ltd.!\n\nWe would like to follow up on our offer *${quoteNo}* submitted for your requirement of *${prod}* at *${compName}*.\n\nPlease let us know if you require any technical clarifications, GA drawings, or revised commercial details. We would be pleased to schedule a brief call or plant visit at your convenience.\n\nLooking forward to your valued response.\n\nWarm regards,\n*Malgudi Cranes Sales Team*\n🌐 www.malgudicranes.com`;

    // Internal sales reminder
    const internalMsg = `📌 *FOLLOW-UP REMINDER*\n• Company: *${compName}*\n• Quote No: ${quoteNo}\n• Sent: ${daysAgo} days ago\n• Contact: ${contactName} (${l.Phone || 'No Phone'})\n• Value: ${l['Order Value'] ? '₹' + Number(l['Order Value']).toLocaleString('en-IN') : 'N/A'}\n• Assigned: ${l['Lead Owner'] || 'Sales'}`;

    return {
      ...l,
      daysAgo,
      urgency,
      urgencyLabel,
      clientWhatsAppUrl: l.Phone ? `https://wa.me/${String(l.Phone).replace(/[^0-9]/g, '')}?text=${encodeURIComponent(clientMsg)}` : `https://api.whatsapp.com/send?text=${encodeURIComponent(clientMsg)}`,
      clientMsg,
      internalMsg
    };
  });

  return categorized;
}

function deleteRFQRow(srNo) {
  const existing = getRFQList();
  const targetSr = String(srNo || '').trim();
  const next = existing.filter(r => String(r['Sr no'] || '').trim() !== targetSr);
  if (next.length === existing.length) return false;
  const ws = XLSX.utils.json_to_sheet(next, { header: RFQ_HEADERS });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'RFQ');
  XLSX.writeFile(wb, RFQ_STANDARDIZED_FILE);
  try { XLSX.writeFile(wb, RFQ_FILE); } catch {}
  return true;
}

module.exports = {
  isExcelWritable,
  backupExcel,
  getStagedLeads,
  saveStagedLeads,
  appendLeadsToExcel,
  addLead,
  syncStagedLeads,
  parseRFQText,
  buildQuotationReqWhatsAppSummary,
  buildQuotationSharedFollowUps,
  getRFQList,
  addRFQ,
  deleteRFQRow,
  formatLeadTrackerPasteRow
};
