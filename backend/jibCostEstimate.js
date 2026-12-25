/**
 * Approximate jib crane price from Malgudi's own past quotations.
 * Reads the "Jib Quote Database" sheet of the Jib Crane Cost List workbook (read-only).
 * Prices stay in that workbook: never copy them, or customer names, into this repository.
 *
 * Method: a trend (capacity, span, HOL, drives, hoist, year) is fitted to the usable quotes,
 * so a bigger crane never comes out cheaper. The range shows where most past quotes fell.
 * These are quoted selling prices, so margin is already included.
 */
const fs = require('fs');
const XLSX = require('xlsx');

const JIB_COST_FILE = process.env.JIB_COST_FILE || 'Y:\\PC2\\working sheet & Costing\\JIB CRANE\\Jib Crane Cost List.xlsx';
const DATABASE_SHEET = 'Jib Quote Database';

const num = v => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const drive = v => (/motor|power/i.test(v || '') ? 1 : /manual/i.test(v || '') ? 0 : null);
const hoistOf = v => (/no hoist|customer/i.test(v || '') ? 'none' : /malgudi/i.test(v || '') ? 'malgudi' : 'carlstahl');

function weightedMedian(pairs, at = 0.5) {
  const sorted = pairs.filter(p => p.w > 0).sort((a, b) => a.v - b.v);
  const total = sorted.reduce((s, p) => s + p.w, 0);
  let run = 0;
  for (const p of sorted) { run += p.w; if (run >= total * at) return p.v; }
  return sorted.length ? sorted[sorted.length - 1].v : null;
}
const median = values => weightedMedian(values.map(v => ({ v, w: 1 })));

function readQuotes(rows) {
  const seen = new Set();
  const quotes = [];
  for (const r of rows) {
    const q = {
      kg: num(r['Capacity (kg)']), span: num(r['Span / Arm (m)']), hol: num(r['HOL (m)']),
      price: num(r['Jib Price / unit (Rs)']), date: num(r['Quote Date']) || 0,
      rot: drive(r['Rotation Drive']), ct: drive(r['Cross Travel (CT)']), hoist: hoistOf(r['Hoist Make']),
      ic: num(r['I&C (Rs)']), transport: num(r['Transport (Rs)'])
    };
    if (Number(r['Use in Analysis (1/0)']) !== 1 || !q.kg || !q.price || !q.span) continue;
    if (/portable|articulated|dual/i.test(r['Jib Type'] || '')) continue;
    if (q.span > 12 || (q.hol && q.hol > 20)) continue;
    // Rows are newest first: keep one entry per customer and crane, so revisions do not count twice
    const key = [String(r.Customer || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), q.kg, q.span, q.hol, q.rot, q.ct, q.hoist].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    q.customer = key.split('|')[0];
    quotes.push(q);
  }
  return quotes;
}

const features = (q, typicalHol, newest) => [
  1, Math.log(q.kg), Math.log(q.kg) ** 2, q.span, (q.hol || typicalHol),
  q.rot === null ? 0.5 : q.rot, q.ct === null ? 0.5 : q.ct,
  q.hoist === 'none' ? 1 : 0, q.hoist === 'malgudi' ? 1 : 0, ((q.date || newest) - newest) / 365
];

// Ridge least squares with two passes that down-weight outliers
function fitTrend(quotes, typicalHol, newest) {
  const X = quotes.map(q => features(q, typicalHol, newest));
  const y = quotes.map(q => Math.log(q.price));
  const n = X[0].length;
  let weights = y.map(() => 1), beta = null;
  for (let pass = 0; pass < 4; pass++) {
    const A = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === j && i > 0 ? 0.5 : 0)));
    X.forEach((x, k) => {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) A[i][j] += weights[k] * x[i] * x[j];
        A[i][n] += weights[k] * x[i] * y[k];
      }
    });
    for (let i = 0; i < n; i++) {
      let p = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      [A[i], A[p]] = [A[p], A[i]];
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const f = A[r][i] / A[i][i];
        for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c];
      }
    }
    beta = A.map((row, i) => row[n] / row[i]);
    const residual = X.map((x, k) => Math.abs(y[k] - x.reduce((s, v, i) => s + v * beta[i], 0)));
    const scale = median(residual) * 1.5 || 0.1;
    weights = residual.map(r => (r <= scale ? 1 : scale / r));
  }
  return beta;
}

function buildModel(quotes) {
  const typicalHol = median(quotes.map(q => q.hol).filter(Boolean)) || 3;
  const newest = Math.max(...quotes.map(q => q.date));
  const beta = fitTrend(quotes, typicalHol, newest);
  const trend = q => Math.exp(features(q, typicalHol, newest).reduce((s, v, i) => s + v * beta[i], 0));
  const ratios = quotes.map(q => ({ v: q.price / trend(q), w: 1 }));
  return { quotes, newest, trend, low: weightedMedian(ratios, 0.15), high: weightedMedian(ratios, 0.85) };
}

const round = v => Math.round(v / 5000) * 5000;

/** target: { kg, span, hol, rot: 0|1, ct: 0|1, hoist: 'carlstahl'|'malgudi'|'none' } */
function estimate(model, target) {
  const { quotes, newest } = model;
  const price = model.trend({ ...target, date: newest });
  const sameSize = quotes.filter(q => Math.abs(Math.log(q.kg / target.kg)) < 0.25);
  const similar = sameSize.filter(q => Math.abs(q.span - target.span) <= 1 && q.rot === target.rot && q.hoist === target.hoist);
  const local = key => median((sameSize.length >= 5 ? sameSize : quotes).map(q => q[key]).filter(Boolean)) || 0;
  const spans = sameSize.map(q => q.span);
  return {
    price: round(price), low: round(price * model.low), high: round(price * model.high),
    installation: round(local('ic')), transport: round(local('transport')),
    similarQuotes: similar.length, totalQuotes: quotes.length,
    outsideData: sameSize.length < 5 || target.span > Math.max(...spans) || target.span < Math.min(...spans)
  };
}

let cached = null;
function loadModel(file = JIB_COST_FILE) {
  const stamp = fs.statSync(file).mtimeMs; // re-read only when the workbook changes
  if (cached && cached.file === file && cached.stamp === stamp) return cached.model;
  const sheet = XLSX.readFile(file, { sheets: [DATABASE_SHEET] }).Sheets[DATABASE_SHEET];
  const quotes = sheet ? readQuotes(XLSX.utils.sheet_to_json(sheet, { defval: null })) : [];
  if (quotes.length < 30) throw new Error('The jib cost list has too few usable quotes.');
  cached = { file, stamp, model: buildModel(quotes) };
  return cached.model;
}

/** Validates the request and returns the estimate. Throws an error with .status for the caller. */
function estimateJibCost(query) {
  const fail = (status, message) => Object.assign(new Error(message), { status });
  const target = {
    kg: num(query.capacityKg), span: num(query.span), hol: num(query.hol),
    rot: drive(query.rotation) || 0, ct: drive(query.crossTravel) || 0,
    hoist: ['none', 'malgudi'].includes(query.hoist) ? query.hoist : 'carlstahl'
  };
  if (!(target.kg > 0) || !(target.span > 0)) throw fail(400, 'Enter the jib capacity and span first.');
  let model;
  try { model = loadModel(); } catch (err) {
    console.error('[Jib cost]', err.message);
    throw fail(503, 'The jib cost list on the Y drive could not be read.');
  }
  return estimate(model, target);
}

module.exports = { estimateJibCost, readQuotes, buildModel, estimate, loadModel, median, JIB_COST_FILE, DATABASE_SHEET };
