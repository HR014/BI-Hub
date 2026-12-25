/**
 * Creates blank Technical RFQ sheets (PDF, no date), one per crane type, to print and fill in by hand.
 * Run from the backend folder: node createBlankRfqSheets.js [output folder]
 * The questions match the RFQ form in frontend/shared/nav.js (buildTailoredRfqHtml).
 */
const fs = require('fs');
const path = require('path');
const { renderRfqSheetPdfBuffer } = require('./rfqPdf');

const OUT_DIR = path.resolve(process.argv[2] || path.join(__dirname, 'data', 'blank_rfq_sheets'));

const row = (label, ...choices) => ({ label, ...(choices.length ? { choices } : {}) });
const SWL = row('SWL (Capacity in Tons / kg)');
const QTY = row('Qty (Nos.)');
const HOL = row('Height of Lift (HOL, m)');
const HOIST_MAKE = row('Hoist Make', 'Malgudi', 'Carl Stahl Craftsman', 'Quote both', 'Other');
const PLACE = row('Location', 'Indoor', 'Outdoor');
const CONTROL = row('Control Type', 'Pendant', 'Radio Remote', 'Both');
const COMMON_SCOPE = ['Transportation', 'Installation', 'Forklift / Hydra / Unloading'];

const eotRows = extra => [
  SWL, QTY, row('Span (m)'), row('Travel Length (m)'), HOL, ...extra,
  row('Duty Class', 'M3 Light', 'M5 Medium', 'M6 Heavy', 'M7-M8 Extra Heavy'),
  row('Supply Scope (Structure)', 'Crane only', 'Crane + Bus bar', 'Crane + Rail', 'Crane + Bus bar + Rail + Gantry', 'Complete Structure'),
  HOIST_MAKE, CONTROL, PLACE,
  row('Multiple Cranes in Bay', 'No', 'Yes (anti-collision)'),
  row('Future Crane Provision', 'No', 'Yes (anti-collision)')
];
const EOT_SCOPE = ['Crane', 'Hoist', 'Bus bar', 'Rail', 'Gantry / Structure', ...COMMON_SCOPE];

const hoistRows = [
  SWL, QTY, HOL, HOIST_MAKE,
  row('Right / Left Movement (Trolley)', 'Power Trolley', 'Manual Push / Pull', 'Not required'),
  row('Beam Type / Support', 'ISMB Beam', 'Other Support Structure'),
  row('ISMB Flange Width (mm)'), CONTROL, PLACE
];
const HOIST_SCOPE = ['Hoist', 'Festoon / Power Supply', ...COMMON_SCOPE];

const SHEETS = [
  { name: 'Single Girder EOT Crane', image: 'sgeot_cad.jpg', rows: eotRows([]), scope: EOT_SCOPE },
  { name: 'Double Girder EOT Crane', image: 'rfq_dg_eot_1.jpg', rows: eotRows([]), scope: EOT_SCOPE },
  { name: 'Goliath Crane', image: 'dgeot_cad.png', rows: eotRows([row('Girder', 'Single Girder', 'Double Girder'), row('Cantilever (m), if any')]), scope: EOT_SCOPE },
  { name: 'Portable Gantry Crane', image: 'gantry_crane.jpg', rows: eotRows([]), scope: EOT_SCOPE },
  { name: 'Underslung Crane', rows: eotRows([]), scope: EOT_SCOPE },
  {
    name: 'Jib Crane', image: 'jib_manual.png',
    rows: [
      row('Type of Jib Crane', 'Pillar Mounted', 'Wall Mounted', 'Wall Travelling', 'Articulating', 'Portable'),
      SWL, QTY, row('Jib Arm Span (m)'), HOL,
      row('Rotation Angle', '180\u00b0', '270\u00b0', '360\u00b0', 'Other'),
      row('Rotation Type', 'Manual', 'Motorized'),
      row('Hoist Trolley', 'Power Trolley', 'Manual Push / Pull'),
      HOIST_MAKE, CONTROL, PLACE, row('Ship / Delivery Location')
    ],
    scope: ['Crane / Pillar / Arm', 'Hoist', ...COMMON_SCOPE]
  },
  {
    name: 'LCS Light Crane System', image: 'rfq_kbk_1.png', scopeTitle: 'LCS CRANE STRUCTURE (SCOPE OF SUPPLY)',
    rows: [
      row('Type of Crane', 'LCS Single Girder', 'LCS Double Girder', 'LCS Monorail'),
      SWL, QTY, row('Span / Width (m)'), row('Height (m)'), row('Bay Length (m)'),
      row('Number of CT'), row('Number of Hoists'), HOIST_MAKE,
      row('Long Travel', 'Manual', 'Motorized'), row('Cross Travel', 'Manual', 'Motorized'), CONTROL, PLACE
    ],
    scope: ['Column', 'Cross Support Beam', 'Runway Support Beam', 'Hardware', 'Surface Treatment', ...COMMON_SCOPE]
  },
  {
    name: 'Monorail System', image: 'rfq_monorail_2.jpg',
    rows: [row('Type', 'Straight', 'Curved', 'Underslung'), SWL, QTY, HOL, row('Bay Length (m)'), row('No. of Columns'), HOIST_MAKE, CONTROL, PLACE],
    scope: ['Hoist', 'Beam / Runway Track', 'Columns / Structure', 'Bus bar / Festoon', ...COMMON_SCOPE]
  },
  { name: 'Electric Wire Rope Hoist', rows: hoistRows, scope: HOIST_SCOPE },
  { name: 'Electric Chain Hoist', image: 'hoists/carlstahl_es_chain_hoist.jpg', rows: hoistRows, scope: HOIST_SCOPE },
  {
    name: 'Goods Lift',
    rows: [
      row('Rated Capacity (Tons / kg)'), QTY, row('Total Travel Height (m)'), row('Number of Stops / Floors'),
      row('Cage Size (L x W x H, m)'), row('Material to be Carried'), PLACE
    ],
    scope: ['Goods Lift', 'Structure / Supports', 'Civil Work / Pit', 'Power Supply', ...COMMON_SCOPE]
  },
  {
    name: 'Other or Custom Requirement',
    rows: [
      row('Item / Requirement'),
      row('Category', 'Spares', 'Foundation Bolts / Hardware', 'Service / AMC / Repair', 'Rail / Gantry / Bus bar', 'Modification / Shifting', 'Other'),
      row('Quantity / UOM'), row('Delivery / Site Location'), row('Technical Specification'), row('Drawing Reference'), row('Required By')
    ],
    scope: ['Supply', ...COMMON_SCOPE]
  }
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const [index, sheet] of SHEETS.entries()) {
    const pdf = await renderRfqSheetPdfBuffer({
      blank: true, productType: sheet.name, productImage: sheet.image, specRows: sheet.rows,
      scopeRows: sheet.scope.map(label => ({ label })), scopeTitle: sheet.scopeTitle || 'SCOPE OF SUPPLY (tick one)'
    });
    const file = `${String(index + 1).padStart(2, '0')} - Blank RFQ - ${sheet.name}.pdf`;
    fs.writeFileSync(path.join(OUT_DIR, file), pdf);
    console.log(file);
  }
  console.log(`\n${SHEETS.length} blank RFQ sheets saved in ${OUT_DIR}`);
}

main().catch(err => { console.error(err); process.exitCode = 1; });
