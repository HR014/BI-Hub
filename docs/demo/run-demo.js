/**
 * Isolated Fictional Demo Server for Screenshots & Interviews
 * Port: 4310 (completely disconnected from live office data & outbound email)
 * Usage: node docs/demo/run-demo.js
 */
const path = require('path');
const express = require(path.join(__dirname, '..', '..', 'backend', 'node_modules', 'express'));

const app = express();
const PORT = process.env.DEMO_PORT || 4310;
const FRONTEND_DIR = path.join(__dirname, '..', '..', 'frontend');

app.use(express.json());
app.use(express.static(FRONTEND_DIR));

const DEMO_LEADS = [
  { id: 'D_101', Sr: 101, FY: '2026-2027', Date: '2026-12-02', 'Company Name': 'APEX HEAVY ENGINEERING', 'Contact Person': 'Aarav Mehta', Phone: '9000000101', Email: 'aarav@apex-demo.example', Location: 'Pune', State: 'Maharashtra', 'Product Type': 'Single Girder EOT (SGEOT)', 'Capacity / Specs': '10T | Span 18m | HOL 9m', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'QUOTATION SHARED', 'Quotation No': '101-APEX HEAVY-SGEOT-10T-2-Dec-26', 'Quotation Shared Value': 2450000, 'Expected Order Value': 2450000, 'Order Value': 0, Remarks: 'Demo inquiry - 10T EOT Crane' },
  { id: 'D_102', Sr: 102, FY: '2026-2027', Date: '2026-12-03', 'Company Name': 'ZENITH LOGISTICS LTD', 'Contact Person': 'Neha Rao', Phone: '9000000102', Email: 'neha@zenith-demo.example', Location: 'Bengaluru', State: 'Karnataka', 'Product Type': 'Double Girder EOT (DGEOT)', 'Capacity / Specs': '25T | Span 22m | HOL 12m', 'Lead Owner': 'SALES_1', 'Lead Source': 'IndiaMART', 'Inquiry Status': 'WIN', 'Quotation No': '102-ZENITH-DGEOT-25T-3-Dec-26', 'Quotation Shared Value': 6850000, 'Expected Order Value': 6850000, 'Order Value': 6850000, 'PO Date': '2026-12-05', Remarks: 'PO Confirmed' },
  { id: 'D_103', Sr: 103, FY: '2026-2027', Date: '2026-12-04', 'Company Name': 'VANGUARD STEELWORKS', 'Contact Person': 'Rohan Kulkarni', Phone: '9000000103', Email: 'rohan@vanguard-demo.example', Location: 'Chennai', State: 'Tamil Nadu', 'Product Type': 'Gantry / Goliath Crane', 'Capacity / Specs': '15T | Span 20m | Outdoor', 'Lead Owner': 'SALES_2', 'Lead Source': 'Reference', 'Inquiry Status': 'PO EXPECTED', 'Quotation No': '103-VANGUARD-GANTRY-15T-4-Dec-26', 'Quotation Shared Value': 4200000, 'Expected Order Value': 4200000, 'Order Value': 0, 'Next Follow Up': '2026-12-15', 'Follow Up Notes': 'Technical approval done; PO expected this week' },
  { id: 'D_104', Sr: 104, FY: '2026-2027', Date: '2026-12-05', 'Company Name': 'ORION INFRASTRUCTURE', 'Contact Person': 'Priya Nair', Phone: '9000000104', Email: 'priya@orion-demo.example', Location: 'Hyderabad', State: 'Telangana', 'Product Type': 'Jib Crane', 'Capacity / Specs': '2T | 5m Arm | 360 deg', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'QUOTATION REQ.', Remarks: 'Urgent bay installation' },
  { id: 'D_105', Sr: 105, FY: '2026-2027', Date: '2026-12-06', 'Company Name': 'COBALT MANUFACTURING', 'Contact Person': 'Vikram Joshi', Phone: '9000000105', Email: 'vikram@cobalt-demo.example', Location: 'Ahmedabad', State: 'Gujarat', 'Product Type': 'KBK / LCS Crane', 'Capacity / Specs': '1T | 12m x 8m Grid', 'Lead Owner': 'SALES_1', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'CONTACTED', Remarks: 'Layout drawing shared' },
  { id: 'D_106', Sr: 106, FY: '2026-2027', Date: '2026-12-07', 'Company Name': 'SUMMIT PORTS & TERMINALS', 'Contact Person': 'Karan Verma', Phone: '9000000106', Email: 'karan@summit-demo.example', Location: 'Mumbai', State: 'Maharashtra', 'Product Type': 'Electric Chain Hoist', 'Capacity / Specs': '5T | 9m HOL | Power Trolley', 'Lead Owner': 'SALES_2', 'Lead Source': 'Direct', 'Inquiry Status': 'LOST', 'Order Loss Analysis': 'Delivery timeline mismatch', Remarks: 'Client needed 1-week ex-stock' },
  { id: 'D_201', Sr: 201, FY: '2026-2027', Date: '2026-12-04', 'Company Name': 'NORTHSTAR AUTOMOTIVE', 'Contact Person': 'Sneha Kulkarni', Phone: '9000000201', Email: 'sneha@northstar-demo.example', Location: 'Pune', State: 'Maharashtra', 'Product Type': 'Service', 'Capacity / Specs': 'AMC — Annual Maintenance Contract for 6x EOT Cranes (5T to 20T), quarterly preventive visits & priority breakdown support', 'Lead Owner': 'SERVICES', 'Lead Source': 'Service RFQ', 'Inquiry Status': 'QUOTATION SHARED', 'Quotation No': '302-NORTHSTAR-AMC-4-Dec-26', 'Quotation Shared Value': 480000, 'Expected Order Value': 480000, 'Order Value': 0 },
  { id: 'D_202', Sr: 202, FY: '2026-2027', Date: '2026-12-06', 'Company Name': 'MERIDIAN FORGE LTD', 'Contact Person': 'Arjun Nair', Phone: '9000000202', Email: 'arjun@meridian-demo.example', Location: 'Aurangabad', State: 'Maharashtra', 'Product Type': 'Service', 'Capacity / Specs': 'Installation — Erection, electrical wiring & load-test commissioning of 10T SGEOT Crane', 'Lead Owner': 'SERVICES', 'Lead Source': 'Service RFQ', 'Inquiry Status': 'QUOTATION REQ.', 'Quotation No': '', 'Order Value': 0 },
  { id: 'D_203', Sr: 203, FY: '2026-2027', Date: '2026-12-08', 'Company Name': 'CRESTLINE METALS', 'Contact Person': 'Meera Iyer', Phone: '9000000203', Email: 'meera@crestline-demo.example', Location: 'Nashik', State: 'Maharashtra', 'Product Type': 'Service', 'Capacity / Specs': 'Health Checkup — Comprehensive IS 3177 safety & structural audit for 4x Bay Cranes', 'Lead Owner': 'SERVICES', 'Lead Source': 'Service RFQ', 'Inquiry Status': 'WIN', 'Quotation No': '303-CRESTLINE-HC-8-Dec-26', 'Quotation Shared Value': 95000, 'Expected Order Value': 95000, 'Order Value': 95000 },
  { id: 'D_204', Sr: 204, FY: '2026-2027', Date: '2026-12-10', 'Company Name': 'HARBOR LOGISTICS HUB', 'Contact Person': 'Dev Patel', Phone: '9000000204', Email: 'dev@harbor-demo.example', Location: 'Surat', State: 'Gujarat', 'Product Type': 'Service', 'Capacity / Specs': 'Spares — Supply of wire rope drum, brake thruster & pendant controller for 15T DGEOT', 'Lead Owner': 'SERVICES', 'Lead Source': 'Service RFQ', 'Inquiry Status': 'QUOTATION SHARED', 'Quotation No': '304-HARBOR-SPARES-10-Dec-26', 'Quotation Shared Value': 165000, 'Expected Order Value': 165000, 'Order Value': 0 }
];

