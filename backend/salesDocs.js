const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');
const { PDFParse } = require('pdf-parse');
const productCategories = require('../frontend/shared/product-categories');

const DATA_DIR = path.join(__dirname, 'data');
const SALES_DOCS_FILE = path.join(DATA_DIR, 'sales_docs.json');
const SALES_DOCS_DIR = path.join(DATA_DIR, 'sales_docs');
let excelPOsChecked = false;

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

async function parseSalesDocFile(buf, fileName = '', docTypeHint = '', pricing = {}) {
  let text = '';
  if (buf && /\.pdf$/i.test(fileName || '')) {
    try {
      const parser = new PDFParse({ data: buf });
      try {
        const parsed = await parser.getText();
        text = (parsed?.text || '').replace(/^--\s*\d+\s+of\s+\d+\s*--$/gm, '').trim();
      } finally {
        await parser.destroy();
      }
    } catch {}
  }

  const lower = `${fileName} ${text}`.toLowerCase();
  let docType = String(docTypeHint || '').toUpperCase();
  if (!docType) {
    if (/tax\s*invoice|invoice\s*no|bill\s*no/i.test(lower)) docType = 'INVOICE';
    else if (/purchase\s*order|\bpo\s*no\b|\bp\.o\.\b/i.test(lower)) docType = 'PO';
    else docType = 'INVOICE';
  }
  const detectedUsd = /\b(?:currency\s*[:=]?\s*USD|(?:total(?:\s+amount)?|amount\s+due)\s*[:=]?\s*(?:USD\b|US\$)|USD\s*[\d,]+\.\d{2,3}\b)/i.test(text);
  const currency = pricing.currency === 'USD' || detectedUsd ? 'USD' : 'INR';
  const gstMode = pricing.gstMode === 'NO_GST' ? 'NO_GST' : 'APPLICABLE';

  let entity = 'MCE';
  if (/malgudi\s+associates/i.test(text) && !/malgudi\s+cranes/i.test(text)) entity = 'MA';

  const invTallyM = text.match(/(?:Doc\s*No\.?\s*[:\-]?\s*Tax\s*Invoice\s*-\s*|Tax\s*Invoice\s*No\.?|Invoice\s*No\.?(?:\s*e-Way\s*Bill\s*No\.?)?|Inv\.?\s*No\.?)\s*[:#\-]?\s*[\r\n]*\s*([A-Z]{2,5}\d{1,6}\/\d{2}-\d{2}|(?!e-?Way)[A-Z0-9][A-Z0-9\/\-_]{2,35})/i);
  const invCodeFallback = text.match(/\b((?:MCE|MA|CE)\d{1,6}\/\d{2}-\d{2})\b/i);
  const poM = text.match(/(?:Buyer[’']?s\s*Order\s*No\.?|Purchase\s*Order\s*No\.?|P\.?O\.?\s*No\.?|Order\s*No\.?|Reference\s*No\.?\s*&\s*Date\.?)\s*[:#\-]?\s*[\r\n]*\s*([A-Z0-9][A-Z0-9\/\-_]{1,35})/i);
  const cleanPoNo = poM ? poM[1].replace(/(?:Dispatch|Delivery|Dated|dt\.?).*$/i, '').trim() : '';
  const cleanInvNo = (invCodeFallback ? invCodeFallback[1] : (invTallyM ? invTallyM[1] : '')).trim();
  const docNo = docType === 'PO'
    ? (cleanPoNo || fileName.replace(/\.[^.]+$/, '').slice(0, 35))
    : (cleanInvNo || fileName.replace(/\.[^.]+$/, '').slice(0, 35));
  const poRef = cleanPoNo;
  const quoteMatch = text.match(/\b(?:quotation|quote|offer)\s*(?:number|no\.?|ref(?:erence)?\.?)?\s*[:#]?\s*([A-Z0-9][A-Z0-9./_&() -]{2,90}?)(?=\s+(?:DT\.?|DATED|DATE)\b|\r?\n|$)/i);
  const candidateQuote = quoteMatch?.[1].trim() || '';
  const quoteRef = /\d/.test(candidateQuote) ? candidateQuote : '';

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
  else if (/goliath/i.test(text)) product = 'Goliath';
  else if (/gantry/i.test(text)) product = 'Portable Gantry Crane';
  else if (/jib\s*crane/i.test(text)) product = 'Jib Crane';
  else if (/kbk|\blcs\b|light\s*crane/i.test(text)) product = 'KBK / LCS';
  else if (/monorail/i.test(text)) product = 'Monorail System';
  else if (/hoist/i.test(text)) product = 'Electric Hoist';

  const grabMoney = (re) => {
    const m = text.match(re);
    if (!m) return 0;
    const n = Number(String(m[1]).replace(/,/g, ''));
    return Number.isFinite(n) && n > 0 ? (currency === 'USD' ? n : Math.round(n)) : 0;
  };

  let basicVal = grabMoney(/(?:Tot\.?\s*Taxable\s*Amt|Total\s*P\.?\s*O\.?\s*Value\s*without\s*Tax(?:\s*in\s*INR)?|Taxable\s*Value|Taxable\s*Amount(?:\s*\(Rs\.?\))?|Sub\s*Total|Basic\s*Value|Total\s*Before\s*Tax)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (!basicVal) basicVal = grabMoney(/\bTotal\s+([\d,]+\.\d{2})\s+[\d,]+\.\d{2}\s+[\d,]+\.\d{2}\s+[\d,]+\.\d{2}/i);
  if (!basicVal) basicVal = grabMoney(/\bAMOUNT\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+\.\d{2})/i);

  let grossVal = grabMoney(/(?:Total\s*Inv\s*Amt|Total\s*P\.?\s*O\.?\s*Value\s*with\s*Tax(?:\s*in\s*INR)?|Grand\s*Total|Total\s*Order\s*Value|Invoice\s*Total|Total\s*Amount|Net\s*Payable|Total\s*Value)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (!grossVal) grossVal = grabMoney(/Total\s+\d+(?:\.\d+)?\s+[A-Z'’]+\s+[₹\u012b]?\s*([\d,]+\.\d{2})/i);

  if (currency === 'USD') {
    const usdTotal = grabMoney(/\b(?:Grand\s+Total|Total\s+Amount|Total\s+Order\s+Value|Net\s+Payable|Total)\s*[:=\-]?\s*(?:USD\b|US\$|\$)\s*(?:\([^\r\n)]*\)\s*)?([\d,]+(?:\.\d{1,3})?)/i);
    const usdBasic = grabMoney(/\b(?:Sub\s*Total|Basic\s+Value|Total\s+Before\s+Tax)\s*[:=\-]?\s*(?:USD\b|US\$|\$)?\s*([\d,]+(?:\.\d{1,3})?)/i);
    grossVal = usdTotal || grossVal;
    basicVal = usdBasic || basicVal;
  }

  let gstVal = grabMoney(/(?:Total\s*GST|Total\s*Tax\s*Amount|IGST(?:\s*Amount)?|GST\s*Amount|Tax\s*Amount)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d{1,2})?)(?![\d,.]|\s*%)/i);
  if (!gstVal) {
    const cgst = grabMoney(/CGST(?:\s*Amt)?\s*[:\-]?\s*([\d,]+\.\d{2})/i);
    const sgst = grabMoney(/SGST(?:\s*Amt)?\s*[:\-]?\s*([\d,]+\.\d{2})/i);
    if (cgst || sgst) gstVal = cgst + sgst;
  }
  const gstDetected = /\b(?:Total\s*GST|Total\s*Tax\s*Amount|GST\s*Amount|(?:[CIS]GST)\s*(?:Amt|Amount)?)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*\d[\d,]*(?:\.\d+)?(?![\d,.]|\s*%)/i.test(text);
  if (currency === 'INR' && !gstVal && basicVal && grossVal &&
      Math.abs(grossVal - basicVal - basicVal * 0.18) <= 1) gstVal = roundMoney(grossVal - basicVal);

  if (gstMode === 'NO_GST') {
    basicVal = basicVal || grossVal;
    gstVal = 0;
    grossVal = basicVal;
  } else if (currency === 'USD' || docType === 'PO') {
    if (!basicVal) basicVal = grossVal > gstVal ? grossVal - gstVal : 0;
    if (!grossVal) grossVal = basicVal + gstVal;
  } else {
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
  }

  return {
    docType,
    entity,
    docNo,
    poRef,
    quoteRef,
    date,
    dateDetected,
    uploadDate: new Date().toISOString().slice(0, 10),
    customer: customer.toUpperCase(),
    product,
    qty: 1,
    currency,
    gstMode,
    gstDetected,
    textDetected: Boolean(text.trim()),
    basicValue: basicVal,
    gstValue: gstVal,
    grossValue: grossVal,
    fileName
  };
}

function roundMoney(value) {
  return Number((value + Number.EPSILON).toFixed(2));
}

function normalizeSalesPricing(payload) {
  const currency = payload.currency === 'USD' ? 'USD' : 'INR';
  const gstMode = payload.gstMode === 'NO_GST' ? 'NO_GST' : 'APPLICABLE';
  const isUsd = currency === 'USD';
  const exchangeRate = isUsd ? Number(payload.exchangeRate) : 1;
  if (isUsd && (!Number.isFinite(exchangeRate) || exchangeRate <= 0)) {
    const error = new Error('Enter a positive INR exchange rate for 1 USD.');
    error.statusCode = 400;
    throw error;
  }
  const basic = Number(isUsd ? payload.sourceBasicValue : payload.basicValue) || 0;
  const gst = gstMode === 'NO_GST' ? 0 : Number(isUsd ? payload.sourceGstValue : payload.gstValue) || 0;
  const gross = gstMode === 'NO_GST' ? basic : Number(isUsd ? payload.sourceGrossValue : payload.grossValue) || (basic + gst);
  if (![basic, gst, gross].every(value => Number.isFinite(value * exchangeRate))) {
    const error = new Error('Enter valid prices and exchange rate.');
    error.statusCode = 400;
    throw error;
  }
  return {
    currency,
    gstMode,
    exchangeRate: isUsd ? exchangeRate : null,
    sourceBasicValue: isUsd ? basic : null,
    sourceGstValue: isUsd ? gst : null,
    sourceGrossValue: isUsd ? gross : null,
    basicValue: isUsd ? roundMoney(basic * exchangeRate) : basic,
    gstValue: isUsd ? roundMoney(gst * exchangeRate) : gst,
    grossValue: isUsd ? roundMoney(gross * exchangeRate) : gross
  };
}

function billedInPoRupees(po, invoices, field) {
  return roundMoney(invoices.reduce((total, invoice) => {
    if (po.currency === 'USD' && invoice.currency === 'USD' && Number(po.exchangeRate) > 0) {
      const sourceField = field === 'basicValue' ? 'sourceBasicValue' : 'sourceGrossValue';
      if (invoice[sourceField] != null) return total + Number(invoice[sourceField]) * po.exchangeRate;
    }
    return total + (Number(invoice[field]) || 0);
  }, 0));
}

function linkLeadByQuotationNo(quoteRef, salesItem) {
  const q = String(quoteRef || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!q || !salesItem) return null;
  const dbPath = path.join(__dirname, 'data', 'lead_tracker_db.json');
  if (!fs.existsSync(dbPath)) return null;
  try {
    const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
    const leads = Array.isArray(db.leads) ? db.leads : [];
    const reference = lead => String(lead['Quotation No'] || '').trim().toUpperCase().replace(/\s+/g, '');
    const exact = leads.filter(lead => reference(lead) === q);
    const matches = exact.length ? exact : leads.filter(lead => {
      const lq = reference(lead);
      return lq && ((q.length >= 5 && lq.includes(q)) || (lq.length >= 5 && q.includes(lq)));
    });
    const lead = matches.length === 1 ? matches[0] : null;
    if (!lead) return null;
    salesItem.linkedLeadId = lead.id || `${lead.FY}_${lead.Sr}`;
    salesItem.linkedLeadSr = lead.Sr;
    salesItem.linkedLeadFY = lead.FY;
    if (salesItem.docType === 'PO') {
      lead['PO Number'] = salesItem.docNo || lead['PO Number'];
      lead['PO Date'] = salesItem.date || lead['PO Date'];
      if (salesItem.basicValue) lead['Order Value'] = salesItem.basicValue;
      lead['Inquiry Status'] = 'WIN';
      lead.linkedSalesPoId = salesItem.id;
      if (salesItem.file) {
        lead['Supply PO File'] = salesItem.file;
        lead['Supply PO File Name'] = salesItem.fileName || salesItem.file;
      }
      lead.updatedAt = new Date().toISOString();
      db.lastUpdatedAt = new Date().toISOString();
      fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf8');
    }
    return salesItem.linkedLeadId;
  } catch {
    return null;
  }
}

function addSalesDoc(payload = {}) {
  const pricing = normalizeSalesPricing(payload);
  const docType = String(payload.docType || 'INVOICE').toUpperCase() === 'PO' ? 'PO' : 'INVOICE';
  const list = loadSalesDocs();
  let savedFileName = '';
  if (payload.dataUrl && typeof payload.dataUrl === 'string') {
    const m = payload.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!m) throw new Error('Invalid base64 file payload');
    const buf = Buffer.from(m[2], 'base64');
    const safeOrig = String(payload.fileName || 'document.pdf').replace(/[^a-zA-Z0-9._\-\s]/g, '_').trim();
    savedFileName = `${docType}_${Date.now()}_${safeOrig}`;
    fs.writeFileSync(path.join(SALES_DOCS_DIR, savedFileName), buf);
  }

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
    quoteRef: String(payload.quoteRef || '').trim(),
    customer: String(payload.customer || '').trim().toUpperCase(),
    product: String(payload.product || 'Crane / Equipment').trim(),
    productCategory: productCategories.normalize(payload.productCategory || payload.product),
    qty: Number(payload.qty) || 1,
    ...pricing,
    poStatus,
    invoiceStatus,
    remarks: String(payload.remarks || '').trim(),
    ...(docType === 'INVOICE' && payload.invoiceDetails && typeof payload.invoiceDetails === 'object' && !Array.isArray(payload.invoiceDetails)
      ? { invoiceDetails: payload.invoiceDetails }
      : {}),
    file: savedFileName,
    fileName: payload.fileName || savedFileName,
    createdAt: new Date().toISOString()
  };

  if (item.quoteRef) linkLeadByQuotationNo(item.quoteRef, item);

  // If an INVOICE is uploaded with a PO Ref matching an existing OPEN PO, reconcile full vs partial billing
  if (docType === 'INVOICE' && item.poRef) {
    const refNorm = item.poRef.trim().toLowerCase();
    const allInvs = [...list.filter(x => x.docType === 'INVOICE'), item];
    list.forEach(existing => {
      if (existing.docType === 'PO' && String(existing.docNo || '').trim().toLowerCase() === refNorm) {
        const matched = allInvs.filter(i => String(i.poRef || '').trim().toLowerCase() === refNorm);
        const billedB = billedInPoRupees(existing, matched, 'basicValue');
        const billedG = billedInPoRupees(existing, matched, 'grossValue');
        const poB = Number(existing.basicValue) || 0;
        const poG = Number(existing.grossValue) || 0;
        const ratio = poB > 0 ? billedB / poB : (poG > 0 ? billedG / poG : 1);
        existing.billedBasic = billedB;
        existing.billedGross = billedG;
        existing.matchedInvCount = matched.length;
        existing.hasLinkedInvoice = true;
        if (ratio >= 0.98) {
          existing.invoiceStatus = 'DONE';
          existing.poStatus = 'CLOSED';
          existing.pendingBasic = 0;
          existing.pendingGross = 0;
        } else {
          existing.invoiceStatus = 'PENDING';
          existing.poStatus = 'PARTIALLY CLOSED';
          existing.pendingBasic = Math.max(0, Math.round((poB - billedB) * 100) / 100);
          existing.pendingGross = Math.max(0, Math.round((poG - billedG) * 100) / 100);
        }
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
  if (Object.hasOwn(clean, 'productCategory')) clean.productCategory = productCategories.normalize(clean.productCategory);
  if (['currency', 'exchangeRate', 'gstMode', 'sourceBasicValue', 'sourceGstValue', 'sourceGrossValue'].some(key => Object.hasOwn(clean, key)) ||
      (list[idx].gstMode === 'NO_GST' && ['basicValue', 'gstValue', 'grossValue'].some(key => Object.hasOwn(clean, key)))) {
    Object.assign(clean, normalizeSalesPricing({ ...list[idx], ...clean }));
  }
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
  const updated = { ...list[idx], ...clean, updatedAt: new Date().toISOString() };
  if (Object.hasOwn(clean, 'quoteRef') && clean.quoteRef !== list[idx].quoteRef) {
    delete updated.linkedLeadId;
    delete updated.linkedLeadSr;
    delete updated.linkedLeadFY;
  }
  if (updated.docType === 'PO' && updated.poStatus === 'PARTIALLY CLOSED') {
    const refNorm = String(updated.docNo || '').trim().toUpperCase().replace(/\s+/g, '');
    const matched = list.filter(i => i.docType === 'INVOICE' && String(i.poRef || '').trim().toUpperCase().replace(/\s+/g, '') === refNorm);
    const billedB = billedInPoRupees(updated, matched, 'basicValue');
    const billedG = billedInPoRupees(updated, matched, 'grossValue');
    updated.billedBasic = billedB;
    updated.billedGross = billedG;
    updated.pendingBasic = Math.max(0, Math.round(((Number(updated.basicValue) || 0) - billedB) * 100) / 100);
    updated.pendingGross = Math.max(0, Math.round(((Number(updated.grossValue) || 0) - billedG) * 100) / 100);
    updated.matchedInvCount = matched.length;
    updated.hasLinkedInvoice = matched.length > 0;
  }
  if (updated.quoteRef) linkLeadByQuotationNo(updated.quoteRef, updated);
  list[idx] = updated;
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
  if (excelPOsChecked) return;
  syncMasterPOsToSalesDocs(true);
  excelPOsChecked = true;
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
    const parseMoneyCell = v => Number(String(v || '0').replace(/,/g, '').replace(/\s*(Dr|Cr)$/i, '').trim()) || 0;
    const qty = Number(String(colMap.qty >= 0 ? r[colMap.qty] : '1').replace(/,/g, '')) || 1;
    const basicValue = colMap.basic >= 0 ? parseMoneyCell(r[colMap.basic]) : 0;
    const grossValue = colMap.gross >= 0 ? parseMoneyCell(r[colMap.gross]) : 0;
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

function fmtDateLabelPdf(d) {
  if (!d) return '-';
  const dt = new Date(String(d).trim());
  if (isNaN(dt.getTime())) return String(d);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(dt.getDate()).padStart(2, '0')}-${months[dt.getMonth()]}-${dt.getFullYear()}`;
}

function computeTurnoverBridgeMetrics(items = []) {
  const sumG = arr => arr.reduce((s, x) => s + (Number(x.grossValue) || 0), 0);
  const sumB = arr => arr.reduce((s, x) => s + (Number(x.basicValue) || 0), 0);
  const pos = items.filter(x => x.docType === 'PO');
  const invs = items.filter(x => x.docType === 'INVOICE');
  const billedB = sumB(invs);
  const billedG = sumG(invs);
  const maBilledB = sumB(invs.filter(x => String(x.entity || '').toUpperCase() === 'MA'));
  const mceBilledB = sumB(invs.filter(x => String(x.entity || '').toUpperCase() === 'MCE'));
  const openPartialPOs = pos.filter(x => x.poStatus === 'OPEN' || x.poStatus === 'PARTIALLY CLOSED');
  const statusPOs = pos.filter(x => x.poStatus === 'STATUS UPDATE');
  const openB = openPartialPOs.reduce((s, x) => s + (x.poStatus === 'PARTIALLY CLOSED' && x.pendingBasic !== undefined ? (Number(x.pendingBasic) || 0) : (Number(x.basicValue) || 0)), 0);
  const openG = openPartialPOs.reduce((s, x) => s + (x.poStatus === 'PARTIALLY CLOSED' && x.pendingGross !== undefined ? (Number(x.pendingGross) || 0) : (Number(x.grossValue) || 0)), 0);
  const statusB = sumB(statusPOs);
  const statusG = sumG(statusPOs);
  const securedB = billedB + openB + statusB;
  const securedG = billedG + openG + statusG;
  const targetB = 500000000;
  const targetG = 590000000;
  const sfSecuredB = Math.max(targetB - securedB, 0);
  const sfBilledB = Math.max(targetB - billedB, 0);
  const nowDt = new Date();
  let mosLeft = (2027 - nowDt.getFullYear()) * 12 + (2 - nowDt.getMonth()) + 1;
  mosLeft = Math.max(1, Math.min(12, mosLeft));
  return {
    targetB, targetG, billedB, billedG, maBilledB, mceBilledB,
    openCount: openPartialPOs.length, openB, openG,
    statusCount: statusPOs.length, statusB, statusG,
    securedB, securedG, sfSecuredB, sfBilledB,
    mosLeft, reqRunRateB: sfBilledB / mosLeft
  };
}

function generateSalesDocsReportPdf(opts = {}) {
  const items = filterSalesDocsForReport(opts);
  const includeSheet = opts.includeSheet === true || opts.includeSheet === '1' || opts.includeSheet === 'true';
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

  // Entity, Month & Top Customer insights
  const byEntity = {};
  const byCust = {};
  const byMonth = {};
  items.forEach(x => {
    const ent = String(x.entity || 'MCE').toUpperCase();
    if (!byEntity[ent]) byEntity[ent] = { count: 0, basic: 0, gross: 0, poCount: 0, poGross: 0, invCount: 0, invBasic: 0, invGross: 0 };
    byEntity[ent].count++;
    byEntity[ent].basic += Number(x.basicValue) || 0;
    byEntity[ent].gross += Number(x.grossValue) || 0;
    if (x.docType === 'PO') { byEntity[ent].poCount++; byEntity[ent].poGross += Number(x.grossValue) || 0; }
    else { byEntity[ent].invCount++; byEntity[ent].invBasic += Number(x.basicValue) || 0; byEntity[ent].invGross += Number(x.grossValue) || 0; }

    const c = String(x.customer || 'Unknown').trim();
    if (!byCust[c]) byCust[c] = { count: 0, poCount: 0, poGross: 0, invCount: 0, invGross: 0 };
    byCust[c].count++;
    if (x.docType === 'PO') { byCust[c].poCount++; byCust[c].poGross += Number(x.grossValue) || 0; }
    else { byCust[c].invCount++; byCust[c].invGross += Number(x.grossValue) || 0; }

    const ym = String(x.date || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) {
      if (!byMonth[ym]) byMonth[ym] = { count: 0, basic: 0, gross: 0, poCount: 0, poGross: 0, invCount: 0, invBasic: 0, invGross: 0 };
      byMonth[ym].count++;
      byMonth[ym].basic += Number(x.basicValue) || 0;
      byMonth[ym].gross += Number(x.grossValue) || 0;
      if (x.docType === 'PO') { byMonth[ym].poCount++; byMonth[ym].poGross += Number(x.grossValue) || 0; }
      else { byMonth[ym].invCount++; byMonth[ym].invBasic += Number(x.basicValue) || 0; byMonth[ym].invGross += Number(x.grossValue) || 0; }
    }
  });
  const byProduct = {};
  (invs.length ? invs : items).forEach(x => {
    const p = String(x.product || 'General / Spares').trim().slice(0, 38) || 'General / Spares';
    if (!byProduct[p]) byProduct[p] = { count: 0, basic: 0, gross: 0 };
    byProduct[p].count++;
    byProduct[p].basic += Number(x.basicValue) || 0;
    byProduct[p].gross += Number(x.grossValue) || 0;
  });
  const topProducts = Object.entries(byProduct).sort((a, b) => b[1].gross - a[1].gross).slice(0, 8);
  const topCusts = Object.entries(byCust)
    .sort((a, b) => (dt === 'PO' ? (b[1].poGross - a[1].poGross) : (b[1].invGross - a[1].invGross)))
    .slice(0, 10);
  const monthRows = Object.entries(byMonth).sort((a, b) => a[0].localeCompare(b[0])).slice(-12);
  const topOpenPos = pos.filter(x => x.poStatus === 'OPEN' || x.poStatus === 'PARTIALLY CLOSED').sort((a, b) => (Number(b.grossValue) || 0) - (Number(a.grossValue) || 0)).slice(0, 8);
  const poPartial = pos.filter(x => x.poStatus === 'PARTIALLY CLOSED');
  const poStatusUpd = pos.filter(x => x.poStatus === 'STATUS UPDATE');
  const invPendPos = pos.filter(x => x.invoiceStatus === 'PENDING');
  const invDoneAll = invs;
  const partialBilledG = poPartial.reduce((s, x) => s + (Number(x.billedGross) || 0), 0);
  const partialPendG = poPartial.reduce((s, x) => s + (x.pendingGross !== undefined ? Number(x.pendingGross) : Number(x.grossValue) || 0), 0);
  const peakPoMo = monthRows.slice().sort((a, b) => b[1].poGross - a[1].poGross)[0];
  const peakInvMo = monthRows.slice().sort((a, b) => b[1].invGross - a[1].invGross)[0];
  const closureRate = pos.length ? ((poClosed.length / pos.length) * 100).toFixed(1) : '0.0';
  const avgPoVal = pos.length ? sumG(pos) / pos.length : 0;
  const avgInvVal = invs.length ? sumB(invs) / invs.length : 0;
  const fmtMoShort = ym => {
    const [yr, m] = ym.split('-');
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${names[Number(m) - 1] || m} ${yr.slice(2)}`;
  };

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
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(9).text(`${title} (${includeSheet ? 'Insights + Full Sheet' : 'Insights Summary'})  •  ${new Date().toISOString().slice(0, 10)}`, left + 14, y + 30, { lineBreak: false });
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

    const br = computeTurnoverBridgeMetrics(items);
    const fmtCr = n => 'Rs. ' + (n / 1e7).toFixed(2) + ' Cr';
    doc.roundedRect(left, y, contentW, 56, 5).fillAndStroke('#f1f5f9', '#cbd5e1');
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5)
      .text(`FY 26-27 TARGET TURNOVER BRIDGE (Target: ${fmtCr(br.targetB)} Excl. GST / ${fmtCr(br.targetG)} Incl. GST)`, left + 10, y + 7, { lineBreak: false });
    doc.fillColor('#10b981').font('Helvetica-Bold').fontSize(7.5)
      .text(`Realized Billed: ${fmtCr(br.billedB)} (${((br.billedB/br.targetB)*100).toFixed(1)}%)  |  MA: ${fmtCr(br.maBilledB)}  |  MCE: ${fmtCr(br.mceBilledB)}`, left + 10, y + 21, { lineBreak: false });
    doc.fillColor('#1d4ed8').font('Helvetica').fontSize(7.5)
      .text(`Open+Partial Backlog (${br.openCount}): ${fmtCr(br.openB)}  |  Status Update (${br.statusCount}): ${fmtCr(br.statusB)}  |  Total Secured: ${fmtCr(br.securedB)} (${((br.securedB/br.targetB)*100).toFixed(1)}%)`, left + 10, y + 33, { lineBreak: false });
    doc.fillColor('#dc2626').font('Helvetica-Bold').fontSize(7.5)
      .text(`Billed Shortfall: ${fmtCr(br.sfBilledB)}  |  Secured Shortfall: ${fmtCr(br.sfSecuredB)}  |  Req. Run-Rate (${br.mosLeft} mos left): ${fmtCr(br.reqRunRateB)}/mo`, left + 10, y + 44, { lineBreak: false });
    y += 66;

    // Smart PO & Invoice Insights Box
    doc.roundedRect(left, y, contentW, 40, 5).fillAndStroke('#eff6ff', '#bfdbfe');
    doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(8)
      .text(`SMART SALES OVERVIEW INSIGHTS:   PO Closure Rate: ${closureRate}% (${poClosed.length}/${pos.length})   |   Partially Closed POs: ${poPartial.length}`, left + 10, y + 7, { lineBreak: false });
    doc.fillColor('#334155').font('Helvetica').fontSize(7.4)
      .text(`Avg PO (Gross): ${fmtInrPdf(avgPoVal)}   |   Avg Invoice (Basic): ${fmtInrPdf(avgInvVal)}   |   Peak PO: ${peakPoMo ? fmtMoShort(peakPoMo[0]) : '-'}   |   Peak Invoice: ${peakInvMo ? fmtMoShort(peakInvMo[0]) : '-'}`, left + 10, y + 22, { lineBreak: false });
    y += 50;

    const drawSimpleTable = (heading, hdrs, widths, rows) => {
      if (y + 50 > doc.page.height - 40) { doc.addPage(); y = 36; }
      doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(9.5).text(heading, left, y, { lineBreak: false });
      y += 14;
      doc.rect(left, y, contentW, 18).fill('#1e293b');
      let cx = left + 6;
      hdrs.forEach((h, i) => {
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.5).text(h, cx, y + 5, { width: widths[i] - 6, lineBreak: false });
        cx += widths[i];
      });
      y += 18;
      rows.forEach((r, idx) => {
        if (y + 18 > doc.page.height - 36) { doc.addPage(); y = 36; }
        if (idx % 2 === 1) doc.rect(left, y, contentW, 16).fill('#f8fafc');
        let rx = left + 6;
        r.forEach((v, i) => {
          doc.fillColor('#0f172a').font('Helvetica').fontSize(7.5).text(String(v), rx, y + 4, { width: widths[i] - 6, lineBreak: false });
          rx += widths[i];
        });
        y += 16;
      });
      y += 12;
    };

    drawSimpleTable(
      '1. ENTITY BREAKDOWN — MCE vs MA (POs & INVOICES)',
      ['Entity', 'POs', 'PO Gross (INR)', 'Invoices', 'Inv Basic (INR)', 'Inv Gross (INR)'],
      [65, 45, 105, 55, 125, 128],
      Object.entries(byEntity).map(([ent, s]) => [ent, s.poCount, fmtInrPdf(s.poGross), s.invCount, fmtInrPdf(s.invBasic), fmtInrPdf(s.invGross)])
    );

    if (dt !== 'INVOICE') {
      drawSimpleTable(
        '2. PO EXECUTION & INVOICE STATUS INSIGHTS',
        ['Status Category', 'Count', 'Basic Value (INR)', 'Gross / Pending (INR)', 'Remarks'],
        [115, 45, 115, 125, 123],
        [
          ['PO Open', poOpen.length, fmtInrPdf(sumB(poOpen)), fmtInrPdf(sumG(poOpen)), 'Awaiting dispatch / billing'],
          ['PO Partially Closed', poPartial.length, fmtInrPdf(sumB(poPartial)), fmtInrPdf(partialPendG) + ' Pend', `Billed: ${fmtInrPdf(partialBilledG)}`],
          ['PO Closed', poClosed.length, fmtInrPdf(sumB(poClosed)), fmtInrPdf(sumG(poClosed)), `${closureRate}% closure rate`],
          ['PO Status Update', poStatusUpd.length, fmtInrPdf(sumB(poStatusUpd)), fmtInrPdf(sumG(poStatusUpd)), 'In-process / review'],
          ['Invoice Pending (POs)', invPendPos.length, fmtInrPdf(sumB(invPendPos)), fmtInrPdf(sumG(invPendPos)), 'Open + Partial + Status'],
          ['Invoice Done (Billed)', invDoneAll.length, fmtInrPdf(sumB(invDoneAll)), fmtInrPdf(sumG(invDoneAll)), 'Realized FY billing']
        ]
      );
    }

    // Separate Month-Wise Bar Charts for PO Received vs Invoices Billed (never combined!)
    const drawMonthChart = (chartTitle, valFn, barColor) => {
      if (!monthRows.length) return;
      if (y + 130 > doc.page.height - 40) { doc.addPage(); y = 36; }
      doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(9.5).text(chartTitle, left, y, { lineBreak: false });
      y += 14;
      const boxH = 104;
      doc.roundedRect(left, y, contentW, boxH, 5).fillAndStroke('#ffffff', '#cbd5e1');
      const maxG = Math.max(1, ...monthRows.map(([, m]) => valFn(m)));
      const chartLeft = left + 12;
      const baseY = y + boxH - 22;
      const maxBarH = 58;
      const slotW = (contentW - 24) / monthRows.length;
      monthRows.forEach(([ym, m], i) => {
        const val = valFn(m);
        const bw = Math.max(12, Math.min(28, slotW * 0.55));
        const bx = chartLeft + i * slotW + (slotW - bw) / 2;
        const bh = val > 0 ? Math.max(3, (val / maxG) * maxBarH) : 0;
        if (bh > 0) doc.rect(bx, baseY - bh, bw, bh).fill(barColor);
        const lbl = val <= 0 ? '0' : (val >= 1e7 ? `${(val / 1e7).toFixed(1)}Cr` : `${Math.round(val / 1e5)}L`);
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(6.5).text(lbl, chartLeft + i * slotW, baseY - bh - 10, { width: slotW, align: 'center', lineBreak: false });
        doc.fillColor('#475569').font('Helvetica').fontSize(6.5).text(fmtMoShort(ym), chartLeft + i * slotW, baseY + 4, { width: slotW, align: 'center', lineBreak: false });
      });
      y += boxH + 12;
    };

    if (monthRows.length) {
      if (dt !== 'INVOICE') drawMonthChart('3A. MONTH-WISE POs RECEIVED (PO GROSS INR — SEPARATE)', m => m.poGross, '#f59e0b');
      if (dt !== 'PO') drawMonthChart('3B. MONTH-WISE INVOICES BILLED (INVOICE GROSS INR — SEPARATE)', m => m.invGross, '#10b981');

      drawSimpleTable(
        '4. MONTH-WISE PO vs INVOICE BREAKDOWN',
        ['Month', 'POs', 'PO Gross (INR)', 'Invoices', 'Inv Basic (INR)', 'Inv Gross (INR)'],
        [65, 45, 105, 55, 125, 128],
        monthRows.map(([ym, s]) => [fmtMoShort(ym), s.poCount, fmtInrPdf(s.poGross), s.invCount, fmtInrPdf(s.invBasic), fmtInrPdf(s.invGross)])
      );
    }

    if (topProducts.length) {
      drawSimpleTable(
        '5. PRODUCT CATEGORY MIX (TOP 8 BY VALUE)',
        ['Product / Category', 'Orders', 'Basic Value (INR)', 'Gross Value (INR)'],
        [213, 55, 125, 130],
        topProducts.map(([p, s]) => [p, s.count, fmtInrPdf(s.basic), fmtInrPdf(s.gross)])
      );
    }

    drawSimpleTable(
      '6. TOP 10 CUSTOMERS (PO vs INVOICE — NOT COMBINED)',
      ['Customer Name', 'POs', 'PO Gross (INR)', 'Invs', 'Invoice Gross (INR)'],
      [213, 35, 115, 35, 125],
      topCusts.map(([name, s]) => [name.slice(0, 38), s.poCount, fmtInrPdf(s.poGross), s.invCount, fmtInrPdf(s.invGross)])
    );

    if (topOpenPos.length && dt !== 'INVOICE') {
      drawSimpleTable(
        '7. TOP OPEN / PARTIALLY CLOSED POs (PENDING EXECUTION)',
        ['PO No', 'Status', 'Customer', 'Pending / Gross (INR)'],
        [105, 85, 213, 120],
        topOpenPos.map(x => [String(x.docNo || '').slice(0, 20), x.poStatus || 'OPEN', String(x.customer || '').slice(0, 38), fmtInrPdf(x.poStatus === 'PARTIALLY CLOSED' && x.pendingGross !== undefined ? x.pendingGross : x.grossValue)])
      );
    }

    if (includeSheet) {
      if (y + 60 > doc.page.height - 40) { doc.addPage(); y = 36; }
      doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(9.5).text('3. DETAILED REGISTER SHEET', left, y, { lineBreak: false });
      y += 14;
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
          fmtDateLabelPdf(x.date),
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
    }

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
  const includeSheet = opts.includeSheet === true || opts.includeSheet === '1' || opts.includeSheet === 'true';
  const dt = String(opts.docType || 'ALL').toUpperCase();
  const title = dt === 'PO'
    ? 'Purchase Orders (PO) Executive Report'
    : (dt === 'INVOICE' ? 'Tax Invoices Executive Report' : 'PO & Invoice Executive Report');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const sumG = arr => arr.reduce((s, x) => s + (Number(x.grossValue) || 0), 0);
  const sumB = arr => arr.reduce((s, x) => s + (Number(x.basicValue) || 0), 0);
  const pos = items.filter(x => x.docType === 'PO');
  const invs = items.filter(x => x.docType === 'INVOICE');

  const byEntity = {};
  const byCust = {};
  const byMonth = {};
  items.forEach(x => {
    const ent = String(x.entity || 'MCE').toUpperCase();
    if (!byEntity[ent]) byEntity[ent] = { count: 0, basic: 0, gross: 0 };
    byEntity[ent].count++;
    byEntity[ent].basic += Number(x.basicValue) || 0;
    byEntity[ent].gross += Number(x.grossValue) || 0;
    const c = String(x.customer || 'Unknown').trim();
    if (!byCust[c]) byCust[c] = { count: 0, poCount: 0, poGross: 0, invCount: 0, invGross: 0 };
    byCust[c].count++;
    if (x.docType === 'PO') { byCust[c].poCount++; byCust[c].poGross += Number(x.grossValue) || 0; }
    else { byCust[c].invCount++; byCust[c].invGross += Number(x.grossValue) || 0; }
    const ym = String(x.date || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) {
      if (!byMonth[ym]) byMonth[ym] = { count: 0, basic: 0, gross: 0 };
      byMonth[ym].count++;
      byMonth[ym].basic += Number(x.basicValue) || 0;
      byMonth[ym].gross += Number(x.grossValue) || 0;
    }
  });
  const topCusts = Object.entries(byCust).sort((a, b) => b[1].gross - a[1].gross).slice(0, 10);
  const monthRows = Object.entries(byMonth).sort((a, b) => a[0].localeCompare(b[0])).slice(-10);
  const maxMoGross = Math.max(1, ...monthRows.map(([, s]) => s.gross));
  const topOpenPos = pos.filter(x => x.poStatus === 'OPEN').sort((a, b) => (Number(b.grossValue) || 0) - (Number(a.grossValue) || 0)).slice(0, 8);
  const fmtMoShort = ym => {
    const [yr, m] = ym.split('-');
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${names[Number(m) - 1] || m} ${yr.slice(2)}`;
  };

  const sheetHtml = includeSheet ? `
    <h3 style="color:#1e3a8a;margin-top:18px;">3. Detailed Register Sheet</h3>
    <table border="1" cellspacing="0" cellpadding="4" style="width:100%;border-collapse:collapse;border-color:#cbd5e1;font-size:8.5pt;">
      <tr style="background:#1e293b;color:#ffffff;">
        <th>Type</th><th>Entity</th><th>Date</th><th>Doc No</th><th>Customer</th><th>Product</th><th align="right">Basic</th><th align="right">Gross</th><th>PO Status</th><th>Invoice Status</th>
      </tr>
      ${items.map(x => `
        <tr>
          <td>${esc(x.docType)}</td><td>${esc(x.entity)}</td><td>${esc(fmtDateLabelPdf(x.date))}</td><td>${esc(x.docNo)}</td>
          <td>${esc(x.customer)}</td><td>${esc(x.product)}</td>
          <td align="right">${Math.round(Number(x.basicValue) || 0).toLocaleString('en-IN')}</td>
          <td align="right">${Math.round(Number(x.grossValue) || 0).toLocaleString('en-IN')}</td>
          <td>${esc(x.poStatus)}</td><td>${esc(x.invoiceStatus)}</td>
        </tr>`).join('')}
    </table>` : '';

  const br = computeTurnoverBridgeMetrics(items);
  const fmtCr = n => 'Rs. ' + (n / 1e7).toFixed(2) + ' Cr';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head>
  <body style="font-family:Calibri,Arial,sans-serif;color:#0f172a;font-size:10pt;">
    <h2 style="color:#1e3a8a;margin-bottom:4px;">MALGUDI CRANES &amp; EQUIPMENTS PVT. LTD. — ${esc(title)}</h2>
    <p style="color:#475569;margin-top:0;">Generated: ${new Date().toISOString().slice(0, 10)} | Mode: ${includeSheet ? 'Insights + Full Sheet' : 'Insights Summary Only'} | Records: ${items.length} | POs: ${pos.length} (${fmtInrPdf(sumG(pos))}) | Invoices: ${invs.length} (${fmtInrPdf(sumG(invs))})</p>
    <h3 style="color:#1e3a8a;">0. FY 26-27 Target Turnover Bridge &amp; Run-Rate (₹50.00 Cr Excl. GST / ₹59.00 Cr Incl. GST)</h3>
    <table border="1" cellspacing="0" cellpadding="6" style="width:100%;border-collapse:collapse;border-color:#cbd5e1;font-size:9pt;margin-bottom:12px;">
      <tr style="background:#0f172a;color:#ffffff;"><th align="left">Metric</th><th align="right">Basic (Excl. GST)</th><th align="right">Gross (Incl. GST)</th><th align="left">Notes</th></tr>
      <tr><td><b>Realized Billed Sales</b></td><td align="right">${fmtCr(br.billedB)}</td><td align="right">${fmtCr(br.billedG)}</td><td>${((br.billedB/br.targetB)*100).toFixed(1)}% of ₹50 Cr • MA: ${fmtCr(br.maBilledB)} | MCE: ${fmtCr(br.mceBilledB)}</td></tr>
      <tr><td><b>Open + Partially Closed PO Backlog</b></td><td align="right">${fmtCr(br.openB)}</td><td align="right">${fmtCr(br.openG)}</td><td>${br.openCount} POs</td></tr>
      <tr><td><b>Status Update POs</b></td><td align="right">${fmtCr(br.statusB)}</td><td align="right">${fmtCr(br.statusG)}</td><td>${br.statusCount} POs</td></tr>
      <tr><td><b>Total Secured Pipeline (Billed + Open + Status)</b></td><td align="right">${fmtCr(br.securedB)}</td><td align="right">${fmtCr(br.securedG)}</td><td>${((br.securedB/br.targetB)*100).toFixed(1)}% visible runway</td></tr>
      <tr><td><b>Shortfall &amp; Required Run-Rate</b></td><td align="right">${fmtCr(br.sfBilledB)} (Billed)</td><td align="right">${fmtCr(br.sfSecuredB)} (Secured)</td><td>${fmtCr(br.reqRunRateB)}/mo across ${br.mosLeft} remaining months</td></tr>
    </table>
    <h3 style="color:#1e3a8a;">1. Entity Breakdown</h3>
    <table border="1" cellspacing="0" cellpadding="5" style="width:100%;border-collapse:collapse;border-color:#cbd5e1;font-size:9pt;">
      <tr style="background:#1e293b;color:#ffffff;"><th align="left">Entity</th><th align="right">Records</th><th align="right">Basic Value</th><th align="right">Gross Value</th></tr>
      ${Object.entries(byEntity).map(([ent, s]) => `<tr><td>${esc(ent)}</td><td align="right">${s.count}</td><td align="right">${fmtInrPdf(s.basic)}</td><td align="right">${fmtInrPdf(s.gross)}</td></tr>`).join('')}
    </table>
    <h3 style="color:#1e3a8a;margin-top:16px;">2. Month-Wise Value Trend</h3>
    <table border="1" cellspacing="0" cellpadding="5" style="width:100%;border-collapse:collapse;border-color:#cbd5e1;font-size:9pt;">
      <tr style="background:#1e293b;color:#ffffff;"><th align="left">Month</th><th align="right">Docs</th><th align="left" width="40%">Visual Trend</th><th align="right">Basic Value</th><th align="right">Gross Value</th></tr>
      ${monthRows.map(([ym, s]) => `<tr><td>${esc(fmtMoShort(ym))}</td><td align="right">${s.count}</td><td><div style="background:#e2e8f0;height:10px;width:100%;"><div style="background:#3b82f6;height:10px;width:${Math.round((s.gross / maxMoGross) * 100)}%;"></div></div></td><td align="right">${fmtInrPdf(s.basic)}</td><td align="right">${fmtInrPdf(s.gross)}</td></tr>`).join('')}
    </table>
    <h3 style="color:#1e3a8a;margin-top:16px;">3. Top 10 Customers by Value</h3>
    <table border="1" cellspacing="0" cellpadding="5" style="width:100%;border-collapse:collapse;border-color:#cbd5e1;font-size:9pt;">
      <tr style="background:#1e293b;color:#ffffff;"><th align="left">Customer</th><th align="right">Docs</th><th align="right">Gross Value</th></tr>
      ${topCusts.map(([name, s]) => `<tr><td>${esc(name)}</td><td align="right">${s.count}</td><td align="right">${fmtInrPdf(s.gross)}</td></tr>`).join('')}
    </table>
    ${topOpenPos.length && dt !== 'INVOICE' ? `
    <h3 style="color:#1e3a8a;margin-top:16px;">4. Top Open POs (Pending Execution)</h3>
    <table border="1" cellspacing="0" cellpadding="5" style="width:100%;border-collapse:collapse;border-color:#cbd5e1;font-size:9pt;">
      <tr style="background:#1e293b;color:#ffffff;"><th align="left">PO No</th><th align="left">Date</th><th align="left">Customer</th><th align="right">Gross Value</th></tr>
      ${topOpenPos.map(x => `<tr><td>${esc(x.docNo)}</td><td>${esc(fmtDateLabelPdf(x.date))}</td><td>${esc(x.customer)}</td><td align="right">${fmtInrPdf(x.grossValue)}</td></tr>`).join('')}
    </table>` : ''}
    ${sheetHtml}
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
