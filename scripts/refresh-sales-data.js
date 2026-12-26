/**
 * One-click refresh of the SALES DATA folder from the hub's lead database.
 * Run it with "Refresh Sales Data.bat". It only READS the hub data and Lead Tracker.xlsx.
 * It rebuilds: main report, FY and monthly reports, Month_Wise_Summary.xlsx and the figures in the mail.
 * The files it replaces are first copied to "Old versions\<date time>". Nothing is mailed.
 * Usage: node refresh-sales-data.js [output folder] [--as-on=YYYY-MM-DD]
 * Without a folder it uses Downloads\SALES DATA, or Downloads\SD if only that one exists.
 */
const fs = require('fs'), path = require('path'), os = require('os');
const HUB = path.join(__dirname, '..', 'backend');
const lib = n => require(path.join(HUB, 'node_modules', n));
const { zipSync, unzipSync, strToU8, strFromU8 } = lib('fflate');
const XLSX = lib('xlsx');
const gen = require(path.join(HUB, 'reportGenerator.js'));

const CUR = '2026-2027', OLD = '2025-2026';          // financial years as named in the hub
const MAX_VALUE = 1e9;                                // one quotation above Rs 100 Cr is a typing error: left out, and reported
const args = process.argv.slice(2), AS_ON = (args.find(a => /^--as-on=\d{4}-\d\d-\d\d$/.test(a)) || '').slice(8);
const DL = path.join(os.homedir(), 'Downloads'), DEFAULT = ['SALES DATA', 'SD'].map(n => path.join(DL, n)).find(p => fs.existsSync(p)) || path.join(DL, 'SALES DATA');
const OUT = path.resolve(args.find(a => !a.startsWith('--')) || DEFAULT);
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const now = new Date(), p2 = n => String(n).padStart(2, '0');
const TODAY = AS_ON || `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`;
const parts = d => d.split('-').map(Number);
const dLong = d => { const [y, m, n] = parts(d); return `${n} ${MON[m - 1]} ${y}`; };
const dShort = d => { const [y, m, n] = parts(d); return `${n} ${MON[m - 1].slice(0, 3)} ${y}`; };
const monthEnd = ym => { const [y, m] = parts(ym); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const min = (a, b) => (a < b ? a : b);
const amt = v => { const n = Number(typeof v === 'string' ? v.replace(/[₹,\s]/g, '') : v); return Number.isFinite(n) ? n : 0; };
const isDate = v => /^\d{4}-\d\d-\d\d/.test(String(v || ''));
const st = l => String(l['Inquiry Status'] || '').trim().toUpperCase();
const inr = n => Math.round(n).toLocaleString('en-IN');
const rs = v => (v >= 1e7 ? `Rs ${(v / 1e7).toFixed(2)} Cr` : v >= 1e5 ? `Rs ${(v / 1e5).toFixed(2)} L` : `Rs ${inr(v)}`);
const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const notes = [];

// ---------- small Excel writer (header style, dates, amounts, totals with saved values) ----------
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\-mmm\\-yyyy"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts><fonts count="3"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7">${[[0, 0, 0], [0, 1, 2], [164, 0, 0], [165, 0, 0], [3, 0, 0], [0, 2, 0], [3, 2, 0]].map(([n, f, b]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${b}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top"/></xf>`).join('')}</cellXfs></styleSheet>`;
const col = i => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));
function cell(c, ref) {
  if (c === null || c === undefined || c === '') return '';
  const o = typeof c === 'object' ? c : { v: c };
  if (o.f) return `<c r="${ref}" s="${o.s || 0}"><f>${o.f}</f><v>${o.v}</v></c>`;
  if (typeof o.v === 'number') return `<c r="${ref}" s="${o.s || 0}"><v>${o.v}</v></c>`;
  const t = String(o.v).replace(/_x000d_/gi, '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\u200b]/g, '').trim();
  return t ? `<c r="${ref}" s="${o.s || 0}" t="inlineStr"><is><t xml:space="preserve">${xml(t)}</t></is></c>` : '';
}
function xlsxBuffer(sheets) {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', N = 'http://schemas.openxmlformats.org', f = {};
  f['[Content_Types].xml'] = `${X}<Types xmlns="${N}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
  f['_rels/.rels'] = `${X}<Relationships xmlns="${N}/package/2006/relationships"><Relationship Id="rId1" Type="${N}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  f['xl/workbook.xml'] = `${X}<workbook xmlns="${N}/spreadsheetml/2006/main" xmlns:r="${N}/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  f['xl/_rels/workbook.xml.rels'] = `${X}<Relationships xmlns="${N}/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${N}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${N}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  f['xl/styles.xml'] = STYLES;
  sheets.forEach((s, i) => {
    f[`xl/worksheets/sheet${i + 1}.xml`] = `${X}<worksheet xmlns="${N}/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.widths.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r, a) => `<row r="${a + 1}">${r.map((c, b) => cell(a ? c : { v: c, s: 1 }, col(b) + (a + 1))).join('')}</row>`).join('')}</sheetData>${s.filter ? `<autoFilter ref="A1:${col(s.widths.length - 1)}${s.rows.length}"/>` : ''}</worksheet>`;
  });
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, strToU8(v)]))));
}

