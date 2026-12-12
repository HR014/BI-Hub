// The Lead Register defines the selectable stages. Legacy spellings are read-only aliases.
const LeadStages = (() => {
  const options = Object.freeze(['NEW', 'CONTACTED', 'SITE VISIT REQ.', 'QUOTATION REQ.', 'QUOTATION SHARED', 'PO EXPECTED', 'WIN', 'LOST', 'CLOSED', 'FAKE', 'IRRELEVANT']);
  const aliases = new Map([
    ['WHATSAPP', 'CONTACTED'], ['IN PROCESS', 'CONTACTED'],
    ['QUOTATION REQUIRED', 'QUOTATION REQ.'], ['QUOTATION REQ', 'QUOTATION REQ.'],
    ['QUOTE REQUIRED', 'QUOTATION REQ.'], ['SITE VISIT REQUIRED', 'SITE VISIT REQ.'],
    ['QUOTATION SENT', 'QUOTATION SHARED'], ['QUOTE SENT', 'QUOTATION SHARED'],
    ['QUOTE SHARED', 'QUOTATION SHARED'], ['WON', 'WIN'], ['ORDER WON', 'WIN'],
    ['PO RECEIVED', 'WIN'], ['ACCEPTED', 'WIN'], ['CONFIRMED', 'WIN'],
    ['ORDER LOST', 'LOST'], ['REJECTED', 'LOST']
  ]);
  function normalize(value) {
    const key = String(value ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
    return aliases.get(key) || key;
  }
  const stage = lead => normalize(lead['Inquiry Status']);
  const shared = lead => ['QUOTATION SHARED', 'PO EXPECTED'].includes(stage(lead));
  function fill(select, label) {
    const current = normalize(select.value);
    select.replaceChildren(new Option(label, ''), ...options.map(value => new Option(value, value)));
    select.value = options.includes(current) ? current : '';
  }
  return Object.freeze({options, normalize, stage, shared, fill});
})();
if (typeof module !== 'undefined') module.exports = LeadStages;