const DEMO_SALES_DOCS = [
  { id: 'D_PO_1', docType: 'PO', entity: 'MCE', date: '2026-12-05', docNo: 'ZN-PO-26-27-0102', customer: 'ZENITH LOGISTICS LTD', product: '25T Double Girder EOT Crane (22m Span)', qty: 1, basicValue: 6850000, gstValue: 1233000, grossValue: 8083000, poStatus: 'PARTIALLY CLOSED', billedBasic: 4110000, pendingBasic: 2740000, billedGross: 4849800, pendingGross: 3233200, matchedInvCount: 1, quoteRef: '102-ZENITH-DGEOT-25T-3-Dec-26', remarks: '60% dispatch milestone billed' },
  { id: 'D_PO_2', docType: 'PO', entity: 'MCE', date: '2026-11-18', docNo: 'APX-PO-26-27-0088', customer: 'APEX HEAVY ENGINEERING', product: '10T Single Girder EOT Crane', qty: 2, basicValue: 4900000, gstValue: 882000, grossValue: 5782000, poStatus: 'OPEN', quoteRef: '101-APEX HEAVY-SGEOT-10T-2-Dec-26', remarks: 'GA drawing under fabrication' },
  { id: 'D_PO_3', docType: 'PO', entity: 'MA', date: '2026-10-22', docNo: 'VG-PO-26-27-0054', customer: 'VANGUARD STEELWORKS', product: 'Annual Crane Maintenance & Spares', qty: 1, basicValue: 1250000, gstValue: 225000, grossValue: 1475000, poStatus: 'CLOSED', quoteRef: '054-VANGUARD-AMC', remarks: 'Completed & billed' },
  { id: 'D_INV_1', docType: 'INVOICE', entity: 'MCE', date: '2026-12-06', docNo: 'DEMO-INV-26-041', poRef: 'ZN-PO-26-27-0102', customer: 'ZENITH LOGISTICS LTD', product: '25T DGEOT Crane — Stage 1 Supply', qty: 1, basicValue: 4110000, gstValue: 739800, grossValue: 4849800, invoiceStatus: 'DONE', poStatus: 'CLOSED' },
  { id: 'D_INV_2', docType: 'INVOICE', entity: 'MA', date: '2026-11-12', docNo: 'DEMO-INV-26-038', poRef: 'VG-PO-26-27-0054', customer: 'VANGUARD STEELWORKS', product: 'AMC & Spares Package', qty: 1, basicValue: 1250000, gstValue: 225000, grossValue: 1475000, invoiceStatus: 'DONE', poStatus: 'CLOSED' },
  { id: 'D_INV_3', docType: 'INVOICE', entity: 'MCE', date: '2026-12-09', docNo: 'DEMO-EXP-26-009', poRef: 'GLF-PO-26-019', customer: 'GULF PORTS DEMO W.L.L.', product: 'Support Structure Design & Inspection', qty: 1, currency: 'USD', exchangeRate: 84.5, sourceBasicValue: 1200, sourceGrossValue: 1200, basicValue: 101400, gstValue: 0, grossValue: 101400, invoiceStatus: 'PENDING', remarks: 'INTERNATIONAL Invoice' }
];

