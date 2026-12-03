const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');
const { PDFParse } = require('pdf-parse');

const DATA_DIR = path.join(__dirname, 'data');
const SALES_DOCS_FILE = path.join(DATA_DIR, 'sales_docs.json');
const SALES_DOCS_DIR = path.join(DATA_DIR, 'sales_docs');

if (!fs.existsSync(SALES_DOCS_DIR)) {
  fs.mkdirSync(SALES_DOCS_DIR, { recursive: true });
}

function loadSalesDocs() {
  try {
    if (!fs.existsSync(SALES_DOCS_FILE)) return [];
    const raw = JSON.parse(fs.readFileSync(SALES_DOCS_FILE, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveSalesDocs(list) {
  fs.writeFileSync(SALES_DOCS_FILE, JSON.stringify(list, null, 2));
}

function parseDateStr(raw) {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})/);
  if (dmy) {
    let y = dmy[3];
    if (y.length === 2) y = '20' + y;
    return `${y}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const dMonY = s.match(/(\d{1,2})[\/\-\s]([A-Za-z]{3,9})[\/\-\s,](\d{2,4})/);
  if (dMonY) {
    const months = { jan:'01', feb:'02', mar:'03', apr:'04', may:'05', jun:'06', jul:'07', aug:'08', sep:'09', oct:'10', nov:'11', dec:'12' };
    const mm = months[dMonY[2].slice(0, 3).toLowerCase()];
    let y = dMonY[3];
    if (y.length === 2) y = '20' + y;
    if (mm) return `${y}-${mm}-${dMonY[1].padStart(2, '0')}`;
  }
  return '';
}

async function parseSalesDocFile(buf, fileName = '', docTypeHint = '') {
  let text = '';
  if (buf && /\.pdf$/i.test(fileName || '')) {
    try {
      const parser = new PDFParse({ data: buf });
      const parsed = await parser.getText();
      text = (parsed && parsed.text) ? parsed.text : '';
    } catch {}
  }

  const lower = `${fileName} ${text}`.toLowerCase();
  let docType = String(docTypeHint || '').toUpperCase();
  if (!docType) {
    if (/tax\s*invoice|invoice\s*no|bill\s*no/i.test(lower)) docType = 'INVOICE';
    else if (/purchase\s*order|\bpo\s*no\b|\bp\.o\.\b/i.test(lower)) docType = 'PO';
    else docType = 'INVOICE';
  }

  let entity = 'MCE';
  if (/malgudi\s+associates/i.test(text) && !/malgudi\s+cranes/i.test(text)) entity = 'MA';

  const invM = text.match(/(?:Tax\s*Invoice\s*No\.?|Invoice\s*No\.?|Inv\.?\s*No\.?)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\/\-_]{2,35})/i);
  const poM = text.match(/(?:Purchase\s*Order\s*No\.?|P\.?O\.?\s*No\.?|Order\s*No\.?)\s*[:#\-]?\s*\n?\s*([A-Z0-9][A-Z0-9\/\-_\r\n]{2,40})/i);
  const cleanPoNo = poM ? poM[1].replace(/[\r\n]+\s*/g, '').trim() : '';
  const docNo = docType === 'PO'
    ? (cleanPoNo || fileName.replace(/\.[^.]+$/, '').slice(0, 35))
    : (invM ? invM[1].trim() : fileName.replace(/\.[^.]+$/, '').slice(0, 35));
  const poRef = cleanPoNo;

  const dtM = text.match(/(?:Invoice\s*Date|P\.?\s*O\.?\s*Date|Order\s*Date|Document\s*Date|PO\s*Dt\.?|Dated|Date)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-\.\s](?:\d{1,2}|[A-Za-z]{3,9})[\/\-\.\s,]+\d{2,4})/i);
  const parsedDt = dtM ? parseDateStr(dtM[1]) : '';
  const dateDetected = Boolean(parsedDt);
  const date = parsedDt || new Date().toISOString().slice(0, 10);

  let customer = '';
  const custM = text.match(/(?:For\s+([A-Z0-9][A-Za-z0-9\s&.,'()\-]{3,70})|(?:Bill\s*To|Buyer\s*\(Bill\s*to\)|Customer\s*Name|Consignee)\s*[:\-]?\s*\n?\s*([A-Z0-9][A-Za-z0-9\s&.,'()\-]{2,70}))/i);
  if (custM) {
    const rawLine = (custM[1] || custM[2] || '').split(/\r?\n/)[0].replace(/,\s*$/, '').trim();
    if (rawLine && !/malgudi|authorized|signatory/i.test(rawLine)) customer = rawLine;
  }
  if (!customer) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length >= 4 && l.length <= 85);
    const compRe = /\b(limited|ltd\.?|pvt\.?|private|industries|engineering|engineers|automation|equipments|motors|technologies|solutions|enterprises|corp\.?|systems|components|forge|foundry|steel)\b/i;
    const hit = lines.find(l => compRe.test(l) && !/malgudi|terms\s*&|declaration|gstin|cin:|email|http|www\.|page\s+\d/i.test(l));
    if (hit) customer = hit.replace(/,\s*$/, '').trim();
  }

  let product = 'Crane / Equipment';
  if (/double\s*girder|\bdgeot\b/i.test(text)) product = 'Double Girder EOT Crane';
  else if (/single\s*girder|\bsgeot\b/i.test(text)) product = 'Single Girder EOT Crane';
  else if (/gantry|goliath/i.test(text)) product = 'Gantry Crane';
  else if (/jib\s*crane/i.test(text)) product = 'Jib Crane';
  else if (/kbk|light\s*crane/i.test(text)) product = 'KBK / Light Crane System';
  else if (/monorail/i.test(text)) product = 'Monorail System';
  else if (/hoist/i.test(text)) product = 'Electric Hoist';

  const grabMoney = (re) => {
    const m = text.match(re);
    if (!m) return 0;
    const n = Number(String(m[1]).replace(/,/g, ''));
    return (!isNaN(n) && n > 0) ? Math.round(n) : 0;
  };

  let basicVal = grabMoney(/(?:Total\s*P\.?\s*O\.?\s*Value\s*without\s*Tax(?:\s*in\s*INR)?|Taxable\s*Value|Taxable\s*Amount(?:\s*\(Rs\.?\))?|Sub\s*Total|Basic\s*Value|Total\s*Before\s*Tax)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (!basicVal) basicVal = grabMoney(/\bAMOUNT\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2})/i);

  let grossVal = grabMoney(/(?:Total\s*P\.?\s*O\.?\s*Value\s*with\s*Tax(?:\s*in\s*INR)?|Grand\s*Total|Total\s*Order\s*Value|Invoice\s*Total|Total\s*Amount|Net\s*Payable|Total\s*Value)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i);

  let gstVal = grabMoney(/(?:Total\s*GST|IGST|GST\s*Amount|Tax\s*Amount)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (!gstVal) {
    const cgst = grabMoney(/CGST\s*[:\-]?\s*([\d,]+\.\d{2})/i);
    const sgst = grabMoney(/SGST\s*[:\-]?\s*([\d,]+\.\d{2})/i);
    if (cgst || sgst) gstVal = cgst + sgst;
  }

  if (!basicVal && grossVal && gstVal && grossVal > gstVal) basicVal = grossVal - gstVal;
  if (!gstVal && grossVal && basicVal && grossVal > basicVal) gstVal = grossVal - basicVal;
  if (!basicVal && grossVal && !gstVal) {
    basicVal = Math.round(grossVal / 1.18);
    gstVal = grossVal - basicVal;
  }
  if (basicVal && !grossVal) {
    if (!gstVal) gstVal = Math.round(basicVal * 0.18);
    grossVal = basicVal + gstVal;
  }

  return {
    docType,
    entity,
    docNo,
    poRef,
    date,
    dateDetected,
    uploadDate: new Date().toISOString().slice(0, 10),
    customer: customer.toUpperCase(),
    product,
    qty: 1,
    basicValue: basicVal,
    gstValue: gstVal,
    grossValue: grossVal,
    fileName
  };
}

function addSalesDoc(payload = {}) {
  const list = loadSalesDocs();
  let savedFileName = '';
  if (payload.dataUrl && typeof payload.dataUrl === 'string') {
    const m = payload.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!m) throw new Error('Invalid base64 file payload');
    const buf = Buffer.from(m[2], 'base64');
    const safeOrig = String(payload.fileName || 'document.pdf').replace(/[^a-zA-Z0-9._\-\s]/g, '_').trim();
    savedFileName = `${String(payload.docType || 'DOC').toUpperCase()}_${Date.now()}_${safeOrig}`;
    fs.writeFileSync(path.join(SALES_DOCS_DIR, savedFileName), buf);
  }

  const basic = Number(payload.basicValue) || 0;
  const gst = Number(payload.gstValue) || 0;
  const gross = Number(payload.grossValue) || (basic + gst);

  const docType = String(payload.docType || 'INVOICE').toUpperCase() === 'PO' ? 'PO' : 'INVOICE';
  const poStatus = String(payload.poStatus || (docType === 'PO' ? 'OPEN' : 'CLOSED')).toUpperCase();
  const invoiceStatus = String(payload.invoiceStatus || (docType === 'INVOICE' ? 'DONE' : 'PENDING')).toUpperCase();

  const item = {
    id: `SDOC_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    docType,
    entity: String(payload.entity || 'MCE').toUpperCase(),
    date: payload.date || new Date().toISOString().slice(0, 10),
    uploadDate: payload.uploadDate || new Date().toISOString().slice(0, 10),
    docNo: String(payload.docNo || '').trim(),
    poRef: String(payload.poRef || '').trim(),
    customer: String(payload.customer || '').trim().toUpperCase(),
    product: String(payload.product || 'Crane / Equipment').trim(),
    qty: Number(payload.qty) || 1,
    basicValue: basic,
    gstValue: gst,
    grossValue: gross,
    poStatus,
    invoiceStatus,
    remarks: String(payload.remarks || '').trim(),
    file: savedFileName,
    fileName: payload.fileName || savedFileName,
    createdAt: new Date().toISOString()
  };

  // If an INVOICE is uploaded with a PO Ref matching an existing OPEN PO, mark that PO's invoiceStatus = DONE
  if (docType === 'INVOICE' && item.poRef) {
    const refNorm = item.poRef.toLowerCase();
    list.forEach(existing => {
      if (existing.docType === 'PO' && String(existing.docNo || '').trim().toLowerCase() === refNorm) {
        existing.invoiceStatus = 'DONE';
        existing.poStatus = 'CLOSED';
        existing.updatedAt = new Date().toISOString();
      }
    });
  }

  list.unshift(item);
  saveSalesDocs(list);
  return item;
}

function updateSalesDoc(id, updates = {}) {
  const list = loadSalesDocs();
  const idx = list.findIndex(x => x.id === id);
  if (idx === -1) return null;
  const clean = { ...updates };
  delete clean.id;
  if (clean.dataUrl && typeof clean.dataUrl === 'string') {
    const m = clean.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (m) {
      const ext = path.extname(clean.fileName || '') || (m[1].includes('pdf') ? '.pdf' : '.bin');
      const storedFile = `${id}${ext}`;
      fs.writeFileSync(path.join(SALES_DOCS_DIR, storedFile), Buffer.from(m[2], 'base64'));
      clean.file = storedFile;
    }
  }
  delete clean.dataUrl;
  list[idx] = { ...list[idx], ...clean, updatedAt: new Date().toISOString() };
  saveSalesDocs(list);
  return list[idx];
}

function deleteSalesDoc(id) {
  const list = loadSalesDocs();
  const target = list.find(x => x.id === id);
  if (!target) return false;
  if (target.file) {
    const fp = path.join(SALES_DOCS_DIR, target.file);
    if (fs.existsSync(fp)) { try { fs.unlinkSync(fp); } catch {} }
  }
  saveSalesDocs(list.filter(x => x.id !== id));
  return true;
}

function getSalesDocFilePath(id) {
  const item = loadSalesDocs().find(x => x.id === id);
  if (!item || !item.file) return null;
  const fp = path.join(SALES_DOCS_DIR, item.file);
  return fs.existsSync(fp) ? { fp, fileName: item.fileName || item.file } : null;
}

function excelDateToStr(v) {
  if (v === null || v === undefined || v === '') return '';
  const num = Number(v);
  if (!Number.isNaN(num) && num > 20000 && num < 80000) {
    return new Date(Math.round((num - 25569) * 86400 * 1000)).toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  const parsed = parseDateStr(s);
  return /^\d{4}-\d{2}-\d{2}$/.test(parsed) ? parsed : s;
}

function shortEntity(raw) {
  const s = String(raw || '').toUpperCase();
  if (s.includes('CHALUKKYA') || s.includes('CE')) return 'CE';
  if (s.includes('ASSOCIATES') || s === 'MA') return 'MA';
  if (s.includes('CRANES') || s.includes('MCE') || s.includes('PRIVATE')) return 'MCE';
  return String(raw || '').trim() || 'MCE';
}

function normalizeMasterStatus(raw) {
  const s = String(raw || '').trim();
  const u = s.toUpperCase();
  if (u === 'CLOSED' || u === 'COMPLETE' || u === 'COMPLETED') return 'CLOSED';
  if (u === 'OPEN' || u === 'PENDING') return 'OPEN';
  if (u.includes('STATUS')) return 'STATUS UPDATE';
  if (u === 'APPROVED') return 'APPROVED';
  return u || 'OPEN';
}

function readWorkbookSafe(fp) {
  if (!fp || !fs.existsSync(fp)) return null;
  const stat = fs.statSync(fp);
  const wb = XLSX.read(fs.readFileSync(fp), { type: 'buffer' });
  return { wb, mtime: stat.mtime.toISOString(), path: fp };
}

function getLiveMasterPOs() {
  const poListPath = path.join(DATA_DIR, 'PO_LIST_26-27.xlsx');
  const yUpdatedPath = 'Y:\\PO Download\\Purchase_Orders_Master_Updated.xlsx';
  const yMasterPath = 'Y:\\PO Download\\Purchase_Orders_Master.xlsx';

  const itemsMap = new Map();
  const sources = [];

  // 1. Read FY 26-27 Consolidated PO Register (PO_LIST_26-27.xlsx)
  const poListRes = readWorkbookSafe(poListPath);
  if (poListRes) {
    const sheetName = poListRes.wb.SheetNames.find(n => /consolidated_po/i.test(n)) || poListRes.wb.SheetNames[0];
    const rows = XLSX.utils.sheet_to_json(poListRes.wb.Sheets[sheetName], { header: 1, defval: '' });
    const hdrIdx = rows.findIndex(r => r.some(c => /po\s*number/i.test(String(c))) && r.some(c => /buyer/i.test(String(c))));
    let count = 0;
    if (hdrIdx !== -1) {
      const hdr = rows[hdrIdx].map(h => String(h || '').trim().toLowerCase());
      const col = re => hdr.findIndex(h => re.test(h));
      const cSr = col(/^sr/), cMonth = col(/^month/), cPo = col(/po\s*number/), cDate = col(/^date$/),
        cBuyer = col(/buyer/), cVendor = col(/vendor/), cDesc = col(/desc/),
        cBasic = col(/basic/), cGst = col(/gst/), cTotal = col(/total/),
        cDisp = col(/dispatch/), cStat = col(/status/);

      for (let i = hdrIdx + 1; i < rows.length; i++) {
        const r = rows[i];
        const poNo = String(r[cPo] || '').trim();
        if (!poNo || /^total$/i.test(poNo)) continue;
        const key = poNo.toUpperCase();
        count++;
        itemsMap.set(key, {
          srNo: r[cSr] || count,
          month: String(r[cMonth] || '').trim(),
          poNumber: poNo,
          date: excelDateToStr(r[cDate]),
          buyer: String(r[cBuyer] || '').trim(),
          vendorFull: String(r[cVendor] || '').trim(),
          entity: shortEntity(r[cVendor]),
          description: String(r[cDesc] || '').trim(),
          basicValue: Number(r[cBasic]) || 0,
          gstValue: Number(r[cGst]) || 0,
          totalValue: Number(r[cTotal]) || 0,
          dispatchDate: excelDateToStr(r[cDisp]),
          status: normalizeMasterStatus(r[cStat]),
          rawStatus: String(r[cStat] || '').trim(),
          source: 'PO_LIST_26-27.xlsx'
        });
      }
    }
    sources.push({ name: 'PO_LIST_26-27.xlsx', path: poListPath, exists: true, mtime: poListRes.mtime, count });
  } else {
    sources.push({ name: 'PO_LIST_26-27.xlsx', path: poListPath, exists: false, count: 0 });
  }

  // 2. Read live Y:\PO Download\Purchase_Orders_Master_Updated.xlsx (fallback Purchase_Orders_Master.xlsx)
  const yPath = fs.existsSync(yUpdatedPath) ? yUpdatedPath : yMasterPath;
  const yRes = readWorkbookSafe(yPath);
  if (yRes) {
    const sheetName = yRes.wb.SheetNames.find(n => /po\s*summary/i.test(n)) || yRes.wb.SheetNames[0];
    const rows = XLSX.utils.sheet_to_json(yRes.wb.Sheets[sheetName], { header: 1, defval: '' });
    const hdrIdx = rows.findIndex(r => r.some(c => /po\s*number/i.test(String(c))) && r.some(c => /buyer/i.test(String(c))));
    let count = 0;
    if (hdrIdx !== -1) {
      const hdr = rows[hdrIdx].map(h => String(h || '').trim().toLowerCase());
      const col = re => hdr.findIndex(h => re.test(h));
      const cSr = col(/^sr/), cPo = col(/po\s*number/), cDate = col(/^date$/),
        cBuyer = col(/buyer/), cVendor = col(/vendor/), cDesc = col(/desc/),
        cBasic = col(/basic/), cGst = col(/gst/), cTotal = col(/total/),
        cDisp = col(/dispatch/), cStat = col(/^status$/);

      for (let i = hdrIdx + 1; i < rows.length; i++) {
        const r = rows[i];
        const poNo = String(r[cPo] || '').trim();
        if (!poNo) continue;
        const key = poNo.toUpperCase();
        count++;
        if (!itemsMap.has(key)) {
          const dt = excelDateToStr(r[cDate]);
          const monthLabel = /^\d{4}-\d{2}/.test(dt)
            ? new Date(dt + 'T00:00:00').toLocaleString('en-US', { month: 'long' })
            : '';
          itemsMap.set(key, {
            srNo: itemsMap.size + 1,
            month: monthLabel,
            poNumber: poNo,
            date: dt,
            buyer: String(r[cBuyer] || '').trim(),
            vendorFull: String(r[cVendor] || '').trim(),
            entity: shortEntity(r[cVendor]),
            description: String(r[cDesc] || '').trim(),
            basicValue: Number(r[cBasic]) || 0,
            gstValue: Number(r[cGst]) || 0,
            totalValue: Number(r[cTotal]) || 0,
            dispatchDate: excelDateToStr(r[cDisp]),
            status: normalizeMasterStatus(r[cStat]),
            rawStatus: String(r[cStat] || '').trim(),
            source: path.basename(yPath)
          });
        }
      }
    }
    sources.push({ name: path.basename(yPath), path: yPath, exists: true, mtime: yRes.mtime, count });
  } else {
    sources.push({ name: 'Purchase_Orders_Master_Updated.xlsx', path: yUpdatedPath, exists: false, count: 0 });
  }

  const items = Array.from(itemsMap.values()).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const sum = (arr, k) => arr.reduce((s, x) => s + (Number(x[k]) || 0), 0);
  const openItems = items.filter(x => x.status === 'OPEN');
  const closedItems = items.filter(x => x.status === 'CLOSED');
  const statusItems = items.filter(x => x.status === 'STATUS UPDATE');
  const approvedItems = items.filter(x => x.status === 'APPROVED');

  return {
    items,
    sources,
    summary: {
      totalOrders: items.length,
      openCount: openItems.length,
      closedCount: closedItems.length,
      statusUpdateCount: statusItems.length,
      approvedCount: approvedItems.length,
      totalBasic: sum(items, 'basicValue'),
      totalGst: sum(items, 'gstValue'),
      totalGross: sum(items, 'totalValue'),
      openValue: sum(openItems, 'totalValue'),
      closedValue: sum(closedItems, 'totalValue'),
      statusValue: sum(statusItems, 'totalValue')
    }
  };
}

function syncMasterPOsToSalesDocs(onlyNew = true) {
  const master = getLiveMasterPOs();
  const list = loadSalesDocs();
  const existingPos = new Set(
    list.filter(x => x.docType === 'PO').map(x => String(x.docNo || '').trim().toUpperCase())
  );
  let added = 0;
  const toAdd = [];
  for (let i = 0; i < master.items.length; i++) {
    const p = master.items[i];
    const key = String(p.poNumber || '').trim().toUpperCase();
    if (!key || (onlyNew && existingPos.has(key))) continue;
    existingPos.add(key);
    const isClosed = p.status === 'CLOSED';
    toAdd.push({
      id: `SDOC_XL_${Date.now()}_${i}`,
      docType: 'PO',
      entity: p.entity || 'MCE',
      date: p.date || '',
      month: p.month || '',
      docNo: p.poNumber,
      poRef: p.poNumber,
      customer: p.buyer || '',
      product: p.description || '',
      qty: 1,
      basicValue: Number(p.basicValue) || 0,
      gstValue: Number(p.gstValue) || 0,
      grossValue: Number(p.totalValue) || 0,
      dispatchDate: p.dispatchDate || '',
      poStatus: isClosed ? 'CLOSED' : 'OPEN',
      invoiceStatus: isClosed ? 'DONE' : 'PENDING',
      source: p.source || 'Excel',
      createdAt: new Date().toISOString()
    });
    added++;
  }
  if (toAdd.length) {
    const merged = [...list, ...toAdd];
    saveSalesDocs(merged);
  }
  return { added, total: list.length + added, sources: master.sources };
}

function ensureExcelPOsSeeded() {
  const list = loadSalesDocs();
  if (!list.some(x => x.docType === 'PO')) {
    syncMasterPOsToSalesDocs(true);
  }
}

function parseTallySalesRegisterCsv(csvText) {
  const wb = XLSX.read(csvText, { type: 'string', raw: true });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  return parseTallySalesRegisterRows(rows);
}

function parseTallySalesRegisterRows(rows) {
  const out = [];
  let currentEntity = 'MCE';
  let colMap = null;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i].map(c => String(c ?? '').trim());
    const joined = r.join(' ').toUpperCase();
    if (!joined.replace(/,/g, '').trim()) continue;

    if (!/^\d{4}-\d{2}-\d{2}/.test(r[0]) && !/^sales$/i.test(r[2] || '')) {
      if (joined.includes('MALGUDI CRANES AND EQUIPMENTS')) { currentEntity = 'MCE'; continue; }
      if (joined.includes('MALGUDI ASSOCIATES')) { currentEntity = 'MA'; continue; }
      if (joined.includes('CHALUKKYA')) { currentEntity = 'CE'; continue; }
    }

    // Detect header row
    if (r.some(c => /^date$/i.test(c)) && r.some(c => /voucher\s*no/i.test(c))) {
      const lower = r.map(c => c.toLowerCase());
      const findCol = re => lower.findIndex(h => re.test(h));
      colMap = {
        date: findCol(/^date$/),
        customer: findCol(/particulars|customer|buyer/),
        vType: findCol(/voucher\s*type/),
        vNo: findCol(/voucher\s*no/),
        poRef: findCol(/voucher\s*ref|po\s*no|po\s*ref/),
        qty: findCol(/qty|quantity/),
        basic: findCol(/^value$|basic/),
        gross: findCol(/gross/)
      };
      continue;
    }

    if (!colMap) continue;
    const dateRaw = r[colMap.date] || '';
    const customer = r[colMap.customer] || '';
    const docNo = r[colMap.vNo] || '';
    if (!docNo || /grand\s*total/i.test(customer) || /grand\s*total/i.test(joined)) continue;
    if (/^\(?\s*cancelled\s*\)?$/i.test(customer)) continue;

    const isoDate = excelDateToStr(dateRaw) || parseDateStr(dateRaw);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) continue;

    const poRef = (colMap.poRef >= 0 ? r[colMap.poRef] : '') || '';
    const qty = Number(String(colMap.qty >= 0 ? r[colMap.qty] : '1').replace(/,/g, '')) || 1;
    const basicValue = Number(String(colMap.basic >= 0 ? r[colMap.basic] : '0').replace(/,/g, '')) || 0;
    const grossValue = Number(String(colMap.gross >= 0 ? r[colMap.gross] : '0').replace(/,/g, '')) || 0;
    const gstValue = Math.max(0, Math.round((grossValue - basicValue) * 100) / 100);

    const rowEntity = /^MA\d/i.test(docNo) ? 'MA' : (/^MCE\d/i.test(docNo) ? 'MCE' : currentEntity);

    out.push({
      docType: 'INVOICE',
      entity: rowEntity,
      date: isoDate,
      docNo,
      poRef: /^verbal$/i.test(poRef) ? 'VERBAL' : poRef,
      customer,
      product: 'Sales Register Invoice',
      qty,
      basicValue,
      gstValue,
      grossValue,
      poStatus: 'CLOSED',
      invoiceStatus: 'DONE',
      source: 'Bulk Invoice Upload'
    });
  }
  return out;
}

