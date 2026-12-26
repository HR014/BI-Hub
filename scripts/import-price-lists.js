/**
 * Turns the Carl Stahl Excel price lists into backend/data/price_catalog.json,
 * which the BI Hub shares with signed-in Hub and ERP users.
 *
 * Run again after replacing a workbook:  node scripts/import-price-lists.js [folder]
 * Prices are private: the JSON stays in backend/data, which is never committed.
 */
const fs = require('fs');
const path = require('path');
const XLSX = require(require.resolve('xlsx', { paths: [path.join(__dirname, '..', 'backend')] }));

const folder = process.argv[2] || path.join(__dirname, '..', '..', 'Carl Stahl Price Lists');
const output = process.env.PRICE_CATALOG_FILE || path.join(__dirname, '..', 'backend', 'data', 'price_catalog.json');
const FILES = { spares: 'Carl-Stahl-Spare-Parts-Price-List.xlsx', hoists: 'Carl-Stahl-Hoist-Price-List.xlsx' };

const clean = value => String(value ?? '').trim();
const list = value => clean(value).split(';').map(clean).filter(Boolean);

function openBook(file) {
  const book = XLSX.readFile(path.join(folder, file));
  /** Rows of a sheet as objects, found by the header row that contains `key`. */
  return (sheet, key) => {
    if (!book.Sheets[sheet]) throw new Error(`${file}: sheet "${sheet}" is missing.`);
    const rows = XLSX.utils.sheet_to_json(book.Sheets[sheet], { header: 1, defval: '' });
    const at = rows.findIndex(row => row.includes(key));
    if (at < 0) throw new Error(`${file}: column "${key}" is missing in "${sheet}".`);
    return rows.slice(at + 1).filter(row => clean(row[0])).map(row => Object.fromEntries(rows[at].map((head, i) => [head, row[i]])));
  };
}

/** { itemId: [[option, [[choice, amount added], ...]], ...] } */
function readOptions(rows, idColumn, addColumn, unpriced = new Set()) {
  const byItem = {};
  for (const row of rows) {
    const options = (byItem[row[idColumn]] ||= []);
    let option = options.find(([name]) => name === clean(row.Option));
    if (!option) options.push(option = [clean(row.Option), []]);
    const onRequest = unpriced.has(row[idColumn]) && row[addColumn] === 'On request';
    const add = onRequest ? 0 : row[addColumn];
    if (typeof add !== 'number') throw new Error(`${row[idColumn]}: "${row.Choice}" has no valid amount.`);
    option[1].push([clean(row.Choice), add]);
  }
  return byItem;
}

function readSpares() {
  const sheet = openBook(FILES.spares);
  const options = readOptions(sheet('Option Prices', 'Part ID'), 'Part ID', 'Adds (₹)');
  const notes = Object.fromEntries(sheet('Price List', 'Part ID').map(row => [row['Part ID'], clean(row['Check before quoting'])]));
  return sheet('ERP Import', 'part_id').map(row => ({
    id: row.part_id, kind: 'spare', code: clean(row.part_number), name: clean(row.part_name),
    types: list(row.hoist_types), models: list(row.hoist_models), make: clean(row.make), info: clean(row.other_details),
    hsn: clean(row.hsn_code), price: Number(row.base_price_inr) || 0, stock: clean(row.stock_status), days: Number(row.delivery_days) || 0,
    photo: clean(row.photo_url), note: notes[row.part_id] || '', options: options[row.part_id] || [], date: clean(row.list_date)
  }));
}

function readHoists() {
  const sheet = openBook(FILES.hoists);
  const hoists = sheet('ERP Import', 'hoist_id');
  const unpriced = new Set(hoists.filter(row => !Number(row.base_price_inr)).map(row => row.hoist_id));
  const options = readOptions(sheet('Option Prices', 'Hoist ID'), 'Hoist ID', 'Adds to price (₹)', unpriced);
  const blocked = {};
  for (const row of sheet('Not Available Together', 'Hoist ID')) {
    (blocked[row['Hoist ID']] ||= []).push([row['When this option'], row['is set to'], row['this option'], row['cannot be']].map(clean));
  }
  return hoists.map(row => ({
    id: row.hoist_id, kind: 'hoist', code: clean(row.model), name: clean(row.name), types: [clean(row.main_type)], models: [clean(row.model)],
    make: clean(row.brand), info: [row.capacity_text, row.standard_lift && `Standard lift ${row.standard_lift}`, row.lifting_speed].map(clean).filter(Boolean).join(', '),
    hsn: clean(row.hsn_code), price: Number(row.base_price_inr) || 0, stock: '', days: Number(row.delivery_days) || 0, photo: clean(row.photo_url),
    note: Number(row.base_price_inr) ? '' : 'No price on the website. Ask Carl Stahl for a quote.',
    options: options[row.hoist_id] || [], blocked: blocked[row.hoist_id] || [], date: clean(row.price_date)
  }));
}

const items = [...readSpares(), ...readHoists()];
if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('Two items have the same ID.');
const catalog = { source: 'Carl Stahl Craftsman webshop', priceDate: items.map(item => item.date).sort().pop(), items: items.map(({ date, ...item }) => item) };
// Written beside the old file and then swapped, so the Hub never reads half a list.
fs.writeFileSync(`${output}.tmp`, JSON.stringify(catalog));
fs.renameSync(`${output}.tmp`, output);
const count = kind => items.filter(item => item.kind === kind).length;
console.log(`Saved ${count('spare')} spare parts and ${count('hoist')} hoists, prices of ${catalog.priceDate}: ${output}`);
