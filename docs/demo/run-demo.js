/**
 * Isolated Fictional Demo Server for PC2, Screenshots, Demos & Interviews
 * Port: 4310 (completely disconnected from live office data, Y:\ drive & outbound email)
 * Usage: node docs/demo/run-demo.js
 */
const path = require('path');
const fs = require('fs');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const express = require(path.join(__dirname, '..', '..', 'backend', 'node_modules', 'express'));
const rfqPdf = require(path.join(__dirname, '..', '..', 'backend', 'rfqPdf'));
const { sendPdfAsWord } = require(path.join(__dirname, '..', '..', 'backend', 'pdfToWord'));
const reportGen = require(path.join(__dirname, '..', '..', 'backend', 'reportGenerator'));

const app = express();
const PORT = Number(process.env.DEMO_PORT || 4310);
const HOST = process.env.DEMO_HOST || '127.0.0.1';
const ERP_DEMO_PORT = Number(process.env.ERP_DEMO_PORT || 4311);
const FRONTEND_DIR = path.join(__dirname, '..', '..', 'frontend');

// CORS so ERP Demo Mode (port 4311) can talk directly to BI Hub Demo Mode (port 4310)
app.use((req, res, next) => {
  const origin = req.get('Origin') || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Staff-User');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  next();
});
app.use(express.static(FRONTEND_DIR, {
  setHeaders: (res, filePath) => {
    if (/\.(html|js|css)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
  }
}));

// ── IN-MEMORY FICTIONAL DEMO USERS ───────────────────────
const DEMO_USERS = {
  admin:     { pass: 'demo123', email: 'admin@demo.example',     leadOwner: 'SALES',   role: 'Admin (Demo)',           pages: ['home', 'leads', 'lead-register', 'rfq', 'sales', 'projects', 'services', 'design', 'accounts'] },
  sales:     { pass: 'demo123', email: 'sales@demo.example',     leadOwner: 'SALES',   role: 'Sales Team (Demo)',      pages: ['home', 'leads', 'lead-register', 'rfq', 'sales'] },
  sales_1:   { pass: 'demo123', email: 'sales1@demo.example',    leadOwner: 'SALES_1', role: 'Sales Engineer 1 (Demo)',pages: ['home', 'lead-register', 'rfq'] },
  sales_2:   { pass: 'demo123', email: 'sales2@demo.example',    leadOwner: 'SALES_2', role: 'Sales Engineer 2 (Demo)',pages: ['home', 'lead-register', 'rfq'] },
  marketing: { pass: 'demo123', email: 'marketing@demo.example', leadOwner: 'SALES',   role: 'Marketing (Demo)',       pages: ['home', 'leads', 'lead-register', 'rfq'] },
  manager:   { pass: 'demo123', email: 'manager@demo.example',   leadOwner: 'SALES',   role: 'Sales Manager (Demo)',   pages: ['home', 'leads', 'lead-register', 'rfq', 'sales', 'projects'] },
  projects:  { pass: 'demo123', email: 'projects@demo.example',  leadOwner: '',        role: 'Projects Dept (Demo)',   pages: ['home', 'projects'] },
  services:  { pass: 'demo123', email: 'services@demo.example',  leadOwner: 'SERVICES',role: 'Services & AMC (Demo)',  pages: ['home', 'services'] },
  design:    { pass: 'demo123', email: 'design@demo.example',    leadOwner: '',        role: 'Design Dept (Demo)',     pages: ['home', 'design'] },
  accounts:  { pass: 'demo123', email: 'accounts@demo.example',  leadOwner: '',        role: 'Accounts Dept (Demo)',   pages: ['home', 'accounts'] }
};

const demoSessions = new Map();
function publicUsers() {
  return Object.fromEntries(Object.entries(DEMO_USERS).map(([k, { pass, ...u }]) => [k, u]));
}

// ── IN-MEMORY FICTIONAL DATA (MULTI-MONTH FOR FULL DASHBOARD CHARTS) ────
const DEMO_LEADS = [
  // ── FY 2026-2027 (Apr–Dec 2026) — Sales Pipeline ──
  { id: 'D_101', Sr: 101, FY: '2026-2027', Date: '2026-04-06', 'Company Name': 'APEX HEAVY ENGINEERING', 'Contact Person': 'Aarav Mehta', Phone: '9000000101', Email: 'aarav@apex-demo.example', Location: 'Pune', State: 'Maharashtra', 'Product Type': 'Single Girder EOT (SGEOT)', 'Capacity / Specs': '10T | Span 18m | HOL 9m', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'WIN', 'Quotation No': '601-DEMO-APEX-SGEOT-10T', 'Quotation Shared Value': 2450000, 'Expected Order Value': 2450000, 'Order Value': 2450000, 'PO Date': '2026-04-22', Remarks: 'Demo PO confirmed' },
  { id: 'D_102', Sr: 102, FY: '2026-2027', Date: '2026-04-14', 'Company Name': 'MERIDIAN FORGE LTD', 'Contact Person': 'Arjun Nair', Phone: '9000000102', Email: 'arjun@meridian-demo.example', Location: 'Aurangabad', State: 'Maharashtra', 'Product Type': 'Jib Crane', 'Capacity / Specs': '2T | 4.5m Arm | 270 deg', 'Lead Owner': 'SALES_1', 'Lead Source': 'IndiaMART', 'Inquiry Status': 'WIN', 'Quotation No': '602-DEMO-MERIDIAN-JIB-2T', 'Quotation Shared Value': 520000, 'Expected Order Value': 520000, 'Order Value': 520000, 'PO Date': '2026-04-28' },
  { id: 'D_103', Sr: 103, FY: '2026-2027', Date: '2026-05-05', 'Company Name': 'VANGUARD STEELWORKS', 'Contact Person': 'Rohan Kulkarni', Phone: '9000000103', Email: 'rohan@vanguard-demo.example', Location: 'Chennai', State: 'Tamil Nadu', 'Product Type': 'Double Girder EOT (DGEOT)', 'Capacity / Specs': '20T | Span 20m | HOL 10m', 'Lead Owner': 'SALES_2', 'Lead Source': 'Reference', 'Inquiry Status': 'WIN', 'Quotation No': '603-DEMO-VANGUARD-DGEOT-20T', 'Quotation Shared Value': 5400000, 'Expected Order Value': 5400000, 'Order Value': 5400000, 'PO Date': '2026-05-24' },
  { id: 'D_104', Sr: 104, FY: '2026-2027', Date: '2026-05-12', 'Company Name': 'ORION INFRASTRUCTURE', 'Contact Person': 'Priya Nair', Phone: '9000000104', Email: 'priya@orion-demo.example', Location: 'Hyderabad', State: 'Telangana', 'Product Type': 'Electric Chain Hoist', 'Capacity / Specs': '3T | 8m HOL | Power Trolley', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'TradeIndia', 'Inquiry Status': 'LOST', 'Quotation No': '604-DEMO-ORION-ECH-3T', 'Quotation Shared Value': 310000, 'Expected Order Value': 310000, 'Order Value': 0, 'Order Loss Analysis': 'Budget constraint' },
  { id: 'D_105', Sr: 105, FY: '2026-2027', Date: '2026-05-19', 'Company Name': 'COBALT MANUFACTURING', 'Contact Person': 'Vikram Joshi', Phone: '9000000105', Email: 'vikram@cobalt-demo.example', Location: 'Ahmedabad', State: 'Gujarat', 'Product Type': 'LCS Crane', 'Capacity / Specs': '1T | 12m x 8m Grid', 'Lead Owner': 'SALES_1', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'QUOTATION SHARED', 'Quotation No': '605-DEMO-COBALT-LCS-1T', 'Quotation Shared Value': 985000, 'Expected Order Value': 985000, 'Order Value': 0 },
  { id: 'D_106', Sr: 106, FY: '2026-2027', Date: '2026-06-03', 'Company Name': 'CRESTLINE METALS', 'Contact Person': 'Meera Iyer', Phone: '9000000106', Email: 'meera@crestline-demo.example', Location: 'Nashik', State: 'Maharashtra', 'Product Type': 'Gantry / Goliath Crane', 'Capacity / Specs': '10T | Span 16m | Outdoor', 'Lead Owner': 'SALES_2', 'Lead Source': 'Direct', 'Inquiry Status': 'WIN', 'Quotation No': '606-DEMO-CRESTLINE-GANTRY-10T', 'Quotation Shared Value': 3650000, 'Expected Order Value': 3650000, 'Order Value': 3650000, 'PO Date': '2026-06-21' },
  { id: 'D_107', Sr: 107, FY: '2026-2027', Date: '2026-06-11', 'Company Name': 'STERLING FABRICATION', 'Contact Person': 'Kabir Shah', Phone: '9000000107', Email: 'kabir@sterling-demo.example', Location: 'Vadodara', State: 'Gujarat', 'Product Type': 'Single Girder EOT (SGEOT)', 'Capacity / Specs': '5T | Span 14m | HOL 8m', 'Lead Owner': 'SALES_1', 'Lead Source': 'IndiaMART', 'Inquiry Status': 'LOST', 'Quotation No': '607-DEMO-STERLING-SGEOT-5T', 'Quotation Shared Value': 1420000, 'Expected Order Value': 1420000, 'Order Value': 0, 'Order Loss Analysis': 'Competitor lower price' },
  { id: 'D_108', Sr: 108, FY: '2026-2027', Date: '2026-06-25', 'Company Name': 'HARBOR LOGISTICS HUB', 'Contact Person': 'Dev Patel', Phone: '9000000108', Email: 'dev@harbor-demo.example', Location: 'Surat', State: 'Gujarat', 'Product Type': 'Electric Wire Rope Hoist', 'Capacity / Specs': '5T | 12m HOL | Monorail', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'QUOTATION SHARED', 'Quotation No': '608-DEMO-HARBOR-WRH-5T', 'Quotation Shared Value': 780000, 'Expected Order Value': 780000, 'Order Value': 0 },
  { id: 'D_109', Sr: 109, FY: '2026-2027', Date: '2026-07-04', 'Company Name': 'SUMMIT PORTS & TERMINALS', 'Contact Person': 'Karan Verma', Phone: '9000000109', Email: 'karan@summit-demo.example', Location: 'Mumbai', State: 'Maharashtra', 'Product Type': 'Double Girder EOT (DGEOT)', 'Capacity / Specs': '15T | Span 20m | HOL 10m', 'Lead Owner': 'SALES_2', 'Lead Source': 'Reference', 'Inquiry Status': 'WIN', 'Quotation No': '609-DEMO-SUMMIT-DGEOT-15T', 'Quotation Shared Value': 4600000, 'Expected Order Value': 4600000, 'Order Value': 4600000, 'PO Date': '2026-07-23' },
  { id: 'D_110', Sr: 110, FY: '2026-2027', Date: '2026-07-15', 'Company Name': 'NORTHSTAR AUTOMOTIVE', 'Contact Person': 'Sneha Kulkarni', Phone: '9000000110', Email: 'sneha@northstar-demo.example', Location: 'Pune', State: 'Maharashtra', 'Product Type': 'LCS Crane', 'Capacity / Specs': '1T | 18m x 6m Assembly Line', 'Lead Owner': 'SALES_1', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'WIN', 'Quotation No': '610-DEMO-NORTHSTAR-LCS-1T', 'Quotation Shared Value': 1350000, 'Expected Order Value': 1350000, 'Order Value': 1350000, 'PO Date': '2026-07-29' },
  { id: 'D_111', Sr: 111, FY: '2026-2027', Date: '2026-07-22', 'Company Name': 'DELTA TOOLING SYSTEMS', 'Contact Person': 'Nikhil Rao', Phone: '9000000111', Email: 'nikhil@delta-demo.example', Location: 'Noida', State: 'Uttar Pradesh', 'Product Type': 'Jib Crane', 'Capacity / Specs': '3T | 5m Arm | Pillar Mounted', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'TradeIndia', 'Inquiry Status': 'FOLLOW UP', 'Quotation No': '611-DEMO-DELTA-JIB-3T', 'Quotation Shared Value': 690000, 'Expected Order Value': 690000, 'Order Value': 0, 'Next Follow Up': '2026-12-26' },
  { id: 'D_112', Sr: 112, FY: '2026-2027', Date: '2026-08-06', 'Company Name': 'AURORA CASTINGS', 'Contact Person': 'Ritu Sharma', Phone: '9000000112', Email: 'ritu@aurora-demo.example', Location: 'Jaipur', State: 'Rajasthan', 'Product Type': 'Single Girder EOT (SGEOT)', 'Capacity / Specs': '7.5T | Span 16m | HOL 8m', 'Lead Owner': 'SALES_1', 'Lead Source': 'IndiaMART', 'Inquiry Status': 'WIN', 'Quotation No': '612-DEMO-AURORA-SGEOT-7.5T', 'Quotation Shared Value': 1920000, 'Expected Order Value': 1920000, 'Order Value': 1920000, 'PO Date': '2026-08-25' },
  { id: 'D_113', Sr: 113, FY: '2026-2027', Date: '2026-08-14', 'Company Name': 'TITANIUM METALLURGICAL', 'Contact Person': 'Sanjay Deshmukh', Phone: '9000000113', Email: 'sanjay@titanium-demo.example', Location: 'Nagpur', State: 'Maharashtra', 'Product Type': 'Gantry / Goliath Crane', 'Capacity / Specs': '20T | Span 24m | Yard Duty', 'Lead Owner': 'SALES_2', 'Lead Source': 'Direct', 'Inquiry Status': 'PO EXPECTED', 'Quotation No': '613-DEMO-TITANIUM-GANTRY-20T', 'Quotation Shared Value': 5950000, 'Expected Order Value': 5950000, 'Order Value': 0, 'Next Follow Up': '2026-12-28' },
  { id: 'D_114', Sr: 114, FY: '2026-2027', Date: '2026-08-27', 'Company Name': 'VECTOR PRECISION PARTS', 'Contact Person': 'Ananya Joshi', Phone: '9000000114', Email: 'ananya@vector-demo.example', Location: 'Coimbatore', State: 'Tamil Nadu', 'Product Type': 'Electric Chain Hoist', 'Capacity / Specs': '1T | 6m HOL | Push Trolley', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'QUOTATION SHARED', 'Quotation No': '614-DEMO-VECTOR-ECH-1T', 'Quotation Shared Value': 185000, 'Expected Order Value': 185000, 'Order Value': 0 },
  { id: 'D_115', Sr: 115, FY: '2026-2027', Date: '2026-09-05', 'Company Name': 'ZENITH LOGISTICS LTD', 'Contact Person': 'Neha Rao', Phone: '9000000115', Email: 'neha@zenith-demo.example', Location: 'Bengaluru', State: 'Karnataka', 'Product Type': 'Single Girder EOT (SGEOT)', 'Capacity / Specs': '10T | Span 15m | HOL 8m', 'Lead Owner': 'SALES_1', 'Lead Source': 'Reference', 'Inquiry Status': 'WIN', 'Quotation No': '615-DEMO-ZENITH-SGEOT-10T', 'Quotation Shared Value': 2180000, 'Expected Order Value': 2180000, 'Order Value': 2180000, 'PO Date': '2026-09-19' },
  { id: 'D_116', Sr: 116, FY: '2026-2027', Date: '2026-09-13', 'Company Name': 'NOVA ENERGY CORP', 'Contact Person': 'Sameer Gupta', Phone: '9000000116', Email: 'sameer@nova-demo.example', Location: 'Gurugram', State: 'Delhi NCR', 'Product Type': 'Double Girder EOT (DGEOT)', 'Capacity / Specs': '30T | Span 24m | Auxiliary 5T', 'Lead Owner': 'SALES_2', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'QUOTATION SHARED', 'Quotation No': '616-DEMO-NOVA-DGEOT-30T', 'Quotation Shared Value': 8400000, 'Expected Order Value': 8400000, 'Order Value': 0 },
  { id: 'D_117', Sr: 117, FY: '2026-2027', Date: '2026-09-21', 'Company Name': 'PULSE AUTOMATIONS', 'Contact Person': 'Divya Menon', Phone: '9000000117', Email: 'divya@pulse-demo.example', Location: 'Chennai', State: 'Tamil Nadu', 'Product Type': 'LCS Crane', 'Capacity / Specs': '0.5T | 10m x 6m Workstation', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'IndiaMART', 'Inquiry Status': 'LOST', 'Quotation No': '617-DEMO-PULSE-LCS-0.5T', 'Quotation Shared Value': 640000, 'Expected Order Value': 640000, 'Order Value': 0, 'Order Loss Analysis': 'Project deferred' },
  { id: 'D_118', Sr: 118, FY: '2026-2027', Date: '2026-10-08', 'Company Name': 'APEX HEAVY ENGINEERING', 'Contact Person': 'Aarav Mehta', Phone: '9000000118', Email: 'aarav@apex-demo.example', Location: 'Pune', State: 'Maharashtra', 'Product Type': 'Single Girder EOT (SGEOT)', 'Capacity / Specs': '10T x 2 Nos | Span 18m', 'Lead Owner': 'SALES_1', 'Lead Source': 'Reference', 'Inquiry Status': 'WIN', 'Quotation No': '618-DEMO-APEX-SGEOT-10T', 'Quotation Shared Value': 4900000, 'Expected Order Value': 4900000, 'Order Value': 4900000, 'PO Date': '2026-10-22' },
  { id: 'D_119', Sr: 119, FY: '2026-2027', Date: '2026-10-16', 'Company Name': 'HORIZON INFRA PROJECTS', 'Contact Person': 'Vivek Bansal', Phone: '9000000119', Email: 'vivek@horizon-demo.example', Location: 'Ahmedabad', State: 'Gujarat', 'Product Type': 'Gantry / Goliath Crane', 'Capacity / Specs': '15T | Span 20m | Outdoor', 'Lead Owner': 'SALES_2', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'PO EXPECTED', 'Quotation No': '619-DEMO-HORIZON-GANTRY-15T', 'Quotation Shared Value': 4200000, 'Expected Order Value': 4200000, 'Order Value': 0, 'Next Follow Up': '2026-12-27' },
  { id: 'D_120', Sr: 120, FY: '2026-2027', Date: '2026-10-24', 'Company Name': 'KINETIC DRIVES LTD', 'Contact Person': 'Pooja Verma', Phone: '9000000120', Email: 'pooja@kinetic-demo.example', Location: 'Bengaluru', State: 'Karnataka', 'Product Type': 'Jib Crane', 'Capacity / Specs': '1T | 4m Arm | Motorized Slew', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'TradeIndia', 'Inquiry Status': 'FOLLOW UP', 'Quotation No': '620-DEMO-KINETIC-JIB-1T', 'Quotation Shared Value': 395000, 'Expected Order Value': 395000, 'Order Value': 0, 'Next Follow Up': '2026-12-29' },
  { id: 'D_121', Sr: 121, FY: '2026-2027', Date: '2026-11-04', 'Company Name': 'MATRIX INDUSTRIALS', 'Contact Person': 'Harshil Patel', Phone: '9000000121', Email: 'harshil@matrix-demo.example', Location: 'Rajkot', State: 'Gujarat', 'Product Type': 'Electric Wire Rope Hoist', 'Capacity / Specs': '10T | 12m HOL | Micro Speed', 'Lead Owner': 'SALES_1', 'Lead Source': 'IndiaMART', 'Inquiry Status': 'QUOTATION SHARED', 'Quotation No': '621-DEMO-MATRIX-WRH-10T', 'Quotation Shared Value': 1120000, 'Expected Order Value': 1120000, 'Order Value': 0 },
  { id: 'D_122', Sr: 122, FY: '2026-2027', Date: '2026-11-11', 'Company Name': 'VERTEX FABRICATORS', 'Contact Person': 'Siddharth Jain', Phone: '9000000122', Email: 'siddharth@vertex-demo.example', Location: 'Indore', State: 'Maharashtra', 'Product Type': 'Single Girder EOT (SGEOT)', 'Capacity / Specs': '5T | Span 12m | HOL 7m', 'Lead Owner': 'SALES_2', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'QUOTATION REQ.', 'Quotation No': '', 'Quotation Shared Value': 0, 'Expected Order Value': 1350000, 'Order Value': 0 },
  { id: 'D_123', Sr: 123, FY: '2026-2027', Date: '2026-11-18', 'Company Name': 'OLYMPUS STEEL CORP', 'Contact Person': 'Gaurav Malhotra', Phone: '9000000123', Email: 'gaurav@olympus-demo.example', Location: 'Jaipur', State: 'Rajasthan', 'Product Type': 'Double Girder EOT (DGEOT)', 'Capacity / Specs': '20T | Span 22m | HOL 11m', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'Direct', 'Inquiry Status': 'CONTACTED', 'Quotation No': '', 'Quotation Shared Value': 0, 'Expected Order Value': 5200000, 'Order Value': 0 },
  { id: 'D_124', Sr: 124, FY: '2026-2027', Date: '2026-12-03', 'Company Name': 'ZENITH LOGISTICS LTD', 'Contact Person': 'Neha Rao', Phone: '9000000124', Email: 'neha@zenith-demo.example', Location: 'Bengaluru', State: 'Karnataka', 'Product Type': 'Double Girder EOT (DGEOT)', 'Capacity / Specs': '25T | Span 22m | HOL 12m', 'Lead Owner': 'SALES_1', 'Lead Source': 'Reference', 'Inquiry Status': 'WIN', 'Quotation No': '624-DEMO-ZENITH-DGEOT-25T', 'Quotation Shared Value': 6850000, 'Expected Order Value': 6850000, 'Order Value': 6850000, 'PO Date': '2026-12-05', Remarks: 'PO Confirmed' },
  { id: 'D_125', Sr: 125, FY: '2026-2027', Date: '2026-12-05', 'Company Name': 'ORION INFRASTRUCTURE', 'Contact Person': 'Priya Nair', Phone: '9000000125', Email: 'priya@orion-demo.example', Location: 'Hyderabad', State: 'Telangana', 'Product Type': 'Jib Crane', 'Capacity / Specs': '2T | 5m Arm | 360 deg', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'QUOTATION REQ.', 'Remarks': 'Urgent bay installation' },
  { id: 'D_126', Sr: 126, FY: '2026-2027', Date: '2026-12-07', 'Company Name': 'SUMMIT PORTS & TERMINALS', 'Contact Person': 'Karan Verma', Phone: '9000000126', Email: 'karan@summit-demo.example', Location: 'Mumbai', State: 'Maharashtra', 'Product Type': 'Electric Chain Hoist', 'Capacity / Specs': '1T | 6m HOL | Power Trolley', 'Lead Owner': 'SALES_2', 'Lead Source': 'Direct', 'Inquiry Status': 'LOST', 'Order Loss Analysis': 'Delivery timeline mismatch', Remarks: 'Client needed 1-week ex-stock' },
  { id: 'D_127', Sr: 127, FY: '2026-2027', Date: '2026-12-09', 'Company Name': 'STRATOS ENGINEERING', 'Contact Person': 'Manish Tiwari', Phone: '9000000127', Email: 'manish@stratos-demo.example', Location: 'Pune', State: 'Maharashtra', 'Product Type': 'LCS Crane', 'Capacity / Specs': '1T | 14m x 8m Overhead Grid', 'Lead Owner': 'SALES_1', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'NEW', Remarks: 'Awaiting layout sketch' },
  { id: 'D_128', Sr: 128, FY: '2026-2027', Date: '2026-12-11', 'Company Name': 'BEACON MANUFACTURING', 'Contact Person': 'Kavita Iyer', Phone: '9000000128', Email: 'kavita@beacon-demo.example', Location: 'Hyderabad', State: 'Telangana', 'Product Type': 'Single Girder EOT (SGEOT)', 'Capacity / Specs': '5T | Span 16m | HOL 8m', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'IndiaMART', 'Inquiry Status': 'CONTACTED', Remarks: 'Technical call scheduled' },

  // ── FY 2026-2027 — Service Pipeline (AMC / Installation / Health Checkup / Spares) ──
  { id: 'D_201', Sr: 201, FY: '2026-2027', Date: '2026-04-18', 'Company Name': 'VANGUARD STEELWORKS', 'Contact Person': 'Rohan Kulkarni', Phone: '9000000201', Email: 'rohan@vanguard-demo.example', Location: 'Chennai', State: 'Tamil Nadu', 'Product Type': 'Service', 'Capacity / Specs': 'AMC — Annual Maintenance Contract for 4x EOT Cranes', 'Lead Owner': 'SERVICES', 'Lead Source': 'Service RFQ', 'Inquiry Status': 'WIN', 'Quotation No': '301-DEMO-VANGUARD-AMC', 'Quotation Shared Value': 420000, 'Expected Order Value': 420000, 'Order Value': 420000, 'PO Date': '2026-04-29' },
  { id: 'D_202', Sr: 202, FY: '2026-2027', Date: '2026-06-09', 'Company Name': 'APEX HEAVY ENGINEERING', 'Contact Person': 'Aarav Mehta', Phone: '9000000202', Email: 'aarav@apex-demo.example', Location: 'Pune', State: 'Maharashtra', 'Product Type': 'Service', 'Capacity / Specs': 'Installation — Erection & load-test commissioning of 10T SGEOT', 'Lead Owner': 'SERVICES', 'Lead Source': 'Service RFQ', 'Inquiry Status': 'WIN', 'Quotation No': '302-DEMO-APEX-INST', 'Quotation Shared Value': 210000, 'Expected Order Value': 210000, 'Order Value': 210000, 'PO Date': '2026-06-18' },
  { id: 'D_203', Sr: 203, FY: '2026-2027', Date: '2026-07-17', 'Company Name': 'COBALT MANUFACTURING', 'Contact Person': 'Vikram Joshi', Phone: '9000000203', Email: 'vikram@cobalt-demo.example', Location: 'Ahmedabad', State: 'Gujarat', 'Product Type': 'Service', 'Capacity / Specs': 'Spares — Supply of pendant controller, brakes & contactor kit', 'Lead Owner': 'SERVICES', 'Lead Source': 'Service RFQ', 'Inquiry Status': 'WIN', 'Quotation No': '303-DEMO-COBALT-SPARES', 'Quotation Shared Value': 145000, 'Expected Order Value': 145000, 'Order Value': 145000, 'PO Date': '2026-07-25' },
  { id: 'D_204', Sr: 204, FY: '2026-2027', Date: '2026-08-19', 'Company Name': 'DELTA TOOLING SYSTEMS', 'Contact Person': 'Nikhil Rao', Phone: '9000000204', Email: 'nikhil@delta-demo.example', Location: 'Noida', State: 'Uttar Pradesh', 'Product Type': 'Service', 'Capacity / Specs': 'Health Checkup — IS 3177 annual safety audit for 5x Cranes', 'Lead Owner': 'SERVICES', 'Lead Source': 'Service RFQ', 'Inquiry Status': 'QUOTATION SHARED', 'Quotation No': '304-DEMO-DELTA-HC', 'Quotation Shared Value': 125000, 'Expected Order Value': 125000, 'Order Value': 0 },
  { id: 'D_205', Sr: 205, FY: '2026-2027', Date: '2026-10-14', 'Company Name': 'NORTHSTAR AUTOMOTIVE', 'Contact Person': 'Sneha Kulkarni', Phone: '9000000205', Email: 'sneha@northstar-demo.example', Location: 'Pune', State: 'Maharashtra', 'Product Type': 'Service', 'Capacity / Specs': 'AMC — Annual Maintenance Contract for 6x EOT Cranes (5T to 20T)', 'Lead Owner': 'SERVICES', 'Lead Source': 'Service RFQ', 'Inquiry Status': 'QUOTATION SHARED', 'Quotation No': '305-DEMO-NORTHSTAR-AMC', 'Quotation Shared Value': 480000, 'Expected Order Value': 480000, 'Order Value': 0 },
  { id: 'D_206', Sr: 206, FY: '2026-2027', Date: '2026-11-08', 'Company Name': 'MERIDIAN FORGE LTD', 'Contact Person': 'Arjun Nair', Phone: '9000000206', Email: 'arjun@meridian-demo.example', Location: 'Aurangabad', State: 'Maharashtra', 'Product Type': 'Service', 'Capacity / Specs': 'Installation — Electrical wiring & commissioning of 10T SGEOT Crane', 'Lead Owner': 'SERVICES', 'Lead Source': 'Service RFQ', 'Inquiry Status': 'QUOTATION REQ.', 'Quotation No': '', 'Order Value': 0 },
  { id: 'D_207', Sr: 207, FY: '2026-2027', Date: '2026-12-08', 'Company Name': 'CRESTLINE METALS', 'Contact Person': 'Meera Iyer', Phone: '9000000207', Email: 'meera@crestline-demo.example', Location: 'Nashik', State: 'Maharashtra', 'Product Type': 'Service', 'Capacity / Specs': 'Health Checkup — Comprehensive IS 3177 safety & structural audit for 4x Cranes', 'Lead Owner': 'SERVICES', 'Lead Source': 'Service RFQ', 'Inquiry Status': 'WIN', 'Quotation No': '306-DEMO-CRESTLINE-HC', 'Quotation Shared Value': 95000, 'Expected Order Value': 95000, 'Order Value': 95000 },
  { id: 'D_208', Sr: 208, FY: '2026-2027', Date: '2026-12-10', 'Company Name': 'HARBOR LOGISTICS HUB', 'Contact Person': 'Dev Patel', Phone: '9000000208', Email: 'dev@harbor-demo.example', Location: 'Surat', State: 'Gujarat', 'Product Type': 'Service', 'Capacity / Specs': 'Spares — Supply of wire rope drum, brake thruster & pendant controller', 'Lead Owner': 'SERVICES', 'Lead Source': 'Service RFQ', 'Inquiry Status': 'QUOTATION SHARED', 'Quotation No': '307-DEMO-HARBOR-SPARES', 'Quotation Shared Value': 165000, 'Expected Order Value': 165000, 'Order Value': 0 },

  // ── FY 2025-2026 (for Financial Year switcher testing) ──
  { id: 'D_301', Sr: 301, FY: '2025-2026', Date: '2025-07-12', 'Company Name': 'AURORA CASTINGS', 'Contact Person': 'Ritu Sharma', Phone: '9000000301', Email: 'ritu@aurora-demo.example', Location: 'Jaipur', State: 'Rajasthan', 'Product Type': 'Single Girder EOT (SGEOT)', 'Capacity / Specs': '5T | Span 15m | HOL 8m', 'Lead Owner': 'SALES_1', 'Lead Source': 'IndiaMART', 'Inquiry Status': 'WIN', 'Quotation No': '501-DEMO-AURORA-SGEOT-5T', 'Quotation Shared Value': 1680000, 'Expected Order Value': 1680000, 'Order Value': 1680000, 'PO Date': '2025-07-29' },
  { id: 'D_302', Sr: 302, FY: '2025-2026', Date: '2025-09-18', 'Company Name': 'VERTEX FABRICATORS', 'Contact Person': 'Siddharth Jain', Phone: '9000000302', Email: 'siddharth@vertex-demo.example', Location: 'Indore', State: 'Maharashtra', 'Product Type': 'Double Girder EOT (DGEOT)', 'Capacity / Specs': '15T | Span 18m | HOL 9m', 'Lead Owner': 'SALES_2', 'Lead Source': 'Reference', 'Inquiry Status': 'WIN', 'Quotation No': '502-DEMO-VERTEX-DGEOT-15T', 'Quotation Shared Value': 4150000, 'Expected Order Value': 4150000, 'Order Value': 4150000, 'PO Date': '2025-10-03' },
  { id: 'D_303', Sr: 303, FY: '2025-2026', Date: '2025-11-21', 'Company Name': 'NOVA ENERGY CORP', 'Contact Person': 'Sameer Gupta', Phone: '9000000303', Email: 'sameer@nova-demo.example', Location: 'Gurugram', State: 'Delhi NCR', 'Product Type': 'Gantry / Goliath Crane', 'Capacity / Specs': '12T | Span 18m | Yard', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'Website RFQ', 'Inquiry Status': 'WIN', 'Quotation No': '503-DEMO-NOVA-GANTRY-12T', 'Quotation Shared Value': 3450000, 'Expected Order Value': 3450000, 'Order Value': 3450000, 'PO Date': '2025-12-09' },
  { id: 'D_304', Sr: 304, FY: '2025-2026', Date: '2026-01-16', 'Company Name': 'PULSE AUTOMATIONS', 'Contact Person': 'Divya Menon', Phone: '9000000304', Email: 'divya@pulse-demo.example', Location: 'Chennai', State: 'Tamil Nadu', 'Product Type': 'LCS Crane', 'Capacity / Specs': '1T | 10m x 8m Grid', 'Lead Owner': 'SALES_1', 'Lead Source': 'TradeIndia', 'Inquiry Status': 'LOST', 'Quotation No': '504-DEMO-PULSE-LCS-1T', 'Quotation Shared Value': 880000, 'Expected Order Value': 880000, 'Order Value': 0, 'Order Loss Analysis': 'Budget constraint' },
  { id: 'D_305', Sr: 305, FY: '2025-2026', Date: '2026-02-11', 'Company Name': 'KINETIC DRIVES LTD', 'Contact Person': 'Pooja Verma', Phone: '9000000305', Email: 'pooja@kinetic-demo.example', Location: 'Bengaluru', State: 'Karnataka', 'Product Type': 'Jib Crane', 'Capacity / Specs': '2T | 4.5m Arm', 'Lead Owner': 'SALES TEAM', 'Lead Source': 'Direct', 'Inquiry Status': 'WIN', 'Quotation No': '505-DEMO-KINETIC-JIB-2T', 'Quotation Shared Value': 495000, 'Expected Order Value': 495000, 'Order Value': 495000, 'PO Date': '2026-02-26' }
];

const DEMO_RFQS = DEMO_LEADS.map((l, idx) => ({
  'Sr no': idx + 1,
  id: l.id,
  Date: l.Date,
  'Company Name': l['Company Name'],
  Location: l.Location,
  State: l.State,
  'Product Type': l['Product Type'],
  'Capacity / Specs': l['Capacity / Specs'],
  Phone: l.Phone,
  Email: l.Email,
  'Inquiry Status': l['Inquiry Status'],
  'Contact Person': l['Contact Person'],
  'Lead Source': l['Lead Source'],
  'Lead Owner': l['Lead Owner'],
  Remarks: l.Remarks || ''
}));

const DEMO_INCOMING_RFQS = [
  {
    id: 'RFQ-DEMO-1',
    Sr: 104,
    Date: '2026-12-05',
    'Company Name': 'ORION INFRASTRUCTURE',
    'Contact Person': 'Priya Nair',
    Phone: '9000000104',
    Email: 'priya@orion-demo.example',
    Location: 'Hyderabad',
    State: 'Telangana',
    'Product Type': 'Jib Crane',
    'Capacity / Specs': '2T | 5m Arm | Motorized Slew',
    'Lead Owner': 'SALES TEAM',
    'Lead Source': 'Website RFQ',
    'Inquiry Status': 'QUOTATION REQ.',
    sharedBy: 'SALES TEAM',
    status: 'PENDING',
    createdAt: '2026-12-05T10:15:00.000Z'
  }
];

const DEMO_SALES_DOCS = [
  // ── Fictional POs across Apr–Dec 2026 ──
  { id: 'D_PO_1', docType: 'PO', entity: 'MCE', date: '2026-04-22', docNo: 'DEMO-PO-26-001', customer: 'APEX HEAVY ENGINEERING', product: '10T Single Girder EOT Crane (18m Span)', qty: 1, basicValue: 2450000, gstValue: 441000, grossValue: 2891000, poStatus: 'CLOSED', billedBasic: 2450000, pendingBasic: 0, billedGross: 2891000, pendingGross: 0, matchedInvCount: 1, quoteRef: '601-DEMO-APEX-SGEOT-10T', remarks: 'Delivered & billed in full' },
  { id: 'D_PO_2', docType: 'PO', entity: 'MA', date: '2026-04-28', docNo: 'DEMO-PO-26-002', customer: 'MERIDIAN FORGE LTD', product: '2T Pillar Mounted Jib Crane (4.5m Arm)', qty: 1, basicValue: 520000, gstValue: 93600, grossValue: 613600, poStatus: 'CLOSED', billedBasic: 520000, pendingBasic: 0, billedGross: 613600, pendingGross: 0, matchedInvCount: 1, quoteRef: '602-DEMO-MERIDIAN-JIB-2T' },
  { id: 'D_PO_3', docType: 'PO', entity: 'MCE', date: '2026-05-24', docNo: 'DEMO-PO-26-003', customer: 'VANGUARD STEELWORKS', product: '20T Double Girder EOT Crane (20m Span)', qty: 1, basicValue: 5400000, gstValue: 972000, grossValue: 6372000, poStatus: 'CLOSED', billedBasic: 5400000, pendingBasic: 0, billedGross: 6372000, pendingGross: 0, matchedInvCount: 2, quoteRef: '603-DEMO-VANGUARD-DGEOT-20T' },
  { id: 'D_PO_4', docType: 'PO', entity: 'MCE', date: '2026-06-21', docNo: 'DEMO-PO-26-004', customer: 'CRESTLINE METALS', product: '10T Outdoor Gantry Crane (16m Span)', qty: 1, basicValue: 3650000, gstValue: 657000, grossValue: 4307000, poStatus: 'PARTIALLY CLOSED', billedBasic: 2190000, pendingBasic: 1460000, billedGross: 2584200, pendingGross: 1722800, matchedInvCount: 1, quoteRef: '606-DEMO-CRESTLINE-GANTRY-10T', remarks: '60% milestone invoiced' },
  { id: 'D_PO_5', docType: 'PO', entity: 'MCE', date: '2026-07-23', docNo: 'DEMO-PO-26-005', customer: 'SUMMIT PORTS & TERMINALS', product: '15T Double Girder EOT Crane (20m Span)', qty: 1, basicValue: 4600000, gstValue: 828000, grossValue: 5428000, poStatus: 'PARTIALLY CLOSED', billedBasic: 2760000, pendingBasic: 1840000, billedGross: 3256800, pendingGross: 2171200, matchedInvCount: 1, quoteRef: '609-DEMO-SUMMIT-DGEOT-15T', remarks: 'Dispatch balance pending' },
  { id: 'D_PO_6', docType: 'PO', entity: 'MA', date: '2026-07-29', docNo: 'DEMO-PO-26-006', customer: 'NORTHSTAR AUTOMOTIVE', product: '1T LCS Workstation Crane System', qty: 1, basicValue: 1350000, gstValue: 243000, grossValue: 1593000, poStatus: 'CLOSED', billedBasic: 1350000, pendingBasic: 0, billedGross: 1593000, pendingGross: 0, matchedInvCount: 1, quoteRef: '610-DEMO-NORTHSTAR-LCS-1T' },
  { id: 'D_PO_7', docType: 'PO', entity: 'MCE', date: '2026-08-25', docNo: 'DEMO-PO-26-007', customer: 'AURORA CASTINGS', product: '7.5T Single Girder EOT Crane (16m Span)', qty: 1, basicValue: 1920000, gstValue: 345600, grossValue: 2265600, poStatus: 'OPEN', billedBasic: 0, pendingBasic: 1920000, billedGross: 0, pendingGross: 2265600, matchedInvCount: 0, quoteRef: '612-DEMO-AURORA-SGEOT-7.5T' },
  { id: 'D_PO_8', docType: 'PO', entity: 'MCE', date: '2026-09-19', docNo: 'DEMO-PO-26-008', customer: 'ZENITH LOGISTICS LTD', product: '10T Single Girder EOT Crane (15m Span)', qty: 1, basicValue: 2180000, gstValue: 392400, grossValue: 2572400, poStatus: 'PARTIALLY CLOSED', billedBasic: 1090000, pendingBasic: 1090000, billedGross: 1286200, pendingGross: 1286200, matchedInvCount: 1, quoteRef: '615-DEMO-ZENITH-SGEOT-10T' },
  { id: 'D_PO_9', docType: 'PO', entity: 'MCE', date: '2026-10-22', docNo: 'DEMO-PO-26-009', customer: 'APEX HEAVY ENGINEERING', product: '2x 10T Single Girder EOT Cranes', qty: 2, basicValue: 4900000, gstValue: 882000, grossValue: 5782000, poStatus: 'OPEN', billedBasic: 0, pendingBasic: 4900000, billedGross: 0, pendingGross: 5782000, matchedInvCount: 0, quoteRef: '618-DEMO-APEX-SGEOT-10T', remarks: 'GA drawing under fabrication' },
  { id: 'D_PO_10', docType: 'PO', entity: 'MCE', date: '2026-12-05', docNo: 'DEMO-PO-26-010', customer: 'ZENITH LOGISTICS LTD', product: '25T Double Girder EOT Crane (22m Span)', qty: 1, basicValue: 6850000, gstValue: 1233000, grossValue: 8083000, poStatus: 'PARTIALLY CLOSED', billedBasic: 4110000, pendingBasic: 2740000, billedGross: 4849800, pendingGross: 3233200, matchedInvCount: 1, quoteRef: '624-DEMO-ZENITH-DGEOT-25T', remarks: '60% dispatch milestone billed' },

  // ── Fictional Invoices across Apr–Dec 2026 ──
  { id: 'D_INV_1', docType: 'INVOICE', entity: 'MCE', date: '2026-05-14', docNo: 'DEMO-INV-26-001', poRef: 'DEMO-PO-26-001', customer: 'APEX HEAVY ENGINEERING', product: '10T Single Girder EOT Crane', qty: 1, basicValue: 2450000, gstValue: 441000, grossValue: 2891000, invoiceStatus: 'DONE', poStatus: 'CLOSED' },
  { id: 'D_INV_2', docType: 'INVOICE', entity: 'MA', date: '2026-05-26', docNo: 'DEMO-INV-26-002', poRef: 'DEMO-PO-26-002', customer: 'MERIDIAN FORGE LTD', product: '2T Jib Crane', qty: 1, basicValue: 520000, gstValue: 93600, grossValue: 613600, invoiceStatus: 'DONE', poStatus: 'CLOSED' },
  { id: 'D_INV_3', docType: 'INVOICE', entity: 'MCE', date: '2026-06-28', docNo: 'DEMO-INV-26-003', poRef: 'DEMO-PO-26-003', customer: 'VANGUARD STEELWORKS', product: '20T DGEOT Crane — Stage 1', qty: 1, basicValue: 3240000, gstValue: 583200, grossValue: 3823200, invoiceStatus: 'DONE', poStatus: 'PARTIALLY CLOSED' },
  { id: 'D_INV_4', docType: 'INVOICE', entity: 'MCE', date: '2026-07-18', docNo: 'DEMO-INV-26-004', poRef: 'DEMO-PO-26-003', customer: 'VANGUARD STEELWORKS', product: '20T DGEOT Crane — Final Supply', qty: 1, basicValue: 2160000, gstValue: 388800, grossValue: 2548800, invoiceStatus: 'DONE', poStatus: 'CLOSED' },
  { id: 'D_INV_5', docType: 'INVOICE', entity: 'MCE', date: '2026-08-12', docNo: 'DEMO-INV-26-005', poRef: 'DEMO-PO-26-004', customer: 'CRESTLINE METALS', product: '10T Outdoor Gantry Crane — Advance', qty: 1, basicValue: 2190000, gstValue: 394200, grossValue: 2584200, invoiceStatus: 'DONE', poStatus: 'PARTIALLY CLOSED' },
  { id: 'D_INV_6', docType: 'INVOICE', entity: 'MCE', date: '2026-09-14', docNo: 'DEMO-INV-26-006', poRef: 'DEMO-PO-26-005', customer: 'SUMMIT PORTS & TERMINALS', product: '15T DGEOT Crane — Stage 1', qty: 1, basicValue: 2760000, gstValue: 496800, grossValue: 3256800, invoiceStatus: 'DONE', poStatus: 'PARTIALLY CLOSED' },
  { id: 'D_INV_7', docType: 'INVOICE', entity: 'MA', date: '2026-09-25', docNo: 'DEMO-INV-26-007', poRef: 'DEMO-PO-26-006', customer: 'NORTHSTAR AUTOMOTIVE', product: '1T LCS Workstation System', qty: 1, basicValue: 1350000, gstValue: 243000, grossValue: 1593000, invoiceStatus: 'DONE', poStatus: 'CLOSED' },
  { id: 'D_INV_8', docType: 'INVOICE', entity: 'MCE', date: '2026-10-28', docNo: 'DEMO-INV-26-008', poRef: 'DEMO-PO-26-008', customer: 'ZENITH LOGISTICS LTD', product: '10T SGEOT Crane — Part Bill', qty: 1, basicValue: 1090000, gstValue: 196200, grossValue: 1286200, invoiceStatus: 'DONE', poStatus: 'PARTIALLY CLOSED' },
  { id: 'D_INV_9', docType: 'INVOICE', entity: 'MCE', date: '2026-11-19', docNo: 'DEMO-EXP-26-009', poRef: 'DEMO-EXP-PO-01', customer: 'GLOBAL PORTS DEMO LLC', product: 'Support Structure Design & Inspection', qty: 1, currency: 'USD', exchangeRate: 84.5, sourceBasicValue: 12000, sourceGrossValue: 12000, basicValue: 1014000, gstValue: 0, grossValue: 1014000, invoiceStatus: 'PENDING', remarks: 'INTERNATIONAL Export Invoice (Demo)' },
  { id: 'D_INV_10', docType: 'INVOICE', entity: 'MCE', date: '2026-12-06', docNo: 'DEMO-INV-26-010', poRef: 'DEMO-PO-26-010', customer: 'ZENITH LOGISTICS LTD', product: '25T DGEOT Crane — Stage 1 Supply', qty: 1, basicValue: 4110000, gstValue: 739800, grossValue: 4849800, invoiceStatus: 'DONE', poStatus: 'PARTIALLY CLOSED' }
];

const DEMO_PROJECTS = [
  {
    id: 'P-001', poDocId: 'D_PO_10', poNo: 'DEMO-PO-26-010', poDate: '2026-12-05',
    quoteRef: '624-DEMO-ZENITH-DGEOT-25T',
    projectName: '25T Double Girder EOT Crane (22m Span)',
    clientName: 'ZENITH LOGISTICS LTD',
    productType: 'Double Girder EOT (DGEOT)',
    assignedTeam: 'Heavy Crane Execution Team', assignedBy: 'Sales Team', source: 'Sales PO',
    startDate: '2026-12-05', expectedDelivery: '2027-01-30', expectedDeliverySource: 'AUTO',
    status: 'IN_PRODUCTION', priority: 'HIGH', progress: 60, projectValueInr: 6850000,
    activities: [
      { id: 'P-001-ACT-1', stage: 'Handover', title: 'PO Review & Kickoff Handover', owner: 'Project Lead', dueDate: '2026-12-06', status: 'Done' },
      { id: 'P-001-ACT-2', stage: 'Design', title: 'GA Drawing & Structural Design', owner: 'Design Team', dueDate: '2026-12-10', status: 'Done' },
      { id: 'P-001-ACT-3', stage: 'Procurement', title: 'Steel, Hoist, Motors & Panels', owner: 'Purchase', dueDate: '2026-12-20', status: 'In Progress' },
      { id: 'P-001-ACT-4', stage: 'Fabrication', title: 'Box Girder Welding', owner: 'Shop Floor', dueDate: '2027-01-05', status: 'Pending' }
    ]
  },
  {
    id: 'P-002', poDocId: 'D_PO_9', poNo: 'DEMO-PO-26-009', poDate: '2026-10-22',
    quoteRef: '618-DEMO-APEX-SGEOT-10T',
    projectName: '2x 10T Single Girder EOT Cranes',
    clientName: 'APEX HEAVY ENGINEERING',
    productType: 'Single Girder EOT (SGEOT)',
    assignedTeam: 'EOT Assembly Team', assignedBy: 'Sales Team', source: 'Sales PO',
    startDate: '2026-10-22', expectedDelivery: '2027-01-13', expectedDeliverySource: 'AUTO',
    status: 'IN_DESIGN', priority: 'NORMAL', progress: 40, projectValueInr: 4900000,
    activities: [
      { id: 'P-002-ACT-1', stage: 'Handover', title: 'PO Review & Kickoff Handover', owner: 'Project Lead', dueDate: '2026-10-24', status: 'Done' },
      { id: 'P-002-ACT-2', stage: 'Design', title: 'GA Drawing Approval', owner: 'Design Team', dueDate: '2026-11-10', status: 'In Progress' }
    ]
  },
  {
    id: 'P-003', poDocId: 'D_PO_7', poNo: 'DEMO-PO-26-007', poDate: '2026-08-25',
    quoteRef: '612-DEMO-AURORA-SGEOT-7.5T',
    projectName: '7.5T Single Girder EOT Crane (16m Span)',
    clientName: 'AURORA CASTINGS',
    productType: 'Single Girder EOT (SGEOT)',
    assignedTeam: 'EOT Assembly Team', assignedBy: 'Sales Team', source: 'Sales PO',
    startDate: '2026-08-25', expectedDelivery: '2026-11-28', expectedDeliverySource: 'MANUAL',
    status: 'DELAYED', priority: 'URGENT', progress: 75, projectValueInr: 1920000,
    activities: [
      { id: 'P-003-ACT-1', stage: 'Fabrication', title: 'End-Carriage Assembly', owner: 'Shop Floor', dueDate: '2026-11-15', status: 'Done' },
      { id: 'P-003-ACT-2', stage: 'QC', title: 'Final Load & Deflection Test', owner: 'QC Team', dueDate: '2026-12-23', status: 'In Progress' }
    ]
  },
  {
    id: 'P-004', poDocId: 'D_PO_8', poNo: 'DEMO-PO-26-008', poDate: '2026-09-19',
    quoteRef: '615-DEMO-ZENITH-SGEOT-10T',
    projectName: '10T Single Girder EOT Crane (15m Span)',
    clientName: 'ZENITH LOGISTICS LTD',
    productType: 'Single Girder EOT (SGEOT)',
    assignedTeam: 'EOT Assembly Team', assignedBy: 'Sales Team', source: 'Sales PO',
    startDate: '2026-09-19', expectedDelivery: '2026-12-29', expectedDeliverySource: 'AUTO',
    status: 'READY_FOR_DISPATCH', priority: 'HIGH', progress: 92, projectValueInr: 2180000,
    activities: [
      { id: 'P-004-ACT-1', stage: 'QC', title: 'Load Test Passed', owner: 'QC Team', dueDate: '2026-12-12', status: 'Done' }
    ]
  },
  {
    id: 'P-005', poDocId: 'D_PO_5', poNo: 'DEMO-PO-26-005', poDate: '2026-07-23',
    quoteRef: '609-DEMO-SUMMIT-DGEOT-15T',
    projectName: '15T Double Girder EOT Crane (20m Span)',
    clientName: 'SUMMIT PORTS & TERMINALS',
    productType: 'Double Girder EOT (DGEOT)',
    assignedTeam: 'Heavy Crane Execution Team', assignedBy: 'Sales Team', source: 'Sales PO',
    startDate: '2026-07-23', expectedDelivery: '2026-10-30', expectedDeliverySource: 'AUTO',
    status: 'DELIVERED', priority: 'NORMAL', progress: 100, projectValueInr: 4600000,
    activities: [
      { id: 'P-005-ACT-1', stage: 'Commissioning', title: 'Handed Over & Signed Off', owner: 'Service Team', dueDate: '2026-10-28', status: 'Done' }
    ]
  },
  {
    id: 'P-006', poDocId: 'D_PO_6', poNo: 'DEMO-PO-26-006', poDate: '2026-07-29',
    quoteRef: '610-DEMO-NORTHSTAR-LCS-1T',
    projectName: '1T LCS Workstation Light Crane System',
    clientName: 'NORTHSTAR AUTOMOTIVE',
    productType: 'LCS Crane',
    assignedTeam: 'Light Crane Team', assignedBy: 'Sales Team', source: 'Sales PO',
    startDate: '2026-07-29', expectedDelivery: '2026-09-25', expectedDeliverySource: 'AUTO',
    status: 'DELIVERED', priority: 'NORMAL', progress: 100, projectValueInr: 1350000,
    activities: [
      { id: 'P-006-ACT-1', stage: 'Commissioning', title: 'Site Handover Complete', owner: 'Service Team', dueDate: '2026-09-24', status: 'Done' }
    ]
  },
  {
    id: 'P-007', poDocId: 'D_PO_4', poNo: 'DEMO-PO-26-004', poDate: '2026-06-21',
    quoteRef: '606-DEMO-CRESTLINE-GANTRY-10T',
    projectName: '10T Outdoor Gantry Crane (16m Span)',
    clientName: 'CRESTLINE METALS',
    productType: 'Gantry / Goliath Crane',
    assignedTeam: 'Heavy Crane Execution Team', assignedBy: 'Sales Team', source: 'Sales PO',
    startDate: '2026-06-21', expectedDelivery: '2026-08-30', expectedDeliverySource: 'AUTO',
    status: 'DELIVERED', priority: 'NORMAL', progress: 100, projectValueInr: 3650000,
    activities: [
      { id: 'P-007-ACT-1', stage: 'Commissioning', title: 'Yard Erection & Commissioning', owner: 'Service Team', dueDate: '2026-08-29', status: 'Done' }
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
    { id: 'PL-1', sheet: 'DEC 2026', customer: 'ZENITH LOGISTICS LTD', contractor: 'Heavy Crane Team', description: '25T DGEOT Crane (22m Span)', projectId: 'P-001', quantity: 1, dispatchDate: '2027-01-30', plannedCompletion: '2027-01-22', status: 'In Progress', progress: '60', amount: 6850000, momStatus: 'Done', drawing: 'Done', material: 'Done', fabrication: 'In Progress', qc: 'Pending', readiness: 'Pending', installation: 'Pending', commissioning: 'Pending' },
    { id: 'PL-2', sheet: 'DEC 2026', customer: 'APEX HEAVY ENGINEERING', contractor: 'EOT Assembly Team', description: '2x 10T SGEOT Cranes', projectId: 'P-002', quantity: 2, dispatchDate: '2027-01-13', plannedCompletion: '2027-01-08', status: 'Design Approved', progress: '40', amount: 4900000, momStatus: 'Done', drawing: 'Done', material: 'In Progress', fabrication: 'Pending', qc: 'Pending', readiness: 'Pending', installation: 'Pending', commissioning: 'Pending' },
    { id: 'PL-3', sheet: 'DEC 2026', customer: 'ZENITH LOGISTICS LTD', contractor: 'EOT Assembly Team', description: '10T SGEOT Crane (15m Span)', projectId: 'P-004', quantity: 1, dispatchDate: '2026-12-29', plannedCompletion: '2026-12-24', status: 'Ready for Dispatch', progress: '92', amount: 2180000, momStatus: 'Done', drawing: 'Done', material: 'Done', fabrication: 'Done', qc: 'Done', readiness: 'Done', installation: 'Pending', commissioning: 'Pending' },
    { id: 'PL-4', sheet: 'NOV 2026', customer: 'AURORA CASTINGS', contractor: 'EOT Assembly Team', description: '7.5T SGEOT Crane (16m Span)', projectId: 'P-003', quantity: 1, dispatchDate: '2026-11-28', plannedCompletion: '2026-11-25', status: 'Delayed', progress: '75', amount: 1920000, momStatus: 'Done', drawing: 'Done', material: 'Done', fabrication: 'Done', qc: 'In Progress', readiness: 'Pending', installation: 'Pending', commissioning: 'Pending' },
    { id: 'PL-5', sheet: 'OCT 2026', customer: 'SUMMIT PORTS & TERMINALS', contractor: 'Heavy Crane Team', description: '15T DGEOT Crane (20m Span)', projectId: 'P-005', quantity: 1, dispatchDate: '2026-10-30', plannedCompletion: '2026-10-25', status: 'Commissioned', progress: '100', amount: 4600000, momStatus: 'Done', drawing: 'Done', material: 'Done', fabrication: 'Done', qc: 'Done', readiness: 'Done', installation: 'Done', commissioning: 'Done', actualDispatch: '2026-10-28' },
    { id: 'PL-6', sheet: 'OCT 2026', customer: 'NORTHSTAR AUTOMOTIVE', contractor: 'Light Crane Team', description: '1T LCS Workstation System', projectId: 'P-006', quantity: 1, dispatchDate: '2026-09-25', plannedCompletion: '2026-09-22', status: 'Commissioned', progress: '100', amount: 1350000, momStatus: 'Done', drawing: 'Done', material: 'Done', fabrication: 'Done', qc: 'Done', readiness: 'Done', installation: 'Done', commissioning: 'Done', actualDispatch: '2026-09-24' },
    { id: 'PL-7', sheet: 'NOV 2026', customer: 'CRESTLINE METALS', contractor: 'Heavy Crane Team', description: '10T Outdoor Gantry Crane', projectId: 'P-007', quantity: 1, dispatchDate: '2026-08-30', plannedCompletion: '2026-08-26', status: 'Commissioned', progress: '100', amount: 3650000, momStatus: 'Done', drawing: 'Done', material: 'Done', fabrication: 'Done', qc: 'Done', readiness: 'Done', installation: 'Done', commissioning: 'Done', actualDispatch: '2026-08-29' },
    { id: 'PL-8', sheet: 'FEB 2027', customer: 'TITANIUM METALLURGICAL', contractor: 'Heavy Crane Team', description: '20T Yard Gantry Crane (Planned)', projectId: '', quantity: 1, dispatchDate: '2027-02-20', plannedCompletion: '2027-02-14', status: 'Planned', progress: '15', amount: 5950000, momStatus: 'In Progress', drawing: 'Pending', material: 'Pending', fabrication: 'Pending', qc: 'Pending', readiness: 'Pending', installation: 'Pending', commissioning: 'Pending' }
  ]
};

// Virtual in-memory attachments & virtual Demo quotation folders (no Y:\ drive or disk leakage)
const demoAttachments = new Map();
const demoQuotFolders = {
  salesQuotationDir: 'DEMO_VIRTUAL_SALES/2026-2027',
  serviceQuotationDir: 'DEMO_VIRTUAL_SERVICE/2026-2027'
};
const demoVirtualFolderFiles = {
  SALES: [
    { fileName: '601-APEX_HEAVY-SGEOT-10T-2-Dec-26.pdf', quoteNumber: '601-APEX_HEAVY-SGEOT-10T-2-Dec-26', seq: 601, rev: 0, customerName: 'APEX HEAVY ENGINEERING', basicTotal: 2450000, grandTotal: 2891000, productCode: 'SGEOT', quoteDate: '2026-12-02' },
    { fileName: '602-ZENITH-DGEOT-25T-3-Dec-26.pdf', quoteNumber: '602-ZENITH-DGEOT-25T-3-Dec-26', seq: 602, rev: 0, customerName: 'ZENITH LOGISTICS LTD', basicTotal: 6850000, grandTotal: 8083000, productCode: 'DGEOT', quoteDate: '2026-12-03' },
    { fileName: '603-VANGUARD-GANTRY-15T-4-Dec-26.pdf', quoteNumber: '603-VANGUARD-GANTRY-15T-4-Dec-26', seq: 603, rev: 0, customerName: 'VANGUARD STEELWORKS', basicTotal: 4200000, grandTotal: 4956000, productCode: 'GANTRY', quoteDate: '2026-12-04' }
  ],
  SERVICE: [
    { fileName: '302-NORTHSTAR-AMC-4-Dec-26.pdf', quoteNumber: '302-NORTHSTAR-AMC-4-Dec-26', seq: 302, rev: 0, customerName: 'NORTHSTAR AUTOMOTIVE', basicTotal: 480000, grandTotal: 566400, productCode: 'Service', quoteDate: '2026-12-04' },
    { fileName: '303-CRESTLINE-HC-8-Dec-26.pdf', quoteNumber: '303-CRESTLINE-HC-8-Dec-26', seq: 303, rev: 0, customerName: 'CRESTLINE METALS', basicTotal: 95000, grandTotal: 112100, productCode: 'Service', quoteDate: '2026-12-08' }
  ]
};
const demoPdfBuffers = new Map();

function findLeadIndex(idOrSr) {
  const key = String(idOrSr || '').trim();
  return DEMO_LEADS.findIndex(l => String(l.id) === key || String(l.Sr) === key);
}

function nextLeadSr() {
  return DEMO_LEADS.reduce((max, l) => Math.max(max, Number(l.Sr) || 0), 200) + 1;
}

function probeHttp(port, pathname = '/') {
  return new Promise((resolve) => {
    const r = http.get(`http://127.0.0.1:${port}${pathname}`, (resp) => {
      resp.resume();
      resolve(resp.statusCode < 500);
    });
    r.on('error', () => resolve(false));
    r.setTimeout(500, () => { r.destroy(); resolve(false); });
  });
}

// ── DEMO ROUTES ──────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', mode: 'demo', version: '2.2', port: PORT, timestamp: new Date().toISOString() });
});