function bulkImportInvoices({ csvText, fileBase64, fileName } = {}) {
  let items = [];
  if (fileBase64) {
    const m = String(fileBase64).match(/^data:([^;]+);base64,(.+)$/);
    const buf = Buffer.from(m ? m[2] : fileBase64, 'base64');
    const wb = XLSX.read(buf, { type: 'buffer' });
    for (const sName of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sName], { header: 1, defval: '' });
      items.push(...parseTallySalesRegisterRows(rows));
    }
  } else if (csvText) {
    items = parseTallySalesRegisterCsv(csvText);
  }

  const list = loadSalesDocs();
  const existingInv = new Set(
    list.filter(x => x.docType === 'INVOICE').map(x => String(x.docNo || '').trim().toUpperCase())
  );

  let added = 0;
  let updated = 0;
  let posClosed = 0;

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const key = String(it.docNo || '').trim().toUpperCase();
    if (!key) continue;

    if (existingInv.has(key)) {
      const idx = list.findIndex(x => x.docType === 'INVOICE' && String(x.docNo || '').trim().toUpperCase() === key);
      if (idx !== -1) {
        list[idx] = { ...list[idx], ...it, updatedAt: new Date().toISOString() };
        updated++;
      }
    } else {
      existingInv.add(key);
      list.unshift({
        id: `SDOC_INV_${Date.now()}_${i}`,
        ...it,
        createdAt: new Date().toISOString()
      });
      added++;
    }

    // Auto-close matching PO
    const poKey = String(it.poRef || '').trim().toUpperCase();
    if (poKey && poKey !== 'VERBAL' && poKey !== key) {
      list.forEach(p => {
        if (p.docType === 'PO' && String(p.docNo || '').trim().toUpperCase() === poKey) {
          if (p.poStatus !== 'CLOSED' || p.invoiceStatus !== 'DONE') posClosed++;
          p.poStatus = 'CLOSED';
          p.invoiceStatus = 'DONE';
          p.updatedAt = new Date().toISOString();
        }
      });
    }
  }

  saveSalesDocs(list);
  return { parsed: items.length, added, updated, posClosed, total: list.length };
}

