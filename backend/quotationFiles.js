/**
 * Safe writes into the quotation folders (Y: drive and local).
 * An original quotation file is never replaced. The only file that may be updated
 * is one the ERP wrote itself and nobody has changed since (checked by its hash).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const LEDGER_FILE = path.join(__dirname, 'data', 'erp_written_quotations.json');
const hash = buf => crypto.createHash('sha256').update(buf).digest('hex');
const keyOf = file => path.resolve(file).toLowerCase();

function readLedger(ledgerFile) {
  try { return JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) || {}; } catch { return {}; }
}

// Creates the file only if the name is free. Returns false if it already exists.
function createOnly(file, buf) {
  try {
    fs.writeFileSync(file, buf, { flag: 'wx' });
    return true;
  } catch (err) {
    if (err.code === 'EEXIST') return false;
    throw err;
  }
}

function sameContent(file, buf) {
  try { return Buffer.compare(fs.readFileSync(file), buf) === 0; } catch { return false; }
}

/** Save an ERP-generated PDF. Returns 'created', 'updated', 'same' or 'kept-original'. */
function saveGeneratedQuotation(file, buf, ledgerFile = LEDGER_FILE) {
  let result = 'created';
  if (!createOnly(file, buf)) {
    if (sameContent(file, buf)) return 'same';
    const known = readLedger(ledgerFile)[keyOf(file)];
    let current = null;
    try { current = hash(fs.readFileSync(file)); } catch {} // unreadable: treat as an original
    if (!known || known !== current) return 'kept-original';
    fs.writeFileSync(file, buf);
    result = 'updated';
  }
  const ledger = readLedger(ledgerFile);
  ledger[keyOf(file)] = hash(buf);
  fs.mkdirSync(path.dirname(ledgerFile), { recursive: true });
  fs.writeFileSync(ledgerFile, JSON.stringify(ledger, null, 2), 'utf8');
  return result;
}

/**
 * Save a manually uploaded quotation and return the stored file name.
 * If the name is taken by a different file, that file stays as it is and the upload
 * goes to fallbackDir as "name (2).pdf", a name that is free in both folders.
 */
function saveUploadedQuotation(saveDir, fallbackDir, name, buf) {
  const first = path.join(saveDir, name);
  if (createOnly(first, buf) || sameContent(first, buf)) return name;
  fs.mkdirSync(fallbackDir, { recursive: true });
  const ext = path.extname(name);
  const base = name.slice(0, name.length - ext.length);
  for (let n = 2; ; n++) {
    const next = `${base} (${n})${ext}`;
    const inFolder = path.join(saveDir, next);
    if (saveDir !== fallbackDir && fs.existsSync(inFolder)) {
      if (sameContent(inFolder, buf)) return next;
      continue;
    }
    const target = path.join(fallbackDir, next);
    if (createOnly(target, buf) || sameContent(target, buf)) return next;
  }
}

module.exports = { saveGeneratedQuotation, saveUploadedQuotation };