const DEMO_PROJECTS = [
  {
    id: 'P-001',
    poDocId: 'D_PO_1',
    poNo: 'ZN-PO-26-27-0102',
    quoteRef: '102-ZENITH-DGEOT-25T-3-Dec-26',
    projectName: '25T Double Girder EOT Crane (22m Span)',
    clientName: 'ZENITH LOGISTICS LTD',
    productType: 'Double Girder EOT (DGEOT)',
    assignedTeam: 'Heavy Crane Execution Team',
    assignedBy: 'Sales Team',
    source: 'Sales PO',
    startDate: '2026-12-05',
    expectedDelivery: '2027-01-20',
    status: 'In Progress',
    progress: 60,
    projectValueInr: 1850000,
    activities: [
      { id: 'P-001-ACT-1', stage: 'Handover', title: 'PO Review & Kickoff Handover (Sales -> Engineering)', owner: 'Project Lead', dueDate: '2026-12-06', status: 'Done' },
      { id: 'P-001-ACT-2', stage: 'Design', title: 'GA Drawing & Structural Design Submission', owner: 'Design Team', dueDate: '2026-12-10', status: 'Done' },
      { id: 'P-001-ACT-3', stage: 'Design', title: 'Client Drawing Approval', owner: 'Client / Design', dueDate: '2026-12-12', status: 'Done' },
      { id: 'P-001-ACT-4', stage: 'Procurement', title: 'Material Procurement (Steel, Hoist, Motors, Panels)', owner: 'Purchase', dueDate: '2026-12-18', status: 'In Progress' },
      { id: 'P-001-ACT-5', stage: 'Fabrication', title: 'Girder & End-Carriage Fabrication', owner: 'Shop Floor', dueDate: '2026-12-28', status: 'Pending' }
    ]
  },
  {
    id: 'P-002',
    poDocId: 'D_PO_2',
    poNo: 'APX-PO-26-27-0088',
    quoteRef: '101-APEX HEAVY-SGEOT-10T-2-Dec-26',
    projectName: '2x 10T Single Girder EOT Cranes',
    clientName: 'APEX HEAVY ENGINEERING',
    productType: 'Single Girder EOT (SGEOT)',
    assignedTeam: 'EOT Assembly Team',
    assignedBy: 'Sales Team',
    source: 'Sales PO',
    startDate: '2026-11-18',
    expectedDelivery: '2026-12-18',
    status: 'Design Phase',
    progress: 40,
    projectValueInr: 3200000,
    activities: [
      { id: 'P-002-ACT-1', stage: 'Handover', title: 'PO Review & Kickoff Handover', owner: 'Project Lead', dueDate: '2026-11-20', status: 'Done' },
      { id: 'P-002-ACT-2', stage: 'Design', title: 'GA Drawing & Approval', owner: 'Design Team', dueDate: '2026-11-28', status: 'Done' },
      { id: 'P-002-ACT-3', stage: 'Fabrication', title: 'Box Girder Welding & Machining', owner: 'Shop Floor', dueDate: '2026-12-10', status: 'In Progress' }
    ]
  }
];

