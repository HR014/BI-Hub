const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const XLSX = require('xlsx');

const dataDir = path.join(__dirname, 'data');
const salesFile = path.join(dataDir, 'historical_sales.json');
const planningFile = path.join(dataDir, 'project_planning.json');
const fields = {
  serial: 'SR.NO.', contractor: 'CONTRACTOR NAME', customer: 'CUSTOMER NAME',
  description: 'DESCRIPTION', quantity: 'QTY', dispatchDate: 'DISPATCH DATE',
  contractorDispatch: 'CONTRACTOR DISPATCH', amount: 'AMOUNT', remark: 'REMARK',
  productionStart: 'PRODUCTION START DATE', plannedCompletion: 'PLANNED COMPLETION DATE',
  actualCompletion: 'ACTUAL COMPLETION DATE', status: 'PRODUCTION STATUS', progress: 'PROGRESS %',
  material: 'MATERIAL STATUS', drawing: 'DRAWING STATUS', fabrication: 'FABRICATION STATUS',
  machining: 'MACHINING STATUS', assembly: 'ASSEMBLY STATUS', electrical: 'ELECTRICAL STATUS',
  painting: 'PAINTING STATUS', qc: 'QC / INSPECTION STATUS', readiness: 'DISPATCH READINESS',
  momStatus: 'MOM / KICKOFF', installation: 'INSTALLATION STATUS', commissioning: 'COMMISSIONING / HANDOVER',
  issue: 'PENDING ISSUE', nextAction: 'NEXT ACTION', nextActionDate: 'NEXT ACTION TARGET DATE',
  updatedBy: 'UPDATED BY', updatedDate: 'LAST UPDATED DATE', actualDispatch: 'ACTUAL DISPATCH DATE',
  delayReason: 'DELAY REASON'
};
const dates = new Set(['dispatchDate','productionStart','plannedCompletion','actualCompletion','nextActionDate','updatedDate','actualDispatch']);
const text = value => String(value ?? '').trim();
const money = value => {
  if (value === '' || value == null) return '';
  let clean = String(value).replace(/[,₹\s]/g, '');
  if (/^\(.*\)$/.test(clean)) clean = '-' + clean.slice(1, -1);
  const number = Number(clean);
  return Number.isFinite(number) ? number : '';
};
const date = value => {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString().slice(0,10) : '';
  if (typeof value === 'number' && value > 25000) {
    const d = XLSX.SSF.parse_date_code(value);
    return d ? [d.y,d.m,d.d].map((piece,i) => String(piece).padStart(i ? 2 : 4,'0')).join('-') : '';
  }
  const s = text(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const match = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/.exec(s);
  return match ? `${match[3]}-${match[2].padStart(2,'0')}-${match[1].padStart(2,'0')}` : '';
};

function read(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file,'utf8'));
}

