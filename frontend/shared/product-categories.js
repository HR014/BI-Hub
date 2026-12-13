(function (root) {
  const groups = {
    'EOT Crane': ['SGEOT', 'DGEOT'],
    'Crane & Lifting Equipment': [ 'Jib Crane', 'Portable Gantry Crane', 'Monorail', 'Underslung', 'Goliath', 'KBK / LCS'],
    'Hoisting & Handling Systems': ['Hoist', 'Manipulator'],
    'Services': ['Service'],
    'Accessories & Others': ['Others']
  };
  function normalize(value) {
    if (/^services?$/i.test(String(value||'').trim())) return 'Service';
    const name = String(value || '').trim();
    if (/\bkbk\b|\blcs\b|light crane system/i.test(name)) return 'KBK / LCS';
    if (/goliath/i.test(name)) return 'Goliath';
    if (/gantry/i.test(name)) return 'Portable Gantry Crane';
    if (/underslung|under.slung/i.test(name)) return 'Underslung';
    if (/monorail/i.test(name)) return 'Monorail';
    if (/jib/i.test(name)) return 'Jib Crane';
    if (/\bdg[\s_-]*eot\b|double[ -]girder/i.test(name)) return 'DGEOT';
    if (/\bsg[\s_-]*eot\b|single[ -]girder/i.test(name)) return 'SGEOT';
    if (/\beot\b|overhead crane/i.test(name)) return 'EOT Crane';
    if (/manipulator/i.test(name)) return 'Manipulator';
    if (/hoist/i.test(name)) return 'Hoist';
    return 'Others';
  }
  const label = value => ({SGEOT:"Single girder (SGEOT)", DGEOT:"Double girder (DGEOT)", "EOT Crane":"Subtype unspecified"})[value] || value;
  // Preserve subtypes for engineering and group them in filters and reports.
  const filterKey = value => ['SGEOT', 'DGEOT', 'EOT Crane'].includes(normalize(value)) ? 'EOT Crane' : value;
  const family = value => filterKey(normalize(value));
  const categories = { groups, label, family, filterKey, values: Object.values(groups).flat(), normalize };
  if (typeof module === 'object' && module.exports) module.exports = categories;
  else root.HubProducts = categories;
})(globalThis);