const DEMO_PLANNING = {
  fields: {
    serial: 'SR.NO.', contractor: 'CONTRACTOR NAME', customer: 'CUSTOMER NAME', description: 'DESCRIPTION',
    quantity: 'QTY', dispatchDate: 'DISPATCH DATE', plannedCompletion: 'PLANNED COMPLETION DATE',
    status: 'PRODUCTION STATUS', progress: 'PROGRESS %', amount: 'AMOUNT',
    momStatus: 'MOM / KICKOFF', drawing: 'DRAWING STATUS', material: 'MATERIAL STATUS',
    fabrication: 'FABRICATION STATUS', qc: 'QC / INSPECTION STATUS', readiness: 'DISPATCH READINESS',
    installation: 'INSTALLATION STATUS', commissioning: 'COMMISSIONING / HANDOVER'
  },
  dates: ['dispatchDate', 'plannedCompletion'],
  rows: [
    { id: 'PL-1', sheet: 'DEC 2026', customer: 'ZENITH LOGISTICS LTD', contractor: 'Heavy Crane Team', description: '25T DGEOT Crane (22m Span)', projectId: 'P-001', quantity: 1, dispatchDate: '2027-01-20', plannedCompletion: '2027-01-15', status: 'In Progress', progress: '65', amount: 6850000, momStatus: 'Done', drawing: 'Done', material: 'Done', fabrication: 'In Progress', qc: 'Pending', readiness: 'Pending', installation: 'Pending', commissioning: 'Pending' },
    { id: 'PL-2', sheet: 'DEC 2026', customer: 'APEX HEAVY ENGINEERING', contractor: 'EOT Assembly Team', description: '2x 10T SGEOT Cranes', projectId: 'P-002', quantity: 2, dispatchDate: '2026-12-18', plannedCompletion: '2026-12-15', status: 'Design Approved', progress: '45', amount: 4900000, momStatus: 'Done', drawing: 'Done', material: 'In Progress', fabrication: 'Pending', qc: 'Pending', readiness: 'Pending', installation: 'Pending', commissioning: 'Pending' },
    { id: 'PL-3', sheet: 'NOV 2026', customer: 'VANGUARD STEELWORKS', contractor: 'Service & Commissioning', description: '15T Gantry Overhaul & Commissioning', projectId: '', quantity: 1, dispatchDate: '2026-11-30', plannedCompletion: '2026-11-28', status: 'Commissioned', progress: '100', amount: 1250000, momStatus: 'Done', drawing: 'Done', material: 'Done', fabrication: 'Done', qc: 'Done', readiness: 'Done', installation: 'Done', commissioning: 'Done', actualDispatch: '2026-11-29' }
  ]
};