app.get('/api/demo/open', (req, res) => res.redirect('/leads.html'));

app.get('/api/erp/open', (req, res) => {
  const launch = new URL(req.originalUrl, `http://127.0.0.1:${PORT}`);
  const hostHeader = (req.get('host') || `127.0.0.1:${PORT}`).split(':')[0];
  const erp = new URL(`http://${hostHeader}:${ERP_DEMO_PORT}`);
  erp.search = launch.search;
  if (!erp.searchParams.get('companyCode')) erp.searchParams.set('companyCode', 'DEMO-CRANES');
  res.redirect(erp.href);
});

app.get('/api/erp/status', async (req, res) => {
  const erpOnline = await probeHttp(ERP_DEMO_PORT, '/api/hello');
  res.json({
    success: true,
    erpOnline,
    defaultCompanyCode: 'DEMO-CRANES',
    registeredCompanies: [{ id: 9001, code: 'DEMO-CRANES', name: 'Demo Industrial Cranes Pvt. Ltd.', active: true }],
    erpCompanies: [{ id: 9001, code: 'DEMO-CRANES', name: 'Demo Industrial Cranes Pvt. Ltd.' }]
  });
});

app.post('/api/erp/register-company', (req, res) => {
  res.json({ success: true, active: true, launchParams: '?companyCode=DEMO-CRANES', message: 'Demo company registered in isolated session.' });
});

