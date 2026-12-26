/** Carl Stahl spare part and hoist prices, made by scripts/import-price-lists.js. */
const fs = require('fs');
const path = require('path');

const FILE = process.env.PRICE_CATALOG_FILE || path.join(__dirname, 'data', 'price_catalog.json');
let cached = { mtime: 0, catalog: null };

/** Reads the list again only when the file has changed. */
function getPriceCatalog() {
  let mtime;
  try {
    mtime = fs.statSync(FILE).mtimeMs;
  } catch {
    throw Object.assign(new Error('The price list is not loaded. Run scripts/import-price-lists.js on the office PC.'), { status: 404 });
  }
  if (cached.mtime !== mtime) cached = { mtime, catalog: JSON.parse(fs.readFileSync(FILE, 'utf8')) };
  return cached.catalog;
}

module.exports = { getPriceCatalog };