app.get('/api/site-media', (req, res) => res.json({ success: true, items: [] }));
app.get('/api/leads/import-excel/last', (req, res) => res.json({ success: true, lastImport: null }));
app.get('/api/leads', (req, res) => res.json({ success: true, source: 'json_db', count: DEMO_LEADS.length, data: DEMO_LEADS }));
app.get('/api/rfqs/pending', (req, res) => res.json({ success: true, count: 0, items: [] }));
app.get('/api/rfqs/all', (req, res) => res.json({ success: true, count: 0, items: [] }));
app.get('/api/sales/docs', (req, res) => res.json({ success: true, count: DEMO_SALES_DOCS.length, items: DEMO_SALES_DOCS }));
app.get('/api/projects', (req, res) => res.json({ success: true, count: DEMO_PROJECTS.length, items: DEMO_PROJECTS }));
app.get('/api/project-planning', (req, res) => res.json(DEMO_PLANNING));
app.get('/api/project-workflow', (req, res) => res.json({ projects: [] }));
app.get('/api/hub/users', (req, res) => res.json({
  success: true,
  users: {
    admin: { pass: 'demo123', email: 'admin@demo.example', leadOwner: 'SALES', role: 'Admin (Demo)', pages: ['home', 'leads', 'lead-register', 'rfq', 'sales', 'projects', 'services', 'design', 'accounts'] }
  }
}));
app.post('/api/hub/login', (req, res) => {
  const { username, password } = req.body || {};
  if (String(username || '').toLowerCase() === 'admin' && (password === 'demo123' || password === 'admin123')) {
    return res.json({
      success: true,
      username: 'admin',
      user: { pass: 'demo123', email: 'admin@demo.example', leadOwner: 'SALES', role: 'Admin (Demo)', pages: ['home', 'leads', 'lead-register', 'rfq', 'sales', 'projects', 'services', 'design', 'accounts'] }
    });
  }
  res.status(401).json({ success: false, message: 'Invalid demo credentials' });
});
app.get('/api/erp/status', (req, res) => res.json({ success: true, erpOnline: false, defaultCompanyCode: 'DEMO-CRANES', registeredCompanies: [], erpCompanies: [] }));
app.get('/api/reminders/quotation-shared', (req, res) => res.json({ success: true, leads: [] }));
app.get('/api/reminders/quotation-required', (req, res) => res.json({ success: true, leads: [] }));
app.get('/api/activity/inbox', (req, res) => res.json({ success: true, count: 0, items: [] }));

app.listen(PORT, '127.0.0.1', () => {
  console.log(`[DEMO] Isolated fictional demo server listening on http://127.0.0.1:${PORT}`);
});