const DEMO_SITE_MEDIA = [
  { id: 'carlstahl_cert', title: 'Carl Stahl Craftsman Channel Partner Certificate (2026–27)', category: 'Certificate & Partnership', file: 'shared/carlstahl_certificate_2026_27.jpg', visible: true },
  { id: 'leadership_award', title: 'Leadership & Carl Stahl Award Photo', category: 'Leadership', file: 'shared/leadership_award.jpg', visible: true },
  { id: 'hero_1', title: 'Hero Slide 1 — Double Girder EOT Crane', category: 'Hero Slider', file: 'shared/overhead_crane.jpg', visible: true },
  { id: 'hero_2', title: 'Hero Slide 2 — Gantry & Goliath Crane', category: 'Hero Slider', file: 'shared/gantry_crane.jpg', visible: true },
  { id: 'hero_3', title: 'Hero Slide 3 — Workstation Jib Crane', category: 'Hero Slider', file: 'shared/jib_crane.jpg', visible: true },
  { id: 'hero_4', title: 'Hero Slide 4 — Semi-Goliath / Factory Bay', category: 'Hero Slider', file: 'shared/factory_crane.jpg', visible: true },
  { id: 'cat_dg', title: 'Catalog Card 1 — Double Girder EOT', category: 'Product Catalog', file: 'shared/overhead_crane.jpg', visible: true },
  { id: 'cat_sg', title: 'Catalog Card 2 — Single Girder EOT', category: 'Product Catalog', file: 'shared/single_girder_crane.jpg', visible: true },
  { id: 'cat_gantry', title: 'Catalog Card 3 — Gantry & Semi-Gantry', category: 'Product Catalog', file: 'shared/gantry_crane.jpg', visible: true },
  { id: 'cat_jib', title: 'Catalog Card 4 — Jib Cranes', category: 'Product Catalog', file: 'shared/jib_crane.jpg', visible: true },
  { id: 'hoist_1', title: 'Hoist Slide 1 — Malgudi SWL-5T Wire Rope Hoist', category: 'Hoist Slider', file: 'shared/hoists/malgudi_swl5t_hoist.jpg', visible: true },
  { id: 'hoist_2', title: 'Hoist Slide 2 — Carl Stahl Chain Hoist', category: 'Hoist Slider', file: 'shared/hoists/carlstahl_chain_hoist.jpg', visible: true },
  { id: 'hoist_3', title: 'Hoist Slide 3 — Carl Stahl ST Wire Rope Hoist', category: 'Hoist Slider', file: 'shared/hoists/carlstahl_st_wire_rope.jpg', visible: true },
  { id: 'hoist_4', title: 'Hoist Slide 4 — Malgudi Double Girder Crab', category: 'Hoist Slider', file: 'shared/hoists/malgudi_dg_crab.jpg', visible: true },
  { id: 'hoist_5', title: 'Hoist Slide 5 — Carl Stahl ST Double Girder Trolley', category: 'Hoist Slider', file: 'shared/hoists/carlstahl_double_girder_trolley.jpg', visible: true },
  { id: 'hoist_6', title: 'Hoist Slide 6 — Carl Stahl Twin Chain Hoist', category: 'Hoist Slider', file: 'shared/hoists/carlstahl_twin_hoist.jpg', visible: true }
];