function filterSalesDocsForReport({ docType = 'ALL', poStatus = '', invoiceStatus = '', entity = '' } = {}) {
  let list = loadSalesDocs();
  const dt = String(docType || 'ALL').toUpperCase();
  if (dt === 'PO' || dt === 'INVOICE') list = list.filter(x => x.docType === dt);
  if (poStatus) list = list.filter(x => x.poStatus === String(poStatus).toUpperCase());
  if (invoiceStatus) list = list.filter(x => x.invoiceStatus === String(invoiceStatus).toUpperCase());
  if (entity) list = list.filter(x => String(x.entity || '').toUpperCase() === String(entity).toUpperCase());
  return list;
}

function fmtInrPdf(n) {
  return 'Rs. ' + Math.round(Number(n) || 0).toLocaleString('en-IN');
}

function generateSalesDocsReportPdf(opts = {}) {
  const items = filterSalesDocsForReport(opts);
  const dt = String(opts.docType || 'ALL').toUpperCase();
  const title = dt === 'PO'
    ? 'Purchase Orders (PO) Executive Report'
    : (dt === 'INVOICE' ? 'Tax Invoices Executive Report' : 'PO & Invoice Executive Report');

  const pos = items.filter(x => x.docType === 'PO');
  const invs = items.filter(x => x.docType === 'INVOICE');
  const poOpen = pos.filter(x => x.poStatus === 'OPEN');
  const poClosed = pos.filter(x => x.poStatus === 'CLOSED');
  const sumG = arr => arr.reduce((s, x) => s + (Number(x.grossValue) || 0), 0);
  const sumB = arr => arr.reduce((s, x) => s + (Number(x.basicValue) || 0), 0);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 36, bufferPages: true });
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const left = 36;
    const contentW = doc.page.width - 72;
    let y = 34;

    doc.roundedRect(left, y, contentW, 54, 6).fill('#0f172a');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(14).text('MALGUDI CRANES & EQUIPMENTS PVT. LTD.', left + 14, y + 10, { lineBreak: false });
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(9).text(`${title}  •  Generated ${new Date().toISOString().slice(0, 10)}`, left + 14, y + 30, { lineBreak: false });
    y += 66;

    const cards = dt === 'INVOICE'
      ? [
          { lbl: 'TOTAL INVOICES', val: String(invs.length), sub: fmtInrPdf(sumG(invs)), c: '#3b82f6' },
          { lbl: 'BASIC VALUE', val: fmtInrPdf(sumB(invs)), sub: 'Excl. GST', c: '#06b6d4' },
          { lbl: 'INVOICE DONE', val: String(invs.filter(x => x.invoiceStatus === 'DONE').length), sub: fmtInrPdf(sumG(invs)), c: '#10b981' },
          { lbl: 'GROSS TOTAL', val: fmtInrPdf(sumG(invs)), sub: 'Incl. GST', c: '#6366f1' }
        ]
      : [
          { lbl: 'TOTAL POs', val: String(pos.length), sub: fmtInrPdf(sumG(pos)), c: '#3b82f6' },
          { lbl: 'PO OPEN', val: String(poOpen.length), sub: fmtInrPdf(sumG(poOpen)), c: '#f59e0b' },
          { lbl: 'PO CLOSED', val: String(poClosed.length), sub: fmtInrPdf(sumG(poClosed)), c: '#10b981' },
          { lbl: 'INVOICES', val: String(invs.length), sub: fmtInrPdf(sumG(invs)), c: '#6366f1' }
        ];

    const cardW = (contentW - 18) / 4;
    cards.forEach((c, idx) => {
      const cx = left + idx * (cardW + 6);
      doc.roundedRect(cx, y, cardW, 50, 5).fillAndStroke('#f8fafc', '#cbd5e1');
      doc.rect(cx, y, cardW, 3).fill(c.c);
      doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(6.8).text(c.lbl, cx + 8, y + 8, { width: cardW - 16, lineBreak: false });
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(11).text(c.val, cx + 8, y + 20, { width: cardW - 16, lineBreak: false });
      doc.fillColor('#475569').font('Helvetica').fontSize(7).text(c.sub, cx + 8, y + 36, { width: cardW - 16, lineBreak: false });
    });
    y += 64;

    const colW = [38, 56, 86, 155, 75, 58, 55];
    const headers = ['Ent', 'Date', 'Doc No', 'Customer', 'Gross (INR)', 'PO St', 'Inv St'];
    const drawHeader = () => {
      doc.rect(left, y, contentW, 18).fill('#1e293b');
      let cx = left + 4;
      headers.forEach((h, i) => {
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.2).text(h, cx, y + 5, { width: colW[i] - 4, lineBreak: false });
        cx += colW[i];
      });
      y += 18;
    };

    drawHeader();
    items.slice(0, 350).forEach((x, idx) => {
      if (y + 18 > doc.page.height - 36) {
        doc.addPage();
        y = 36;
        drawHeader();
      }
      if (idx % 2 === 1) doc.rect(left, y, contentW, 16).fill('#f8fafc');
      let cx = left + 4;
      const row = [
        x.entity || 'MCE',
        String(x.date || '').slice(0, 10),
        String(x.docNo || '').slice(0, 20),
        String(x.customer || '').slice(0, 34),
        Math.round(Number(x.grossValue) || 0).toLocaleString('en-IN'),
        x.poStatus || 'OPEN',
        x.invoiceStatus || 'PENDING'
      ];
      row.forEach((val, i) => {
        doc.fillColor('#0f172a').font('Helvetica').fontSize(6.8).text(val, cx, y + 4, { width: colW[i] - 4, lineBreak: false });
        cx += colW[i];
      });
      y += 16;
    });

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.fillColor('#64748b').font('Helvetica').fontSize(7)
        .text(`Malgudi Cranes & Equipments Pvt. Ltd. — ${title}  |  Page ${i + 1} of ${range.count}`,
          left, doc.page.height - 22, { width: contentW, align: 'center', lineBreak: false });
    }
    doc.end();
  });
}