function write(file, value) {
  const tmp = `${file}.${randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value,null,2), 'utf8');
  try { fs.renameSync(tmp,file); }
  catch (error) { fs.unlinkSync(tmp); throw error; }
}

function sheetRows(sheet) {
  return XLSX.utils.sheet_to_json(sheet, {header:1,defval:'',blankrows:true});
}

function historicalSales(buffer, fy) {
  const book = XLSX.read(buffer,{type:'buffer',cellDates:true});
  const rows = [];
  const duplicateVouchers = new Set();
  const voucherDates = new Map();
  for (const [name, entity] of [['MCE','mce'],['Malgudi Associates','ma']]) {
    if (!book.Sheets[name]) throw new Error(`Workbook is missing the ${name} sheet.`);
    const sheet = sheetRows(book.Sheets[name]);
    const header = sheet.findIndex(row => row.some(value => /^voucher no\.?$/i.test(text(value))) && /^date$/i.test(text(row[0])));
    if (header < 0) throw new Error(`No sales-register header found in ${name}.`);
    const col = label => sheet[header].findIndex(value => text(value).toLowerCase() === label);
    const schema = Object.fromEntries(['date','particulars','product','qty','voucher type','voucher no.','voucher ref. no.','value','gross total'].map(label => [label,col(label)]));
    for (const row of sheet.slice(header+1)) {
      const get = label => row[schema[label]];
      const iso = date(get('date'));
      const invoice = text(get('voucher no.'));
      const basic = money(get('value'));
      const gross = money(get('gross total'));
      if (!invoice || !iso || basic === '' || gross === '' || !/^(sales|service)s?$/i.test(text(get('voucher type')))) continue;
      const [year, month] = iso.split('-').map(Number);
      const start = month >= 4 ? year : year - 1;
      if (fy !== `${start}-${start+1}`) continue;
      const key = `${entity}|${invoice.toUpperCase()}`;
      if (voucherDates.has(key)) duplicateVouchers.add(key);
      voucherDates.set(key, true);
      rows.push({date:iso, entity, docNo:invoice, poRef:text(get('voucher ref. no.')),
        customer:text(get('particulars')), product:text(get('product')), qty:money(get('qty')),
        basicValue:basic, grossValue:gross, gstValue:Number((gross-basic).toFixed(2))});
    }
  }
  if (!rows.length) throw new Error('No transactions found for the selected financial year.');
  return {fy, rows, repeatedVoucherReferences:duplicateVouchers.size, importedAt:new Date().toISOString()};
}

function planningRows(buffer) {
  const workbook = XLSX.read(buffer,{type:'buffer',cellDates:true});
  const output = [];
  for (const sheet of workbook.SheetNames) {
    const data = sheetRows(workbook.Sheets[sheet]);
    const header = data.findIndex(row => row.some(value => text(value).toUpperCase() === fields.customer) &&
      row.some(value => text(value).toUpperCase() === fields.description));
    if (header < 0) continue;
    const lookup = data[header].map(value => text(value).toUpperCase().replace(/\s+/g,' '));
    const columns = Object.entries(fields).map(([key,label]) => [key,lookup.indexOf(label)]);
    for (const [index, row] of data.slice(header+1).entries()) {
      const values = Object.fromEntries(columns.map(([key,col]) => {
        const value = row[col];
        return [key, dates.has(key) ? date(value) : ['amount','quantity'].includes(key) ? money(value) : text(value)];
      }));
      if (!values.customer) continue;
      output.push({...values, sheet, sourceKey: JSON.stringify([sheet,index+header+2,values.customer,values.description]), projectId:''});
    }
  }
  return output;
}

function importPlanning(buffer) {
  const candidates = planningRows(buffer);
  if (!candidates.length) throw new Error('The workbook contains no planning rows with a customer.');
  const current = read(planningFile,[]);
  const known = new Set(current.map(row => row.sourceKey));
  const added = candidates.filter(row => !known.has(row.sourceKey)).map(row => ({id:randomUUID(),...row}));
  if (added.length) write(planningFile,[...current,...added]);
  return {added:added.length, skipped:candidates.length-added.length};
}

function updatePlanning(id, changes) {
  const rows = read(planningFile,[]);
  const row = rows.find(item => item.id === id);
  if (!row) return null;
  applyPlanningChanges(row, changes);
  write(planningFile,rows);
  return row;
}

function applyPlanningChanges(row, changes) {
  for (const key of [...Object.keys(fields),'projectId']) {
    if (!Object.hasOwn(changes,key)) continue;
    const value = changes[key];
    row[key] = dates.has(key) ? date(value) : ['amount','quantity'].includes(key) ? money(value) : text(value).slice(0,2000);
  }
}

function changePlanningRows(ids, action, changes) {
  if (!Array.isArray(ids) || !ids.length || !['update','delete'].includes(action)) throw new Error('Select rows and an action.');
  if (action === 'update' && !Object.keys(changes || {}).some(key => Object.hasOwn(fields,key))) throw new Error('Choose a planning field.');
  const selected = new Set(ids);
  const rows = read(planningFile,[]);
  const targets = rows.filter(row => selected.has(row.id));
  if (targets.length !== selected.size) throw new Error('The selection changed. Refresh the planning register.');
  if (action === 'update') targets.forEach(row => applyPlanningChanges(row,changes));
  write(planningFile,action === 'delete' ? rows.filter(row => !selected.has(row.id)) : rows);
  return targets.length;
}

function importHistorical(buffer, fy) {
  const batch = historicalSales(buffer,fy);
  const current = read(salesFile,{});
  write(salesFile,{...current,[fy]:batch});
  return batch;
}

module.exports = {
  fields, dates, historicalSales, planningRows, importPlanning, updatePlanning, changePlanningRows, importHistorical,
  readHistory: fy => read(salesFile,{})[fy] || null,
  readPlanning: () => read(planningFile,[])
};