app.get('/api/site-media', (req, res) => res.json({ success: true, items: DEMO_SITE_MEDIA }));
app.get('/api/brochure/download', (req, res) => {
  const fp = path.join(FRONTEND_DIR, 'shared', 'Malgudi_Cranes_Brochure.pdf');
  if (fs.existsSync(fp)) return res.download(fp, 'Malgudi_Cranes_Demo_Brochure.pdf');
  res.status(404).send('Brochure PDF not found');
});

// Auth & Users
app.get('/api/hub/users', (req, res) => res.json({ success: true, users: publicUsers() }));
app.post('/api/hub/login', (req, res) => {
  const { username, password } = req.body || {};
  const raw = String(username || '').trim().toLowerCase();
  const key = Object.keys(DEMO_USERS).find(k => k.toLowerCase() === raw || DEMO_USERS[k].email.toLowerCase() === raw);
  if (key && (password === DEMO_USERS[key].pass || password === 'demo123' || (key === 'admin' && password === 'admin123'))) {
    const token = randomUUID();
    demoSessions.set(token, { username: key, expires: Date.now() + 12 * 3600 * 1000 });
    res.cookie('mg_staff_session', token, { httpOnly: true, sameSite: 'lax' });
    const { pass, ...profile } = DEMO_USERS[key];
    return res.json({ success: true, username: key, user: profile });
  }
  res.status(401).json({ success: false, message: 'Demo credentials: try admin / demo123 or sales / demo123' });
});
app.post('/api/hub/logout', (req, res) => {
  res.clearCookie('mg_staff_session');
  res.json({ success: true });
});
app.post('/api/hub/change-password', (req, res) => {
  const { username, newPassword } = req.body || {};
  const key = String(username || 'admin').trim().toLowerCase();
  if (!DEMO_USERS[key]) return res.status(400).json({ success: false, message: 'User not found.' });
  if (!newPassword || String(newPassword).length < 4) return res.status(400).json({ success: false, message: 'Password must be at least 4 characters.' });
  DEMO_USERS[key].pass = String(newPassword);
  res.json({ success: true, message: `Demo password updated in memory for '${key}'.` });
});
app.post('/api/hub/users', (req, res) => {
  const { username, pass, email, leadOwner, role, pages } = req.body || {};
  const key = String(username || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (!key || !pass) return res.status(400).json({ success: false, message: 'Username and password required.' });
  DEMO_USERS[key] = { pass, email: email || `${key}@demo.example`, leadOwner: leadOwner || 'SALES', role: role || 'Demo User', pages: Array.isArray(pages) && pages.length ? pages : ['home'] };
  res.json({ success: true, users: publicUsers() });
});
app.put('/api/hub/users/:username', (req, res) => {
  const key = String(req.params.username || '').trim().toLowerCase();
  if (!DEMO_USERS[key]) return res.status(404).json({ success: false, message: 'User not found.' });
  Object.assign(DEMO_USERS[key], req.body || {});
  res.json({ success: true, users: publicUsers() });
});
app.delete('/api/hub/users/:username', (req, res) => {
  const key = String(req.params.username || '').trim().toLowerCase();
  if (key === 'admin' || !DEMO_USERS[key]) return res.status(400).json({ success: false, message: 'Cannot delete user.' });
  delete DEMO_USERS[key];
  res.json({ success: true, users: publicUsers() });
});

// Leads
app.get('/api/leads/import-excel/last', (req, res) => res.json({ success: true, lastImport: null }));
app.get('/api/leads/company-lookup', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const matched = DEMO_LEADS.filter(l => !q || String(l['Company Name'] || '').toLowerCase().includes(q));
  res.json({ success: true, results: matched.slice(0, 10) });
});
app.get('/api/leads', (req, res) => {
  const year = String(req.query.year || 'all').trim();
  const list = (year && year !== 'all')
    ? DEMO_LEADS.filter(l => String(l.FY || '') === year)
    : DEMO_LEADS;
  res.json({ success: true, source: 'demo_json', count: list.length, data: list });
});
app.get('/api/erp/leads', (req, res) => {
  const year = String(req.query.year || 'all').trim();
  const list = (year && year !== 'all')
    ? DEMO_LEADS.filter(l => String(l.FY || '') === year)
    : DEMO_LEADS;
  res.json({
    count: list.length,
    generatedAt: new Date().toISOString(),
    leads: list.map(l => ({
      id: l.id,
      fy: l.FY,
      sr: l.Sr,
      date: l.Date,
      companyName: l['Company Name'],
      location: l.Location,
      state: l.State,
      productType: l['Product Type'],
      capacitySpecs: l['Capacity / Specs'],
      contactPerson: l['Contact Person'],
      phone: l.Phone,
      email: l.Email,
      leadOwner: l['Lead Owner'],
      leadSource: l['Lead Source'],
      status: l['Inquiry Status'] || '',
      quotationNo: l['Quotation No'] || '',
      quotationSharedValue: Number(l['Quotation Shared Value']) || 0,
      expectedOrderValue: Number(l['Expected Order Value']) || 0,
      orderValue: Number(l['Order Value']) || 0,
      remarks: l.Remarks || ''
    }))
  });
});
app.post('/api/leads', (req, res) => {
  const body = req.body || {};
  const sr = Number(body.Sr) || nextLeadSr();
  const lead = {
    id: `D_${sr}_${Date.now()}`,
    Sr: sr,
    FY: body.FY || '2026-2027',
    Date: body.Date || new Date().toISOString().slice(0, 10),
    'Company Name': String(body['Company Name'] || 'DEMO CUSTOMER').toUpperCase(),
    'Contact Person': body['Contact Person'] || '',
    Phone: body.Phone || '',
    Email: body.Email || '',
    Location: body.Location || '',
    State: body.State || 'Maharashtra',
    'Product Type': body['Product Type'] || 'Single Girder EOT (SGEOT)',
    'Capacity / Specs': body['Capacity / Specs'] || '',
    'Lead Owner': body['Lead Owner'] || 'SALES TEAM',
    'Lead Source': body['Lead Source'] || 'Demo Entry',
    'Inquiry Status': body['Inquiry Status'] || 'QUOTATION REQ.',
    'Quotation No': body['Quotation No'] || '',
    'Quotation Shared Value': Number(body['Quotation Shared Value']) || 0,
    'Expected Order Value': Number(body['Expected Order Value']) || 0,
    'Order Value': Number(body['Order Value']) || 0,
    Remarks: body.Remarks || ''
  };
  DEMO_LEADS.unshift(lead);
  res.json({ success: true, lead });
});
app.patch('/api/leads/bulk-update', (req, res) => {
  const { ids = [], updates = {} } = req.body || {};
  let count = 0;
  ids.forEach(id => {
    const idx = findLeadIndex(id);
    if (idx >= 0) {
      Object.assign(DEMO_LEADS[idx], updates);
      count++;
    }
  });
  res.json({ success: true, updated: count });
});
app.post('/api/leads/bulk-delete', (req, res) => {
  const ids = new Set((req.body?.ids || []).map(String));
  let deleted = 0;
  for (let i = DEMO_LEADS.length - 1; i >= 0; i--) {
    if (ids.has(String(DEMO_LEADS[i].id)) || ids.has(String(DEMO_LEADS[i].Sr))) {
      DEMO_LEADS.splice(i, 1);
      deleted++;
    }
  }
  res.json({ success: true, deleted });
});
app.patch('/api/leads/:idOrSr', (req, res) => {
  const idx = findLeadIndex(req.params.idOrSr);
  if (idx < 0) return res.status(404).json({ success: false, error: 'Lead not found in demo session.' });
  Object.assign(DEMO_LEADS[idx], req.body || {});
  res.json({ success: true, lead: DEMO_LEADS[idx] });
});
app.delete('/api/leads/:idOrSr', (req, res) => {
  const idx = findLeadIndex(req.params.idOrSr);
  if (idx < 0) return res.status(404).json({ success: false, error: 'Lead not found.' });
  DEMO_LEADS.splice(idx, 1);
  res.json({ success: true });
});
app.post('/api/leads/:idOrSr/attachment', (req, res) => {
  const idx = findLeadIndex(req.params.idOrSr);
  if (idx < 0) return res.status(404).json({ success: false, error: 'Lead not found.' });
  const { fileName, dataUrl } = req.body || {};
  DEMO_LEADS[idx]['Attachment File'] = fileName || 'demo_attachment';
  DEMO_LEADS[idx]['Attachment File Name'] = fileName || 'demo_attachment';
  demoAttachments.set(String(DEMO_LEADS[idx].id), { fileName, dataUrl });
  res.json({ success: true, lead: DEMO_LEADS[idx] });
});
app.get('/api/leads/:idOrSr/attachment', (req, res) => {
  const idx = findLeadIndex(req.params.idOrSr);
  const att = idx >= 0 ? demoAttachments.get(String(DEMO_LEADS[idx].id)) : null;
  if (!att?.dataUrl) return res.status(404).send('Demo attachment preview (uploaded files during session appear here)');
  const m = String(att.dataUrl).match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return res.status(404).send('Invalid demo attachment');
  res.setHeader('Content-Type', m[1]);
  res.send(Buffer.from(m[2], 'base64'));
});
app.post('/api/leads/:idOrSr/quotation-file', (req, res) => {
  const idx = findLeadIndex(req.params.idOrSr);
  if (idx < 0) return res.status(404).json({ success: false, error: 'Lead not found.' });
  const { fileName, dataUrl, quotationNo, quotationSharedValue } = req.body || {};
  DEMO_LEADS[idx]['Quotation File'] = fileName || 'demo_quote.pdf';
  DEMO_LEADS[idx]['Quotation File Name'] = fileName || 'demo_quote.pdf';
  if (quotationNo) DEMO_LEADS[idx]['Quotation No'] = quotationNo;
  if (quotationSharedValue) DEMO_LEADS[idx]['Quotation Shared Value'] = Number(quotationSharedValue);
  DEMO_LEADS[idx]['Inquiry Status'] = 'QUOTATION SHARED';
  if (dataUrl) demoPdfBuffers.set(fileName, Buffer.from(String(dataUrl).replace(/^data:[^,]+,/, ''), 'base64'));
  res.json({ success: true, lead: DEMO_LEADS[idx] });
});
async function demoQuotationPdf(lead) {
  const fname = lead?.['Quotation File'] || lead?.['Quotation File Name'] || '';
  return demoPdfBuffers.get(fname) ||
    rfqPdf.renderRfqSheetPdfBuffer({ company: lead?.['Company Name'] || 'DEMO', product: lead?.['Product Type'] || 'Crane', date: lead?.Date });
}
app.get('/api/leads/:idOrSr/quotation-file', async (req, res) => {
  res.setHeader('Content-Type', 'application/pdf');
  res.send(await demoQuotationPdf(DEMO_LEADS[findLeadIndex(req.params.idOrSr)]));
});
app.get('/api/leads/:idOrSr/quotation-word', async (req, res) => {
  const lead = DEMO_LEADS[findLeadIndex(req.params.idOrSr)];
  await sendPdfAsWord(res, await demoQuotationPdf(lead), lead?.['Quotation File Name'] || 'demo_quote.pdf');
});
app.post('/api/leads/parse-quotation', (req, res) => {
  const fn = String(req.body?.fileName || 'DEMO-QUOTE.pdf').replace(/\.pdf$/i, '');
  res.json({ success: true, quoteNumber: fn, customerName: fn.split('-')[1] || 'APEX HEAVY ENGINEERING', basicTotal: 1850000, grandTotal: 2183000 });
});
app.post('/api/leads/from-quotation', (req, res) => res.json({ success: true, created: 0, message: 'Demo mode uses virtual quotation storage.' }));
app.post('/api/leads/sync-quotation-folder', (req, res) => res.json({ success: true, scanned: 5, matched: 5, message: 'Demo Mode: Virtual quotation folder synced cleanly.' }));
app.get('/api/quotations/unlinked', (req, res) => res.json({ success: true, files: [] }));
app.post('/api/leads/:idOrSr/assign-project', (req, res) => res.json({ success: true, project: DEMO_PROJECTS[0] }));
app.patch('/api/leads/:idOrSr/workflow', (req, res) => res.json({ success: true }));
app.post('/api/leads/import-rfq', (req, res) => res.json({ success: true, added: 0, message: 'Demo mode active.' }));
app.post('/api/leads/sync', (req, res) => res.json({ success: true, synced: DEMO_LEADS.length }));