// ---------- data ----------
function readLeads() {
  const file = path.join(HUB, 'data', 'lead_tracker_db.json');
  for (let i = 0; ; i++) {                            // the hub may be saving at this moment: try again
    try { return JSON.parse(fs.readFileSync(file, 'utf8')).leads; } catch (e) { if (i > 4) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500); }
  }
}
const clean = l => {
  const o = { ...l, State: String(l.State || '').replace(/,\s*India$/, '') };
  if (Math.max(amt(o['Expected Order Value']), amt(o['Quotation Shared Value'])) > MAX_VALUE) {
    notes.push(`Value left out, please correct it in the hub: Sr ${o.Sr} ${o['Company Name']}, ${o['Quotation No']}`);
    o['Expected Order Value'] = ''; o['Quotation Shared Value'] = '';
  }
  return o;
};
const HEAD = ['Sr no', 'Date', 'Company Name', 'Location', 'State', 'Product Type', 'Capacity / Specs', 'Phone', 'Email', 'Inquiry Status', 'Contact Person', 'Lead Source', 'Lead Owner', 'Quotation No', 'Quotation Date', 'Order Value', 'Quotation Status', 'PO DATE', 'Order Analysis', 'Remarks'];
const KEYS = ['Sr', 'Date', 'Company Name', 'Location', 'State', 'Product Type', 'Capacity / Specs', 'Phone', 'Email', 'Inquiry Status', 'Contact Person', 'Lead Source', 'Lead Owner', 'Quotation No', 'Quotation Date', 'Expected Order Value', 'Quotation Status', 'PO Date', 'Order Loss Analysis', 'Remarks'];
const WIDTH = [8, 12, 34, 18, 16, 22, 40, 16, 28, 18, 22, 14, 13, 36, 13, 16, 18, 12, 18, 40];
function leadRow(l) {
  return KEYS.map(k => {
    let v = l[k];
    if (k === 'Expected Order Value') { if (st(l) === 'WIN' && l['Order Value'] !== '' && l['Order Value'] != null) v = l['Order Value']; if (v === '' || v == null) return null; const n = Number(String(v).replace(/[₹,\s]/g, '')); return Number.isFinite(n) ? { v: n, s: 3 } : v; }
    if (/Date/.test(k) && isDate(v)) { const [y, m, d] = parts(String(v).slice(0, 10)); return { v: Date.UTC(y, m - 1, d) / 864e5 + 25569, s: 2 }; }
    if (k === 'Sr') return Number(v);
    return v == null ? null : String(v);
  });
}

