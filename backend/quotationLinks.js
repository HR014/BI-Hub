/**
 * Decides which lead a quotation PDF belongs to. Lead serials (Sr) repeat every
 * financial year and customers have many leads, so a serial or a company name
 * alone is never enough. When the answer is not clear, nothing is linked.
 */
const norm = v => String(v || '').trim().toUpperCase().replace(/\s+/g, ' ');
const quoteKey = v => norm(v).replace(/\.PDF$/, '').replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
const seqOf = v => { const m = String(v || '').trim().match(/^0*(\d{1,5})(?=\D|$)/); return m ? m[1] : ''; };
const isServiceLead = l => /^services?$/i.test(String(l['Product Type'] || '').trim());

/** Leads for a PDF the ERP has just saved. */
function leadsForSavedQuotation(leads, { quoteNo, refs = [], customerName, currentFy } = {}) {
  const key = quoteKey(quoteNo);
  const found = new Set(key ? leads.filter(l => quoteKey(l['Quotation No']) === key) : []);
  const customer = norm(customerName);
  for (const ref of customer ? refs.map(String) : []) {
    let hits = leads.filter(l => (l.id === ref || String(l.Sr) === ref) && norm(l['Company Name']) === customer);
    if (hits.length > 1) hits = hits.filter(l => l.FY === currentFy);
    // A lead that already carries another quotation keeps it
    if (hits.length === 1 && !hits[0]['Quotation File'] && !hits[0]['Quotation No']) found.add(hits[0]);
  }
  return [...found];
}

/** The one lead without a file that a PDF found in the folder belongs to, or null. */
function leadForFolderPdf(leads, fileName, isService) {
  const open = leads.filter(l => !l['Quotation File'] && l['Quotation No'] && isServiceLead(l) === isService);
  const key = quoteKey(fileName);
  const exact = open.filter(l => quoteKey(l['Quotation No']) === key);
  if (exact.length) return exact.length === 1 ? exact[0] : null;
  // Slightly different spelling: same number, same revision, same date and the company in the file name
  const rev = v => (quoteKey(v).match(/(?:^|-)(R\d+)(?=-|$)/) || [])[1] || '';
  const date = v => (quoteKey(v).match(/(\d{1,2})-?([A-Z]{3})[A-Z]*-?(?:20)?(\d{2})$/) || []).slice(1).map(x => x.replace(/^0/, '')).join('-');
  const seq = seqOf(fileName), day = date(fileName);
  if (!seq || !day) return null;
  const near = open.filter(l => {
    const word = quoteKey(l['Company Name']).split('-').find(w => w.length >= 3);
    return seqOf(l['Quotation No']) === seq && rev(l['Quotation No']) === rev(fileName) &&
      date(l['Quotation No']) === day && word && key.split('-').includes(word);
  });
  return near.length === 1 ? near[0] : null;
}

module.exports = { leadsForSavedQuotation, leadForFolderPdf };