// RFQs & PDF Generation
app.get('/api/rfq', (req, res) => res.json({ success: true, count: DEMO_RFQS.length, data: DEMO_RFQS }));
app.post('/api/rfq', (req, res) => {
  const { rfqSheet, ...rfqData } = req.body || {};
  const sr = DEMO_RFQS.reduce((m, r) => Math.max(m, Number(r['Sr no']) || 0), 0) + 1;
  const rfq = { 'Sr no': sr, id: `RFQ-${sr}`, ...rfqData, Date: rfqData.Date || new Date().toISOString().slice(0, 10) };
  DEMO_RFQS.unshift(rfq);
  const inboxItem = { id: `INB-${Date.now()}`, Sr: sr, ...rfq, sharedBy: rfqData.sharedBy || rfqData['Lead Owner'] || 'Website RFQ', status: 'PENDING' };
  DEMO_INCOMING_RFQS.unshift(inboxItem);
  res.json({ success: true, rfq, inboxItem, notifications: { demo: true, emailSent: false, reason: 'Demo Mode (no external email sent)' } });
});
app.delete('/api/rfq/:sr', (req, res) => {
  const i = DEMO_RFQS.findIndex(r => String(r['Sr no']) === String(req.params.sr) || String(r.id) === String(req.params.sr));
  if (i >= 0) DEMO_RFQS.splice(i, 1);
  res.json({ success: true });
});
app.post('/api/rfq/bulk-delete', (req, res) => res.json({ success: true, deleted: 0 }));
app.get('/api/rfqs/all', (req, res) => res.json({ success: true, count: DEMO_INCOMING_RFQS.length, items: DEMO_INCOMING_RFQS }));
app.get('/api/rfqs/pending', (req, res) => {
  const items = DEMO_INCOMING_RFQS.filter(i => i.status === 'PENDING');
  res.json({ success: true, count: items.length, items });
});
app.post('/api/rfqs/pending', (req, res) => {
  const item = { id: `INB-${Date.now()}`, Sr: nextLeadSr(), ...(req.body || {}), status: 'PENDING' };
  DEMO_INCOMING_RFQS.unshift(item);
  res.json({ success: true, item });
});
app.post('/api/rfqs/pending/:id/accept', (req, res) => {
  const item = DEMO_INCOMING_RFQS.find(i => i.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Incoming RFQ not found' });
  item.status = 'MOVED_TO_TRACKER';
  const existing = DEMO_LEADS.find(l => l.id === item.movedLeadId);
  if (existing) return res.json({ success: true, lead: existing, merged: true });
  const sr = nextLeadSr();
  const lead = { id: `D_${sr}`, Sr: sr, FY: '2026-2027', ...item, 'Inquiry Status': 'QUOTATION REQ.' };
  DEMO_LEADS.unshift(lead);
  item.movedLeadId = lead.id;
  res.json({ success: true, lead, merged: false });
});
app.post('/api/rfqs/pending/:id/dismiss', (req, res) => {
  const item = DEMO_INCOMING_RFQS.find(i => i.id === req.params.id);
  if (item) item.status = 'DISMISSED';
  res.json({ success: true });
});
app.patch('/api/rfqs/:id', (req, res) => {
  const item = DEMO_INCOMING_RFQS.find(i => i.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'RFQ not found' });
  Object.assign(item, req.body || {});
  res.json({ success: true, item });
});
app.delete('/api/rfqs/:id', (req, res) => {
  const i = DEMO_INCOMING_RFQS.findIndex(x => x.id === req.params.id);
  if (i >= 0) DEMO_INCOMING_RFQS.splice(i, 1);
  res.json({ success: true });
});
app.post('/api/rfqs/bulk-delete', (req, res) => res.json({ success: true, deleted: 0 }));
app.patch('/api/rfqs/bulk-update', (req, res) => res.json({ success: true, updated: 0 }));