function renderSalesDocsReportWordHtml(opts = {}) {
  const items = filterSalesDocsForReport(opts);
  const dt = String(opts.docType || 'ALL').toUpperCase();
  const title = dt === 'PO'
    ? 'Purchase Orders (PO) Executive Report'
    : (dt === 'INVOICE' ? 'Tax Invoices Executive Report' : 'PO & Invoice Executive Report');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const sumG = arr => arr.reduce((s, x) => s + (Number(x.grossValue) || 0), 0);
  const pos = items.filter(x => x.docType === 'PO');
  const invs = items.filter(x => x.docType === 'INVOICE');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head>
  <body style="font-family:Calibri,Arial,sans-serif;color:#0f172a;font-size:10pt;">
    <h2 style="color:#1e3a8a;margin-bottom:4px;">MALGUDI CRANES &amp; EQUIPMENTS PVT. LTD. — ${esc(title)}</h2>
    <p style="color:#475569;margin-top:0;">Generated: ${new Date().toISOString().slice(0, 10)} | Records: ${items.length} | POs: ${pos.length} (${fmtInrPdf(sumG(pos))}) | Invoices: ${invs.length} (${fmtInrPdf(sumG(invs))})</p>
    <table border="1" cellspacing="0" cellpadding="4" style="width:100%;border-collapse:collapse;border-color:#cbd5e1;font-size:8.5pt;">
      <tr style="background:#1e293b;color:#ffffff;">
        <th>Type</th><th>Entity</th><th>Date</th><th>Doc No</th><th>Customer</th><th>Product</th><th align="right">Basic</th><th align="right">Gross</th><th>PO Status</th><th>Invoice Status</th>
      </tr>
      ${items.map(x => `
        <tr>
          <td>${esc(x.docType)}</td><td>${esc(x.entity)}</td><td>${esc(x.date)}</td><td>${esc(x.docNo)}</td>
          <td>${esc(x.customer)}</td><td>${esc(x.product)}</td>
          <td align="right">${Math.round(Number(x.basicValue) || 0).toLocaleString('en-IN')}</td>
          <td align="right">${Math.round(Number(x.grossValue) || 0).toLocaleString('en-IN')}</td>
          <td>${esc(x.poStatus)}</td><td>${esc(x.invoiceStatus)}</td>
        </tr>`).join('')}
    </table>
  </body></html>`;
}

module.exports = {
  loadSalesDocs,
  parseSalesDocFile,
  addSalesDoc,
  updateSalesDoc,
  deleteSalesDoc,
  getSalesDocFilePath,
  getLiveMasterPOs,
  syncMasterPOsToSalesDocs,
  ensureExcelPOsSeeded,
  bulkImportInvoices,
  generateSalesDocsReportPdf,
  renderSalesDocsReportWordHtml
};