// ---------- mail ----------
const paras = t => t.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || [];
const text = p => unxml((p.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map(x => x.replace(/<[^>]+>/g, '')).join(''));
const setText = (block, values) => { let i = 0; return block.replace(/<w:t(?: [^>]*)?>[^<]*<\/w:t>/g, () => `<w:t xml:space="preserve">${xml(values[i++] ?? '')}</w:t>`).replace(/ w14:(paraId|textId)="[^"]*"/g, ''); };
function setTable(t, firstHead, rows) {
  const tbl = (t.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || []).find(x => text(paras(x)[0]) === firstHead);
  if (!tbl) throw new Error(`The table "${firstHead}" was not found in the mail`);
  const tr = tbl.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g);
  const body = rows.map(r => setText(tr[1], r)).join('');
  return t.replace(tbl, () => tbl.slice(0, tbl.indexOf(tr[1])) + body + tbl.slice(tbl.lastIndexOf(tr.at(-1)) + tr.at(-1).length));
}
function updateMail(file, cur, a, trackerCount) {
  const z = unzipSync(fs.readFileSync(file)); let t = strFromU8(z['word/document.xml']);
  const L = s => cur.filter(l => s.includes(st(l)));
  const seen = new Set(), sum = {};
  for (const l of cur) { const q = String(l['Quotation No'] || '').trim().toLowerCase(), k = /\d/.test(q) ? q + st(l) : l.id, v = amt(l['Expected Order Value']) || amt(l['Quotation Shared Value']); if (v && !seen.has(k)) { seen.add(k); sum[st(l)] = (sum[st(l)] || 0) + v; } }
  const won = L(['WIN']), po = L(['PO EXPECTED']), qs = L(['QUOTATION SHARED']), rq = L(['QUOTATION REQ.']), fu = L(['NEW', 'CONTACTED', 'WHATSAPP', 'SITE VISIT REQ.']);
  const first = cur.map(l => l.Date).sort()[0], from = first.slice(0, 4) === TODAY.slice(0, 4) ? dShort(first).replace(/ \d{4}$/, '') : dShort(first);
  t = setTable(t, 'Item', [[`Total leads, ${from} to ${dShort(TODAY)}`, inr(cur.length)], ['Orders won', `${won.length} orders, ${rs(a.orderVal)}`], ['PO expected', `${po.length} leads, ${rs(sum['PO EXPECTED'] || 0)} quoted`], ['Quotation shared, awaiting decision', `${qs.length} leads, ${rs(sum['QUOTATION SHARED'] || 0)} quoted`], ['Quotation still to be sent', `${rq.length} leads`], ['New, contacted or site visit required', `${inr(fu.length)} leads`], ['Closed, lost, fake, irrelevant or not interested etc.', `${inr(cur.length - won.length - po.length - qs.length - rq.length - fu.length)} leads`]]);
  const rows = [...new Set(cur.map(l => l.Date.slice(0, 7)))].sort().map(m => { const x = cur.filter(l => l.Date.startsWith(m)), g = gen.computeReportAnalytics(x), [y, n] = parts(m), d = Number(TODAY.slice(8)), th = d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'; return [`${MON[n - 1].slice(0, 3)} ${y}` + (TODAY.startsWith(m) && TODAY < monthEnd(m) ? ` (to ${d}${th})` : ''), inr(x.length), String(g.wonCount), rs(g.orderVal)]; });
  t = setTable(t, 'Lead month', [...rows, ['Total', inr(cur.length), String(a.wonCount), rs(a.orderVal)]]);
  // main POs expected: Rs 1 Cr and above, latest revision of each quotation, keeping company names as already written in the mail
  const nk = s => String(s).replace(/\s/g, '').toLowerCase(), names = {};
  for (const r of t.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g)) { const c = paras(r).map(text); if (c.length === 3) names[nk(c[1])] = c; }
  const best = {};
  for (const l of po) { const q = String(l['Quotation No'] || ''), n = q.match(/^\s*(\d+)/), k = n ? n[1] + nk(l['Company Name']).slice(0, 5) : l.id, o = best[k]; if (!o || String(l['Quotation Date'] || l.Date) > String(o['Quotation Date'] || o.Date)) best[k] = l; }
  const val = l => amt(l['Expected Order Value']) || amt(l['Quotation Shared Value']);
  const main = Object.values(best).filter(l => val(l) >= 1e7).sort((x, y) => val(y) - val(x)).map(l => { const o = names[nk(l['Quotation No'])]; return [o ? o[0] : l['Company Name'], o ? o[1] : String(l['Quotation No'] || '').trim(), rs(val(l))]; });
  if (main.length) t = setTable(t, 'Company', main);
  // quotations still to be sent: keep the wording of leads already listed, drop the finished ones, add the new ones
  const all = paras(t), h = all.findIndex(p => text(p) === 'Quotations still to be sent'), e = all.findIndex((p, i) => i > h && text(p) === 'Points to check');
  if (h < 0 || e <= h + 1) throw new Error('The list "Quotations still to be sent" was not found in the mail');
  const old = all.slice(h + 1, e), word = s => String(s).trim().split(/\s+/)[0].toLowerCase();
  const line = l => { const d = `(${dShort(l.Date)})`, o = old.map(text).find(x => word(x) === word(l['Company Name']) && x.includes(d)); const spec = [l['Company Name'], l.Location].filter(Boolean).join(', ') + (l['Product Type'] ? `: ${String(l['Product Type']).replace(/\s+/g, ' ').trim().slice(0, 80)}` : ''); const base = o ? o.slice(0, o.indexOf(d) + d.length) : `${spec} ${d}`, q = String(l['Quotation No'] || '').match(/\d+/); return base + (q ? `. Quotation ${q[0]}${val(l) ? ` for ${rs(val(l))}` : ''} is entered in the ERP, but not marked as shared` : ''); };
  const s0 = t.indexOf(old[0], t.indexOf(all[h])), s1 = t.indexOf(all[e], s0);
  const order = l => { const i = old.findIndex(p => text(p).includes(`(${dShort(l.Date)})`) && word(text(p)) === word(l['Company Name'])); return i < 0 ? 1e6 : i; };
  const list = [...rq].sort((x, y) => order(x) - order(y) || (x.Date < y.Date ? -1 : 1)).map(line);
  t = t.slice(0, s0) + (list.length ? list : ['None']).map(x => setText(old[0], [x])).join('') + t.slice(s1);
  // sentences that carry dates or counts
  const D = '\\d{1,2} [A-Z][a-z]+ \\d{4}', active = won.length ? po.length + qs.length + rq.length + fu.length : 0;
  const sub = (re, to, what) => { if (!re.test(t)) return notes.push(`Mail: the sentence about ${what} was not found, so please check it yourself`); t = t.replace(re, to); };
  sub(new RegExp(`(final data as on )${D}`), `$1${dLong(TODAY)}`, 'the data date'); sub(new RegExp(`(figures below are as on )${D}`), `$1${dLong(TODAY)}`, 'the data date');
  if (trackerCount) sub(/Lead Tracker has [\d,]+ leads against [\d,]+ in the ERP\. The extra [\d,]+/, `Lead Tracker has ${inr(trackerCount)} leads against ${inr(cur.length)} in the ERP. The extra ${inr(trackerCount - cur.length)}`, 'the Lead Tracker count');
  sub(/\([\d,]+\)( counts every lead)/, `(${inr(a.total - a.wonCount - a.lostCount)})$1`, 'Open Pipeline'); sub(/(Leads still active are )[\d,]+/, `$1${inr(active)}`, 'active leads');
  sub(/Malgudi_Lead_Report_2026-2027_\d{4}-\d\d-\d\d/, `Malgudi_Lead_Report_${CUR}_${TODAY}`, 'the attached report');
  const m = t.match(new RegExp(`Date: (${D})`)); if (m && new Date(m[1] + ' 23:59') < now) t = t.replace(m[0], `Date: ${dLong(TODAY)}`);
  notes.push('Mail: the "Points to check" list is not rewritten, only its counts. Remove any point that is already solved');
  if (t.includes('[Your name]')) notes.push('Mail: replace [Your name] at the end');
  z['word/document.xml'] = strToU8(t); return Buffer.from(zipSync(z));
}

// ---------- run ----------
(async () => {
  console.log('Output folder: ' + OUT + '\n');
  fs.mkdirSync(OUT, { recursive: true });
  const raw = readLeads(), cur = raw.filter(l => l.FY === CUR && isDate(l.Date)).map(clean);
  const old = raw.filter(l => l.FY === OLD && isDate(l.Date)).map(clean).map(l => (st(l) === 'WIN' && !Number(l['Order Value']) ? { ...l, 'Order Value': l['Expected Order Value'] } : l));
  const undated = raw.filter(l => l.FY === CUR && !isDate(l.Date)); if (undated.length) notes.push(`${undated.length} hub leads have no date and are not counted: Sr ${undated.slice(0, 10).map(l => l.Sr).join(', ')}`);
  if (!cur.length) throw new Error(`The hub has no leads for ${CUR}`);
  const files = {}, month = { [OLD]: [], [CUR]: [] };
  const report = async (rel, leads, fy, title, scope, from, to) => {
    const o = { leads, fy, title, filterSummary: scope, dateFrom: from, dateTo: to };
    files[rel + '.pdf'] = await gen.renderLeadReportPdfBuffer(o); files[rel + '.doc'] = Buffer.from('\uFEFF' + gen.renderLeadReportWordHtml(o), 'utf8');
  };
  const [y, m, d] = parts(TODAY), span = L => L.map(l => l.Date).sort();
  await report(`Malgudi_Lead_Report_${CUR}_${TODAY}`, cur, CUR, 'Lead Tracker — Executive BI Report', `All Leads (final data ${p2(d)}-${MON[m - 1].slice(0, 3)}-${y})`, span(cur)[0], TODAY);
  for (const [fy, L] of [[OLD, old], [CUR, cur]]) {
    if (!L.length) continue;
    const extra = fy === OLD ? ' | Order value = expected value' : '';
    const both = async (dir, base, leads, title, scope, from, to) => {
      await report(`${dir}/${base}_Report`, leads, fy, title, scope + extra, from, to);
      files[`${dir}/${base}s.xlsx`] = xlsxBuffer([{ name: 'Leads', widths: WIDTH, filter: true, rows: [HEAD, ...[...leads].sort((a, b) => (a.Date < b.Date ? -1 : a.Date > b.Date ? 1 : a.Sr - b.Sr)).map(leadRow)] }]);
    };
    await both(`FY Reports/FY ${fy}`, `FY_${fy}_Lead`, L, `Lead Report FY ${fy}`, 'Full FY', span(L)[0], fy === CUR ? TODAY : span(L).at(-1));
    for (const ym of [...new Set(L.map(l => l.Date.slice(0, 7)))].sort()) {
      const [yy, n] = parts(ym), X = L.filter(l => l.Date.startsWith(ym)), a = gen.computeReportAnalytics(X), c = s => X.filter(l => st(l) === s).length;
      await both(`Monthly Reports/FY ${fy}/${ym} ${MON[n - 1]}`, `${ym}_${MON[n - 1]}_Lead`, X, `Monthly Lead Report - ${MON[n - 1]} ${yy}`, `${MON[n - 1]} ${yy}`, ym + '-01', min(TODAY, monthEnd(ym)));
      month[fy].push([`${MON[n - 1]} ${yy}`, a.total, c('QUOTATION SHARED'), c('PO EXPECTED'), a.wonCount, a.orderVal, a.lostCount]);
    }
  }
  const prev = path.join(OUT, 'Month_Wise_Summary.xlsx'), kept = {};   // keep the notes written under the tables
  if (fs.existsSync(prev)) { const w = XLSX.readFile(prev); for (const s of w.SheetNames) { const r = XLSX.utils.sheet_to_json(w.Sheets[s], { header: 1 }), i = r.findIndex(x => x[0] === 'Total'); kept[s] = i < 0 ? [] : r.slice(i + 1).map(x => x[0]).filter(x => x && !/^Months are by lead date/.test(x)); } }
  files['Month_Wise_Summary.xlsx'] = xlsxBuffer([OLD, CUR].map(fy => {
    const R = month[fy], n = R.length + 1, name = 'FY ' + fy;
    return { name, widths: [22, 14, 18, 14, 14, 20, 10], rows: [['Month', 'Total leads', 'Quotation shared', 'PO expected', 'Orders won', 'Order value (Rs)', 'Lost'], ...R.map(r => r.map((v, i) => (i === 5 ? { v, s: 4 } : v))), [{ v: 'Total', s: 5 }, ...[1, 2, 3, 4, 5, 6].map(i => ({ f: `SUM(${col(i)}2:${col(i)}${n})`, v: R.reduce((s, r) => s + r[i], 0), s: i === 5 ? 6 : 5 }))], [], [`Months are by lead date. Source: Malgudi Hub (ERP), as on ${dLong(TODAY)}.`], ...(kept[name] || []).map(x => [x])] };
  }));

  // Lead Tracker: read only, to compare with the hub
  let trackerCount = 0; const tf = require(path.join(HUB, 'leadTrackerFile.js')).leadTrackerFile();
  try {
    const s = XLSX.read(fs.readFileSync(tf), { sheets: CUR }).Sheets[CUR], R = XLSX.utils.sheet_to_json(s, { header: 1, raw: true }).slice(1).filter(r => r[1] != null && r[1] !== '');
    trackerCount = R.length;
    const key = c => String(c || '').toLowerCase().replace(/[^a-z0-9]/g, ''), phone = v => { const d = String(v || '').replace(/\D/g, '').slice(-10); return d.length === 10 ? d : ''; };
    const day = v => (typeof v === 'number' ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : '');
    const phones = new Set(R.map(r => phone(r[7]))), quotes = new Set(R.map(r => key(r[13]))), named = new Set(R.map(r => key(r[2]) + '|' + day(r[1])));
    const q = l => key(l['Quotation No']), hasQ = l => /\d/.test(q(l)) && quotes.has(q(l));
    // a lead counts as present when its company and date, or its quotation number, or (for leads without a quotation) its phone is in the tracker
    const miss = cur.filter(l => !named.has(key(l['Company Name']) + '|' + l.Date) && !hasQ(l) && !(phone(l.Phone) && phones.has(phone(l.Phone)) && !/\d/.test(q(l))));
    const newQ = cur.filter(l => /\d/.test(q(l)) && !quotes.has(q(l)) && !miss.includes(l));
    const show = l => `      Sr ${l.Sr}  ${l.Date}  ${l['Company Name']}  ${l['Quotation No'] || ''}  [${l['Inquiry Status']}]`;
    if (miss.length) notes.push(`${miss.length} hub leads are not in Lead Tracker.xlsx yet:\n` + miss.slice(-20).map(show).join('\n'));
    if (newQ.length) notes.push(`${newQ.length} quotation numbers in the hub are not in Lead Tracker.xlsx yet:\n` + newQ.slice(-20).map(show).join('\n'));
  } catch (e) { notes.push('Lead Tracker.xlsx could not be read, so it was not compared: ' + e.message); }

  const a = gen.computeReportAnalytics(cur);
  const mail = fs.readdirSync(OUT).filter(f => /^Sales_Summary_Mail_.*\.docx$/.test(f)).sort((x, z) => fs.statSync(path.join(OUT, z)).mtimeMs - fs.statSync(path.join(OUT, x)).mtimeMs)[0];
  if (mail) files[mail] = updateMail(path.join(OUT, mail), cur, a, trackerCount); else notes.push('No Sales_Summary_Mail_*.docx in the folder, so no mail was updated');

  // nothing has been written so far. Stop if a file is open, then keep a copy of the old files, then write.
  const names = Object.keys(files), full = f => path.join(OUT, f), there = names.filter(f => fs.existsSync(full(f)));
  const open = there.filter(f => { const x = full(f); if (fs.existsSync(path.join(path.dirname(x), '~$' + path.basename(x))) || fs.existsSync(path.join(path.dirname(x), '~$' + path.basename(x).slice(2)))) return true; try { fs.closeSync(fs.openSync(x, 'r+')); return false; } catch { return true; } });
  if (open.length) throw new Error('Please close these files and run again (nothing was changed):\n      ' + open.join('\n      '));
  const stamp = `${TODAY} ${p2(now.getHours())}-${p2(now.getMinutes())}-${p2(now.getSeconds())}`, keep = path.join(OUT, 'Old versions', stamp);
  const past = fs.readdirSync(OUT).filter(f => /^Malgudi_Lead_Report_.*\.(pdf|doc)$/.test(f) && !names.includes(f));
  for (const f of [...there, ...past]) { const x = path.join(keep, f); fs.mkdirSync(path.dirname(x), { recursive: true }); fs.copyFileSync(full(f), x); if (fs.statSync(x).size !== fs.statSync(full(f)).size) throw new Error('Could not keep a copy of ' + f); }
  for (const f of names) { fs.mkdirSync(path.dirname(full(f)), { recursive: true }); fs.writeFileSync(full(f), files[f]); }

  console.log(`Leads: ${inr(cur.length)}   Orders won: ${a.wonCount}, ${rs(a.orderVal)}   Quotations to send: ${cur.filter(l => st(l) === 'QUOTATION REQ.').length}`);
  console.log(`${names.length} files updated. Old files kept in: Old versions\\${stamp}`);
  if (past.length) console.log(`Report with an older date is still in the folder too: ${past.join(', ')}`);
  if (notes.length) console.log('\nPLEASE CHECK:\n' + notes.map(n => '  - ' + n).join('\n'));
  console.log('\nLead Tracker.xlsx was not changed. Nothing was mailed.');
})().catch(e => { console.error('\n[ERROR] ' + e.message); process.exit(1); });