app.post('/api/rfq/pdf', async (req, res) => {
  try {
    const payload = req.body || {};
    const pdfBuf = await rfqPdf.renderRfqSheetPdfBuffer(payload);
    const safeComp = String(payload.company || 'DEMO_RFQ').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40) || 'DEMO_RFQ';
    const fname = `Demo_RFQ_${safeComp}.pdf`;
    const disp = (req.query.inline === '1' || req.query.inline === 'true') ? 'inline' : 'attachment';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disp}; filename="${fname}"`);
    res.send(pdfBuf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rfq/parse', (req, res) => {
  const raw = String(req.body?.text || '');
  res.json({
    success: true,
    parsed: {
      company: (raw.match(/(?:company|client|customer|from)\s*[:\-]\s*([^\r\n]+)/i)?.[1] || '').trim(),
      capacity: (raw.match(/(\d+(?:\.\d+)?\s*(?:T|Ton|MT|KG))/i)?.[1] || '').trim(),
      remarks: raw.slice(0, 400)
    }
  });
});

app.post('/api/rfq/upload-parse', async (req, res) => {
  const { fileName, dataUrl } = req.body || {};
  let text = '';
  try {
    if (dataUrl && /\.pdf$/i.test(fileName || '')) {
      const { PDFParse } = require(path.join(__dirname, '..', '..', 'backend', 'node_modules', 'pdf-parse'));
      const buf = Buffer.from(String(dataUrl).replace(/^data:[^,]+,/, ''), 'base64');
      const parser = new PDFParse({ data: buf });
      const out = await parser.getText();
      text = out?.text || '';
    }
  } catch {}
  res.json({
    success: true,
    text,
    parsed: {
      'Company Name': String(fileName || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 40) || 'DEMO CLIENT',
      Date: new Date().toISOString().slice(0, 10),
      Remarks: text ? text.slice(0, 350) : 'Demo upload ready — review extracted fields.'
    }
  });
});

app.post('/api/reports/leads', async (req, res) => {
  try {
    const body = req.body || {};
    const format = String(req.query.format || body.format || 'pdf').toLowerCase();
    const leads = Array.isArray(body.leads) && body.leads.length ? body.leads : DEMO_LEADS;
    if (format === 'word' || format === 'doc' || format === 'docx') {
      const html = reportGen.renderLeadReportWordHtml({ leads, fy: body.fy || '2026-2027', filterSummary: body.filterSummary || 'Demo Report', title: body.title || 'Demo Pipeline Report' });
      res.setHeader('Content-Type', 'application/msword; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="Demo_Lead_Report.doc"');
      return res.send(Buffer.from('\uFEFF' + html, 'utf8'));
    }
    const pdfBuf = await reportGen.renderLeadReportPdfBuffer({ leads, fy: body.fy || '2026-2027', filterSummary: body.filterSummary || 'Demo Report', title: body.title || 'Demo Pipeline Report' });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="Demo_Lead_Report.pdf"');
    res.send(pdfBuf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Admin Virtual Quotation Folders (for ERP Demo Integration)
app.get('/api/admin/quotation-folders', (req, res) => {
  res.json({
    success: true,
    ...demoQuotFolders,
    salesCount: demoVirtualFolderFiles.SALES.length,
    serviceCount: demoVirtualFolderFiles.SERVICE.length
  });
});
app.post('/api/admin/quotation-folders', (req, res) => {
  const { salesQuotationDir, serviceQuotationDir } = req.body || {};
  if (salesQuotationDir) demoQuotFolders.salesQuotationDir = salesQuotationDir;
  if (serviceQuotationDir) demoQuotFolders.serviceQuotationDir = serviceQuotationDir;
  res.json({ success: true, ...demoQuotFolders, salesCount: demoVirtualFolderFiles.SALES.length, serviceCount: demoVirtualFolderFiles.SERVICE.length });
});
app.get('/api/admin/quotation-folders/list', (req, res) => {
  const isSvc = String(req.query.category || '').toUpperCase() === 'SERVICE';
  const files = isSvc ? demoVirtualFolderFiles.SERVICE : demoVirtualFolderFiles.SALES;
  res.json({ success: true, dir: isSvc ? demoQuotFolders.serviceQuotationDir : demoQuotFolders.salesQuotationDir, count: files.length, files });
});
app.post('/api/admin/quotation-folders/sync', (req, res) => {
  res.json({ success: true, scanned: demoVirtualFolderFiles.SALES.length + demoVirtualFolderFiles.SERVICE.length, linked: 4, ...demoQuotFolders });
});
app.get('/api/admin/quotation-folders/view', async (req, res) => {
  const fname = String(req.query.fileName || '').trim();
  if (demoPdfBuffers.has(fname)) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fname}"`);
    return res.send(demoPdfBuffers.get(fname));
  }
  const pdf = await rfqPdf.renderRfqSheetPdfBuffer({ company: fname.split('-')[1] || 'DEMO', product: fname.split('-')[2] || 'Crane' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${fname || 'demo.pdf'}"`);
  res.send(pdf);
});
app.post('/api/admin/quotation-folders/parse-file', (req, res) => {
  const { fileName, category } = req.body || {};
  const list = String(category || '').toUpperCase() === 'SERVICE' ? demoVirtualFolderFiles.SERVICE : demoVirtualFolderFiles.SALES;
  const hit = list.find(f => f.fileName === fileName) || { quoteNumber: String(fileName || 'DEMO').replace(/\.pdf$/i, ''), customerName: 'DEMO CUSTOMER', basicTotal: 1500000, grandTotal: 1770000, productCode: 'SGEOT', quoteDate: '2026-12-10' };
  res.json({ success: true, ...hit, specs: [], items: [{ itemName: `Supply of ${hit.productCode || 'Equipment'}`, description: hit.quoteNumber, quantity: 1, unit: 'NOS', unitPrice: hit.basicTotal }] });
});
app.post('/api/admin/quotation-folders/parse-upload', (req, res) => {
  const { fileName } = req.body || {};
  const base = String(fileName || '604-DEMO-SGEOT-5T').replace(/\.pdf$/i, '');
  res.json({ success: true, quoteNumber: base, customerName: (base.split('-')[1] || 'DEMO CUSTOMER'), productCode: (base.split('-')[2] || 'SGEOT'), basicTotal: 1650000, grandTotal: 1947000, quoteDate: new Date().toISOString().slice(0, 10), specs: [], items: [] });
});
app.post('/api/quotations/save-pdf', (req, res) => {
  const { fileName, pdfBase64, category, quoteNo, quotationSharedValue, customerName } = req.body || {};
  const cat = String(category || '').toUpperCase() === 'SERVICE' ? 'SERVICE' : 'SALES';
  const safeName = String(fileName || 'demo-quote.pdf').replace(/[\\/:*?"<>|]/g, '_');
  if (pdfBase64) {
    demoPdfBuffers.set(safeName, Buffer.from(String(pdfBase64).replace(/^data:[^,]+,/, ''), 'base64'));
  }
  const list = demoVirtualFolderFiles[cat];
  if (!list.some(f => f.fileName === safeName)) {
    const seqM = safeName.match(/^(\d+)/);
    list.unshift({ fileName: safeName, quoteNumber: quoteNo || safeName.replace(/\.pdf$/i, ''), seq: seqM ? Number(seqM[1]) : 999, rev: 0, customerName: customerName || 'DEMO CUSTOMER', basicTotal: Number(quotationSharedValue) || 0 });
  }
  res.json({ success: true, savedPath: `${cat}_VIRTUAL/${safeName}`, fileName: safeName, linkedCount: 1, category: cat });
});

// Sales, Projects, Services, Design, Accounts
app.get('/api/sales', (req, res) => {
  const items = DEMO_SALES_DOCS.filter(d => d.docType === 'PO').map(d => ({
    Date: d.date, 'PO No': d.docNo, Customer: d.customer, Product: d.product,
    Qty: d.qty, Basic: d.basicValue, GST: d.gstValue, Gross: d.grossValue, Status: d.poStatus
  }));
  res.json({ total: items.length, data: items, source: 'demo' });
});
app.get('/api/sales/docs', (req, res) => res.json({ success: true, count: DEMO_SALES_DOCS.length, items: DEMO_SALES_DOCS }));
app.get('/api/sales/master-pos', (req, res) => {
  const pos = DEMO_SALES_DOCS.filter(d => d.docType === 'PO');
  res.json({ success: true, count: pos.length, items: pos });
});
app.get('/api/sales/history/:fy', (req, res) => res.json({ rows: DEMO_SALES_DOCS }));
app.post('/api/sales/docs', (req, res) => {
  const doc = { id: `D_DOC_${Date.now()}`, ...(req.body || {}) };
  DEMO_SALES_DOCS.unshift(doc);
  res.json({ success: true, item: doc });
});
app.patch('/api/sales/docs/:id', (req, res) => {
  const item = DEMO_SALES_DOCS.find(d => d.id === req.params.id);
  if (item) Object.assign(item, req.body || {});
  res.json({ success: true, item });
});
app.delete('/api/sales/docs/:id', (req, res) => {
  const i = DEMO_SALES_DOCS.findIndex(d => d.id === req.params.id);
  if (i >= 0) DEMO_SALES_DOCS.splice(i, 1);
  res.json({ success: true });
});

app.get('/api/projects', (req, res) => res.json({ success: true, count: DEMO_PROJECTS.length, items: DEMO_PROJECTS }));
app.post('/api/projects', (req, res) => {
  const proj = { id: `P-${DEMO_PROJECTS.length + 10}`, ...(req.body || {}) };
  DEMO_PROJECTS.unshift(proj);
  res.json({ success: true, project: proj });
});
app.patch('/api/projects/:id', (req, res) => {
  const p = DEMO_PROJECTS.find(x => x.id === req.params.id);
  if (p) Object.assign(p, req.body || {});
  res.json({ success: true, project: p });
});
app.delete('/api/projects/:id', (req, res) => {
  const i = DEMO_PROJECTS.findIndex(x => x.id === req.params.id);
  if (i >= 0) DEMO_PROJECTS.splice(i, 1);
  res.json({ success: true });
});
app.get('/api/project-planning', (req, res) => res.json(DEMO_PLANNING));
app.patch('/api/project-planning/:id', (req, res) => {
  const row = DEMO_PLANNING.rows.find(r => r.id === req.params.id);
  if (row) Object.assign(row, req.body || {});
  res.json({ row });
});
app.post('/api/project-planning/bulk', (req, res) => res.json({ count: 0 }));
app.get('/api/project-workflow', (req, res) => res.json({ projects: DEMO_PROJECTS }));

// Fictional parts and prices only: the real price list stays on the office PC
const DEMO_PRICE_CATALOG = {
  source: 'Demo price list', priceDate: '2026-12-01',
  items: [
    { id: 'SP9001', kind: 'spare', code: 'DEMO 10 - BRK 001', name: 'Brake Coil Assembly', types: ['Demo Chain Hoist'], models: ['DEMO 10'], make: 'Demo', info: '', hsn: '84311090', price: 1000, stock: 'In Stock', days: 7, photo: '', note: '', options: [['Motor Make', [['Make A', 0], ['Make B', 500], ['Make C', -200]]]] },
    { id: 'SP9002', kind: 'spare', code: 'DEMO 10 - CHN 002', name: 'Load Chain', types: ['Demo Chain Hoist'], models: ['DEMO 10', 'DEMO 20'], make: 'Demo', info: '5 x 15', hsn: '84311090', price: 2000, stock: 'In Stock', days: 7, photo: '', note: '', options: [['Height of Lift', [['3m', 0], ['6m', 900]]]] },
    { id: 'SP9003', kind: 'spare', code: 'DEMO 20 - PND 003', name: '4 Way Pendant Assembly', types: ['Demo Chain Hoist'], models: ['DEMO 20'], make: 'Demo', info: '', hsn: '84311090', price: 3000, stock: 'Out of Stock', days: 7, photo: '', note: 'Demo note: confirm the cable length.', options: [] },
    { id: 'H901', kind: 'hoist', code: 'DEMO 10', name: '1000Kg Electric Chain Hoist - Single Fall (DEMO 10)', types: ['Demo Chain Hoist'], models: ['DEMO 10'], make: 'Demo', info: '1000Kg', hsn: '84251910', price: 50000, stock: '', days: 30, photo: '', note: '', options: [['Mounting', [['Hook', 0], ['Trolley', 5000]]], ['Travel', [['None', 0], ['Motorised', 7000]]]], blocked: [['Mounting', 'Hook', 'Travel', 'Motorised']] }
  ]
};
app.get('/api/price-catalog', (req, res) => res.json({ success: true, ...DEMO_PRICE_CATALOG }));

app.get('/api/services', (req, res) => {
  const svc = DEMO_LEADS.filter(l => l['Product Type'] === 'Service').map(l => ({
    Date: l.Date, Company: l['Company Name'], Service: l['Capacity / Specs'], Status: l['Inquiry Status'], Value: l['Quotation Shared Value'] || 0
  }));
  res.json({ total: svc.length, data: svc, source: 'demo' });
});
app.get('/api/design', (req, res) => {
  res.json({ total: DEMO_PROJECTS.length, data: DEMO_PROJECTS.map(p => ({ Project: p.projectName, Client: p.clientName, Status: p.status, Target: p.expectedDelivery })), source: 'demo' });
});
app.get('/api/design/handoffs', (req, res) => res.json({ count: DEMO_PROJECTS.length, handoffs: DEMO_PROJECTS }));
app.get('/api/accounts', (req, res) => {
  const inv = DEMO_SALES_DOCS.filter(d => d.docType === 'INVOICE').map(d => ({
    Date: d.date, Invoice: d.docNo, Customer: d.customer, Basic: d.basicValue, Gross: d.grossValue, Status: d.invoiceStatus
  }));
  res.json({ total: inv.length, data: inv, source: 'demo' });
});

app.get('/api/reminders/quotation-shared', (req, res) => res.json({ success: true, count: 0, leads: [] }));
app.get('/api/reminders/quotation-required', (req, res) => res.json({ success: true, count: 0, leads: [] }));
app.get('/api/activity/inbox', (req, res) => res.json({ success: true, count: 0, items: [] }));

app.listen(PORT, HOST, () => {
  console.log(`[DEMO] BI Hub fictional demo server listening on http://${HOST}:${PORT}`);
});
