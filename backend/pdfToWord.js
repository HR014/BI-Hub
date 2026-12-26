/**
 * Turns a quotation PDF into an editable Word file with the Microsoft Word on this PC.
 * Works on a temporary copy, so the original PDF is never opened or changed.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const SCRIPT = path.join(__dirname, 'pdfToWord.ps1');
const LIMIT_MS = 90000;
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
let queue = Promise.resolve();

const fail = (status, message) => Object.assign(new Error(message), { status });
const powershell = (args, timeout) => new Promise(resolve => {
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', ...args],
    { timeout, windowsHide: true }, (error, stdout, stderr) => resolve({ error, stderr: String(stderr) }));
});

/** True when the PDF is made of page pictures (a scan, or a PDF saved directly by the ERP). */
async function isPictureOnly(buffer) {
  const { PDFParse } = require('pdf-parse');
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const { text, total } = await parser.getText();
    return text.replace(/-- \d+ of \d+ --/g, '').replace(/\s/g, '').length < 40 * Math.max(1, total);
  } finally {
    await parser.destroy();
  }
}

async function convert(buffer) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'malgudi-word-'));
  const [pdf, docx, pidFile] = ['in.pdf', 'out.docx', 'word.pid'].map(name => path.join(dir, name));
  try {
    fs.writeFileSync(pdf, buffer);
    const { error, stderr } = await powershell(['-File', SCRIPT, pdf, docx, pidFile], LIMIT_MS);
    if (error?.killed && fs.existsSync(pidFile)) {
      const pid = parseInt(fs.readFileSync(pidFile, 'utf8'), 10);
      // Only our own hidden Word: one with a window is in use by someone.
      if (pid) await powershell(['-Command', `Get-Process -Id ${pid} | Where-Object { $_.Name -eq 'WINWORD' -and -not $_.MainWindowTitle } | Stop-Process -Force`], 10000);
    }
    if (/NO_WORD/.test(stderr)) throw fail(501, 'Microsoft Word is not available on the PC that runs the Hub.');
    if (error?.killed) throw fail(504, 'Word took too long to convert this PDF. Please try again.');
    if (!fs.existsSync(docx)) {
      console.error('[Word] Conversion failed:', stderr);
      throw fail(500, 'Word could not convert this PDF.');
    }
    return fs.readFileSync(docx);
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  }
}

/** Sends a PDF as a Word download. X-Word-Pictures: 1 tells the page that the text cannot be edited. */
async function sendPdfAsWord(res, buffer, fileName) {
  try {
    if (buffer.subarray(0, 1024).indexOf('%PDF-') < 0) throw fail(415, 'Only PDF quotations can be downloaded as Word.');
    const pictures = await isPictureOnly(buffer).catch(() => { throw fail(422, 'This PDF is damaged or has a password, so it cannot be converted.'); });
    const job = queue.then(() => convert(buffer)); // one Word at a time
    queue = job.catch(() => {});
    const docx = await job;
    res.attachment(path.basename(fileName).replace(/\.pdf$/i, '') + '.docx');
    res.set({ 'Content-Type': DOCX, 'Cache-Control': 'no-store', 'X-Word-Pictures': pictures ? '1' : '0' });
    res.send(docx);
  } catch (err) {
    res.status(err.status || 500).json({ success: false, error: err.status ? err.message : 'Could not make the Word file.' });
  }
}

module.exports = { sendPdfAsWord };
