# 📚 Malgudi Hub — Developer Guidebook

## Service quotations · December 2026

[Service RFQ walkthrough](docs/SERVICE.md) covers upload, attachment retry, manual entry, pricing, draft recovery and sharing checks. Use **Services → Upload RFQ** in BI Hub and select **Prepare quotation** on the saved row. In ERP choose **Service** for manual work. The customer sheet leads directly to Commercials and the final offer. Review service-specific payment, delivery, warranty and scope wording before issue. Equipment quotations retain their technical sheets.

### Review before marking as shared

1. Verify customer, date, reference, site and owner against the original RFQ.
2. Review the service price lines and the GST calculation. Confirm the saved draft reopens with the right amount.
3. Check that the PDF has no technical annexure or drawing reference. Verify actual delivery before marking as shared.
4. Refresh the service register and confirm the quotation number, status and pre-tax amount in the linked lead.
### From Zero to Full-Stack: Beginner → Advanced Code Walkthrough

> This guide teaches you exactly how the Malgudi Cranes BI Hub works — from first principles to advanced patterns. Useful for onboarding, interview prep, and deep understanding of real-world full-stack JavaScript.

---

## Daily operations

[Hub overview](README.md) · [Installation](SETUP_GUIDE.md) · [Compare totals](#compare-like-for-like-totals)

**Start everything:** on the host PC, double-click `Start_Malgudi.bat` in this folder (or `Start Malgudi Hub and ERP.bat` in the folder above it). It starts BI Hub, the ERP screens and the ERP backend, waits until all three are ready (about a minute), opens both in the browser and shows the address other office PCs should use. Sign in with your own account; passwords are not listed in these guides.

### Review an RFQ and prepare the quotation

1. In **Sales → RFQ Sheet**, check the customer, date, product, equipment details and lead owner. Merge only enquiries that are missing from the Lead Register. Record the resulting serial number.
2. The automatic RFQ email goes to internal Sales. It names the lead owner and includes the RFQ PDF when generation succeeds. If the attachment is missing, open the RFQ and use its PDF action. The internal alert does not confirm customer delivery.
3. Open **Lead Register** to edit the enquiry. Set **QUOTATION REQ.** when the offer is due. In **ERP System**, check the selected company and find the same serial number.
4. Save a draft, reopen it and check the PDF before sending. After sending, use **Mark as Shared**. Check the Hub status and shared value before GST. Direct references are excluded from numbered quotation counts.
5. When the PO arrives, verify the basic amount, currency, tax and total in Sales. Check the quotation reference before assigning the PO to Projects. Review the assigned project before making another assignment.

### Read the Lead Tracker

- Set the financial year and dates first. Narrow the results by owner, product, source, state or status. Reset extra filters before reconciling another view.
- Select **EOT Crane** for single-girder, double-girder and unspecified EOT records. Open the individual RFQ to check its subtype. Keep **LCS** separate from Goods Lift.
- The two KPI rows scroll together on a small screen. **This month** metrics use a monthly period. Use the quotations cards for follow-up. **Privacy Mode** blurs amount cards only. It does not anonymize records or exports.
- Each status bar shows a count and a share of the filtered leads. For example, 5 of 20 leads means 25%. Bar lengths compare counts with the largest stage. **Other / unset** flags unrecognized or missing values. Review those records in the register.
- The status options come from `frontend/shared/lead-stages.js`. Product grouping comes from `frontend/shared/product-categories.js`. Keep subtype selection in entry forms and use grouped values for reporting.

### Activity Inbox

The bell counts unread updates from the last 24 hours across your accessible modules. Above 99, hover over **99+** for the count. Open **All unread** for older records. Filter by module, open a single item to mark it seen or mark the displayed entries together. When more than 75 match, the second button marks every matching entry, including those outside the displayed list. Seen items are tracked per user in this browser on this site. A later update can reappear.

### Sync Quotes and ERP status

**Save Draft** in ERP updates a linked enquiry to **QUOTATION REQ.**. **Mark as Shared** records **QUOTATION SHARED** and the value before GST. Direct quotations skip this sync. Review the confirmation message. A draft alone does not send the quotation.

**Sync Quotes** in the Lead Register or Lead Tracker scans the configured shared folder on the Hub host when clicked. It uses the leading numeric quotation reference to link missing PDF and Word files. A PDF can also supply a missing quotation date. Verify the customer when two offers share a prefix. The scan does not send mail, upload the ERP PDF, change the lead stage or confirm delivery. Save the file to the configured folder before scanning. For a quotation shared outside ERP, confirm the status in Lead Register.

### Dispatch priority

In **Projects → Tracker**, the Priority badge follows expected dispatch. Red **High** covers overdue work and the next 7 days including today. Amber **Med** covers 8–14 days. Green **Low** starts at 15 days. **Done** covers completed, dispatched or closed projects. **No date** means the date is missing or invalid.

Hover over a badge to check the time remaining. Edit expected dispatch to recalculate it. The priority filter applies to the tracker, dashboard and project report selection. The team flag in Edit Project is stored separately. It cannot override the dispatch badge.

### Hand over a project

Open **Projects → Tracker**, choose the project and open **Technical sheet**. Add each equipment number and select its product before filling the sheet. Save the specifications and attachments, then select **Send to Design**. Use **Kickoff MoM** for meeting minutes and check that no commercial amounts appear in free-text notes before sharing.

Record general arrangement drawing decisions under **Design & approvals**. Attach marked-up revisions with instructions. Record customer approval before assigning manufacturing drawings. Use **Planning** to maintain dates and **Dashboard** to review workload and value. Check bought-out items separately.

### Display and access

Light mode runs from 06:00 up to 18:00 on the device clock. Dark mode covers the remaining hours. The theme button selects a temporary override until the next change. After sleep, bring the tab into focus. If two PCs differ, check their clocks and time zones. Use the sidebar arrows to collapse modules and scroll wide tables inside their panels. On a phone, tap **☰** at the top left to open the modules, and swipe tables sideways; the company name stays in view.

To install BI Hub or ERP as a phone app on the office Wi-Fi, see [Phone app](SETUP_GUIDE.md#-part-7--phone-app-office-wi-fi).

For office startup and backup, follow the ERP README. Keep a protected second backup away from the host. Use fictional records for training, screenshots and public demos.

## 📋 Table of Contents

**PART 1 — FOUNDATIONS (Beginner)**
1. [How a Web Server Works](#1-how-a-web-server-works)
2. [Project Boot Sequence](#2-project-boot-sequence)
3. [How the Frontend Loads](#3-how-the-frontend-loads)
4. [Understanding `nav.js` — The Master Brain](#4-understanding-navjs--the-master-brain)
5. [How the JSON Database Works](#5-how-the-json-database-works)

**PART 2 — CORE FEATURES (Intermediate)**
6. [How an RFQ Form Works End-to-End](#6-how-an-rfq-form-works-end-to-end)
7. [Authentication & Role-Based Access](#7-authentication--role-based-access)
8. [Lead CRUD — Add, Edit, Delete](#8-lead-crud--add-edit-delete)
9. [File Uploads — Quotations & POs](#9-file-uploads--quotations--pos)
10. [Excel Import with Column Mapping](#10-excel-import-with-column-mapping)

**PART 3 — ADVANCED PATTERNS (Advanced)**
11. [PDF Generation with PDFKit](#11-pdf-generation-with-pdfkit)
12. [The Order Workflow State Machine](#12-the-order-workflow-state-machine)
13. [Email OTP Authentication System](#13-email-otp-authentication-system)
14. [Chart.js Analytics Dashboard](#14-chartjs-analytics-dashboard)
15. [Cache Busting & Static File Serving](#15-cache-busting--static-file-serving)

**PART 4 — INTERVIEW PREP**
16. [Core Concepts to Know](#16-core-concepts-to-know)
17. [Common Interview Questions & Answers](#17-common-interview-questions--answers)
18. [Design Patterns Used in This Project](#18-design-patterns-used-in-this-project)
19. [What to Say About This Project in an Interview](#19-what-to-say-about-this-project-in-an-interview)

---

# PART 1 — FOUNDATIONS

---

## 1. How a Web Server Works

### The Big Picture

```
Browser (Chrome)              Server (Node.js)
      │                              │
      │  GET http://localhost:3000   │
      │ ───────────────────────────► │
      │                              │  → Looks for index.html
      │  ◄─────────────────────────  │  → Sends it back
      │  HTML page loads             │
      │                              │
      │  POST /api/leads  {data}     │
      │ ───────────────────────────► │
      │                              │  → Saves to JSON file
      │  ◄─────────────────────────  │  → Returns { success: true }
      │  Lead appears in list        │
```

### In This Project

The server (`backend/server.js`) does two things:
1. **Serves static files** (HTML, CSS, JS, images) from the `frontend/` folder
2. **Handles API routes** (data reads, writes, file uploads, PDF generation)

```js
// Serve all files from frontend/ folder
app.use(express.static(path.join(__dirname, '../frontend')));

// Handle API requests
app.get('/api/leads', (req, res) => { ... });
app.post('/api/leads', (req, res) => { ... });
```

> **Key insight**: There is NO separate frontend server. One Node.js server does everything.

---

## 2. Project Boot Sequence

When you run `node server.js`, here's exactly what happens:

```
1. Node.js starts
2. require() loads all modules:
   - express, cors, path, fs, xlsx, dotenv
   - ./leadDb    → JSON database engine
   - ./leadSync  → Excel helpers
   - ./notifier  → SMTP email
   - ./rfqPdf    → PDF generator
3. dotenv reads .env → loads SMTP credentials into process.env
4. Express app is created
5. Middleware is registered:
   - cors()              → allows browser requests
   - express.json()      → parses JSON request bodies
   - express.static()    → serves frontend files
6. All API routes are registered (GET/POST/PATCH/DELETE)
7. app.listen(3000)  → server starts accepting connections
8. Console: "Server running on port 3000"
```

**In code** (from `server.js`):
```js
require('dotenv').config();                    // Step 3
const app = express();                          // Step 4
app.use(cors());                                // Step 5
app.use(express.json({ limit: '50mb' }));       // Step 5
app.use(express.static('../frontend'));          // Step 5
// ... all routes ...                           // Step 6
app.listen(PORT, () => console.log(...));       // Step 7
```

> **Auto-start timeout note:** The ERP Spring Boot backend (started by `Start_Malgudi_AutoBoot.ps1`) needs ~45–60 seconds to initialize. The launcher waits up to 120 seconds for ports 3000, 5173, and 8080 to become ready before reporting success.

---

## 3. How the Frontend Loads

Every HTML page follows this pattern:

```html
<!-- 1. Load global styles -->
<link rel="stylesheet" href="shared/style.css?v=20261130i">

<!-- 2. Page content (no inline scripts) -->
<div id="app">...</div>

<!-- 3. Load the master brain last -->
<script src="shared/nav.js?v=20261130i"></script>
```

### Why `?v=20261130i`?

This is a **cache buster**. Browsers cache (save) JS/CSS files to load pages faster. When you update `nav.js`, the browser might still serve the old version from its cache.

Adding `?v=20261130i` (a version string) tricks the browser into treating it as a new file → forces a fresh download.

```
OLD: shared/nav.js?v=20261130h  → browser uses cached copy
NEW: shared/nav.js?v=20261130i  → browser downloads fresh copy
```

> **Interview Q**: *"How do you force browsers to reload updated JS files?"*  
> **A**: Cache busting via version query strings on the script `src` attribute.

---

## 4. Understanding `nav.js` — The Master Brain

`nav.js` is a **~3300-line single file** that handles:

| Responsibility | What It Does |
|---------------|-------------|
| **Authentication** | Staff login, role check, server session and tab username |
| **Left Sidebar** | Builds and renders the navigation menu |
| **All RFQ Forms** | HTML templates + data collection for EOT, Jib, Hoist, Monorail, LCS |
| **RFQ PDF** | Calls the backend PDF endpoint |
| **State Autocomplete** | 40 Indian states with fuzzy matching |
| **WhatsApp Integration** | Builds pre-filled WA message links |
| **Lead Modals** | Add/Edit Lead popup forms |
| **Incoming RFQ Inbox** | Polling + popup for new RFQs |

### How It's Organized (Mental Map)

```
nav.js
│
├── CONSTANTS
│   ├── USERS[]              — All staff accounts + roles + permissions
│   ├── RFQ_PRODUCT_GALLERY  — Images for each product's RFQ slider
│   └── MALGUDI_STATE_SUGGESTIONS — 40 states for autocomplete
│
├── AUTH FUNCTIONS
│   ├── initAuth()           — Called on page load; checks session
│   ├── doLogin()            — Validates username/password
│   ├── doLogout()           — Clears session
│   └── getUserRole()        — Returns current user's role
│
├── SIDEBAR FUNCTIONS
│   ├── buildSidebar()       — Renders left nav links
│   └── highlightActiveNav() — Marks current page link
│
├── RFQ FORM FUNCTIONS
│   ├── buildTailoredRfqHtml()      — Builds the full RFQ modal HTML
│   ├── switchRfqEquipType()        — Switches between EOT/Jib/Hoist tabs
│   ├── collectTailoredRfqData()    — Reads all form values
│   ├── renderRfqGallerySlide()     — Shows product image slider
│   ├── stepRfqGallery()            — Next/prev image navigation
│   ├── downloadTailoredRfqPdf()    — Downloads RFQ as PDF
│   └── onStateInputSuggest()       — State autocomplete handler
│
├── LEAD MODAL FUNCTIONS
│   ├── openAddLeadModal()          — Opens the Add Lead form
│   ├── submitAddLead()             — POSTs new lead to API
│   └── populateStaffRfqModalFromLead() — Loads saved lead into RFQ form
│
└── UTILITY FUNCTIONS
    ├── getVal(id)           — Safe document.getElementById().value
    ├── setStaffSelectVal()  — Sets a <select> value with fuzzy match
    └── renderScopeSelectCell() — Builds Customer/Vendor scope dropdowns
```

### The `getVal` Pattern

Throughout `nav.js`, instead of:
```js
document.getElementById('staff_rfq_swl').value
```

They use:
```js
function getVal(id) {
  const el = document.getElementById(`${prefix}_${id}`);
  return el ? el.value.trim() : '';
}
```

This is safer (no crash if element doesn't exist) and shorter.

---

## 5. How the JSON Database Works

### Why JSON instead of MySQL / MongoDB?

This app runs **on a local Windows PC** (no cloud). A file-based JSON database:
- ✅ Zero setup (no database server to install)
- ✅ Works offline
- ✅ Easy to back up (just copy the file)
- ✅ Human-readable

### The Database File

`backend/data/lead_tracker_db.json`:
```json
{
  "leads": [
    {
      "id": "lead_1234567890",
      "srNo": 2890,
      "fy": "2026-2027",
      "date": "2026-11-30",
      "companyName": "ABC Industries",
      "contactPerson": "Rahul Sharma",
      "phone": "9876543210",
      "email": "rahul@abc.com",
      "location": "Pune",
      "state": "Maharashtra",
      "productType": "Double Girder EOT Crane",
      "capacitySpecs": "10T x 15m Span x 6m HOL",
      "inquiryStatus": "QUOTATION SHARED",
      "leadSource": "IndiaMART",
      "leadOwner": "SALES",
      "quotationNo": "MCE/Q/2890",
      "quotationValue": 850000,
      "orderValue": 0,
      "rfqDetails": { ... },
      "createdAt": "2026-11-30T09:00:00.000Z",
      "updatedAt": "2026-11-30T12:00:00.000Z"
    }
  ],
  "_meta": {
    "lastSrNo": 2890,
    "lastImportBatchId": "batch_xyz"
  }
}
```

### CRUD Operations (from `leadDb.js`)

**Read all leads:**
```js
function getLeads(fy) {
  const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  if (!fy) return db.leads;
  return db.leads.filter(l => l.fy === fy);
}
```

**Add a lead:**
```js
function addLead(leadData) {
  const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  const newSr = (db._meta.lastSrNo || 0) + 1;
  const lead = {
    id: `lead_${Date.now()}`,
    srNo: newSr,
    ...leadData,
    createdAt: new Date().toISOString()
  };
  db.leads.push(lead);
  db._meta.lastSrNo = newSr;
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  return lead;
}
```

**Update a lead:**
```js
function updateLead(idOrSr, updates) {
  const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  const idx = db.leads.findIndex(l => l.id === idOrSr || String(l.srNo) === String(idOrSr));
  if (idx === -1) return null;
  db.leads[idx] = { ...db.leads[idx], ...updates, updatedAt: new Date().toISOString() };
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  return db.leads[idx];
}
```

> **Key pattern**: Read → Modify → Write back. This is called **read-modify-write**.

---

# PART 2 — CORE FEATURES

---

## 6. How an RFQ Form Works End-to-End

A customer fills a form on the website. Here's the complete journey:

```
Step 1: Customer opens website (index.html)
   ↓
Step 2: Clicks "Get a Quote" on a product card
   ↓
Step 3: RFQ modal opens
   - buildTailoredRfqHtml() generates the form HTML
   - renderRfqGallerySlide() shows product image
   - switchRfqEquipType() shows the right tab (EOT/Jib/Hoist etc.)
   ↓
Step 4: Customer fills form + picks Customer/Vendor Scope for each item
   ↓
Step 5: Clicks "Submit RFQ"
   - collectTailoredRfqData() reads all form values
   - Sends POST /api/rfq with the data
   ↓
Step 6: Server (server.js) receives POST /api/rfq
   - Saves to incoming_rfqs.json
   - Writes to RFQ.xlsx
   - Calls notifier.sendEmailNotifications()
      → Email to sales@malgudicranes.com (internal alert)
      → Acknowledgment email to customer
   - Returns { success: true, srNo: 2891 }
   ↓
Step 7: Customer sees "Thank you" + WhatsApp confirm button
   ↓
Step 8: Sales team sees popup in Lead Tracker
   - Clicks "Move to Lead Tracker as NEW"
   - POST /api/rfqs/pending/move → creates a lead in lead_tracker_db.json
```

### The RFQ Form HTML Structure

```html
<!-- Product Image Slider (top) -->
<div class="rfq-product-slider">
  <div class="rfq-slider-thumb" id="rfq_gallery_img"></div>
  <div class="rfq-slider-nav">
    <button onclick="stepRfqGallery(-1)">◀</button>
    <span id="rfq_gallery_counter">1 / 2</span>
    <button onclick="stepRfqGallery(1)">▶</button>
  </div>
</div>

<!-- Equipment Type Tabs -->
<div class="rfq-tabs">
  <button onclick="switchRfqEquipType('eot')">EOT Crane</button>
  <button onclick="switchRfqEquipType('jib')">Jib Crane</button>
  <button onclick="switchRfqEquipType('hoist')">Hoist</button>
  <button onclick="switchRfqEquipType('monorail')">Monorail</button>
  <button onclick="switchRfqEquipType('kbk')">LCS</button>
</div>

<!-- Panel for each type (only one shown at a time) -->
<div id="staff_rfq_panel_eot" class="rfq-panel"> ... </div>
<div id="staff_rfq_panel_jib" class="rfq-panel" style="display:none"> ... </div>
```

### Customer Scope / Vendor Scope

Every scope line uses a `<select>` dropdown:
```js
function renderScopeSelectCell(id, defaultVal) {
  return `<select id="${id}" class="scope-sel">
    <option value="Customer Scope">Customer Scope</option>
    <option value="Vendor Scope">Vendor Scope</option>
  </select>`;
}
```

---

## 7. Authentication & Role-Based Access

### How staff sign-in works

1. The sign-in form calls `signInHubStaff` in `frontend/shared/nav.js`. The server checks `POST /api/hub/login` against its user store.
2. On success the server starts a staff session. The browser stores the username in `sessionStorage.mg_user` for navigation. A cached user profile is separate from the server session.
3. The sidebar uses the account's page permissions. Check protected API permissions separately when testing each role.
4. Sign out through the profile control. The Hub calls `POST /api/hub/logout` and clears the browser's session marker. Sign in again if the server restarts.

---

## 8. Lead CRUD — Add, Edit, Delete

### Add Lead (Full Flow)

**Frontend** (`nav.js`):
```js
async function submitAddLead() {
  const data = {
    companyName: document.getElementById('lead_company').value,
    phone: document.getElementById('lead_phone').value,
    productType: document.getElementById('lead_product').value,
    // ... more fields
  };
  
  const res = await fetch('/api/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  
  const result = await res.json();
  if (result.success) {
    showToast('Lead added: Sr #' + result.lead.srNo);
    refreshLeadTable();
  }
}
```

**Backend** (`server.js`):
```js
app.post('/api/leads', (req, res) => {
  try {
    const lead = leadDb.addLead(req.body);
    res.json({ success: true, lead });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
```

**Database** (`leadDb.js`):
```js
function addLead(data) {
  const db = readDb();                    // Read JSON file
  const srNo = (db._meta.lastSrNo || 0) + 1;
  const lead = { id: `lead_${Date.now()}`, srNo, fy: getCurrentFY(), ...data };
  db.leads.unshift(lead);                 // Add to beginning (newest first)
  db._meta.lastSrNo = srNo;
  writeDb(db);                            // Write JSON file
  return lead;
}
```

### PATCH (Partial Update)

The `PATCH` method updates only specified fields — you don't have to send the whole lead:

```js
// Frontend: only send what changed
await fetch(`/api/leads/${lead.id}`, {
  method: 'PATCH',
  body: JSON.stringify({ inquiryStatus: 'QUOTATION SHARED' })
});

// Backend: merge with existing
app.patch('/api/leads/:id', (req, res) => {
  const updated = leadDb.updateLead(req.params.id, req.body);
  res.json({ success: true, lead: updated });
});
```

> **Interview Q**: *"What's the difference between PUT and PATCH?"*  
> **A**: `PUT` replaces the entire resource. `PATCH` applies a partial update — only the fields you send.

---

## 9. File Uploads — Quotations & POs

Instead of using `multipart/form-data` (`multer`), this project handles file uploads using **Base64 Data URLs inside JSON** (`express.json({ limit: '50mb' })`).

### Why Base64 JSON Here?
- Zero extra upload middleware dependencies
- Keeps every API endpoint consistent (`application/json`)
- Easy to send metadata (`fileName`, `year`, `isRevision`) alongside the file in one JSON object

### Frontend: Converting a File to Base64 Data URL

```js
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result); // "data:application/pdf;base64,JVBERi0x..."
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function uploadQuotationFile(idOrSr, fileInput) {
  const file = fileInput.files[0];
  const dataUrl = await readFileAsDataUrl(file);

  const res = await fetch(`/api/leads/${idOrSr}/quotation-file`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dataUrl,
      fileName: file.name,
      year: '2026-2027'
    })
  });
  return res.json();
}
```

### Backend: Decoding & Saving the File (`server.js` + `leadDb.js`)

```js
// server.js
app.use(express.json({ limit: '50mb' })); // Allows large base64 payloads

app.post('/api/leads/:idOrSr/quotation-file', async (req, res) => {
  const { dataUrl, fileName, filename, year, isRevision } = req.body;
  const updated = await leadDb.attachQuotationFile(
    req.params.idOrSr,
    dataUrl,
    fileName || filename,
    year || '2026-2027',
    Boolean(isRevision)
  );
  if (!updated) return res.status(404).json({ error: 'Lead not found' });
  res.json({ success: true, lead: updated, fileName: updated['Quotation File Name'] });
});
```

Inside `leadDb.js`, the Base64 string is stripped of its `data:...;base64,` prefix, converted to a binary `Buffer` via `Buffer.from(base64Str, 'base64')`, written to disk (`backend/data/quotations/` or the shared `Y:\` drive if mounted), and parsed with **`pdf-parse`** to automatically extract quotation details!

> **Interview Bonus — Base64 JSON vs `multer` (`multipart/form-data`)**:  
> Base64 increases payload size by ~33% and buffers the whole file in memory, which is fine for PDFs/POs under 50 MB in an internal tool. For huge files (videos, 100 MB+ archives) in public apps, you'd use **`multer`** with `multipart/form-data` streaming to disk or S3 so RAM doesn't spike.

---

## 10. Excel Import with Column Mapping

This handles importing IndiaMART / TradeIndia Excel exports which have different column names.

### The Problem

| IndiaMART Column | TradeIndia Column | Our DB Field |
|-----------------|-------------------|-------------|
| `Buyer Name` | `Company` | `companyName` |
| `Mobile` | `Phone Number` | `phone` |
| `Requirement` | `Product Detail` | `productType` |

### The Solution: Column Mapping UI

1. User uploads the Excel file
2. Frontend reads headers using **SheetJS** (client-side):
   ```js
   const workbook = XLSX.read(arrayBuffer, { type: 'array' });
   const sheet = workbook.Sheets[workbook.SheetNames[0]];
   const headers = XLSX.utils.sheet_to_json(sheet, { header: 1 })[0];
   ```
3. Shows a mapping UI: "Which column is Company Name?" → dropdown of Excel headers
4. User confirms the mapping
5. Sends `{ columnMap: { companyName: 'Buyer Name', phone: 'Mobile', ... } }` to backend
6. Backend applies the mapping, normalizes phones, skips duplicates

### Phone Normalization

```js
function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');  // Keep only digits
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);  // 919876543210 → 9876543210
  if (digits.length === 11 && digits.startsWith('0'))  return digits.slice(1);  // 09876543210 → 9876543210
  return digits.length >= 10 ? digits : raw;             // 10-digit → keep as-is
}
```

---

# PART 3 — ADVANCED PATTERNS

---

## 11. PDF Generation with PDFKit

`rfqPdf.js` generates a professional A4 letterheaded RFQ PDF entirely in Node.js.

### How PDFKit Works

```js
const PDFDocument = require('pdfkit');

function renderRfqSheetPdfBuffer(data) {
  return new Promise((resolve, reject) => {
    // 1. Create document
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 34, bottom: 20, left: 34, right: 34 },
      bufferPages: true  // Don't flush until we call end()
    });
    
    // 2. Collect chunks into a buffer
    const chunks = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    
    // 3. Draw content
    doc.image(LOGO_PATH, 34, 10, { width: 60 });         // Logo
    doc.fontSize(16).text('MALGUDI CRANES', 100, 20);    // Company name
    doc.moveTo(34, 80).lineTo(561, 80).stroke();          // Horizontal line
    
    // 4. Table of specs
    specRows.forEach((row, i) => {
      const y = 150 + (i * 20);
      doc.text(row.label, 34, y);
      doc.text(row.value, 250, y);
    });
    
    // 5. Footer (lineBreak:false prevents extra page)
    doc.fontSize(8).text('Terms & Conditions...', 34, 800, { lineBreak: false });
    
    // 6. Finalize
    doc.end();
  });
}
```

### Sending the PDF to Browser

```js
app.post('/api/rfq/pdf', async (req, res) => {
  const buffer = await rfqPdf.renderRfqSheetPdfBuffer(req.body);
  
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'attachment; filename="RFQ_Sheet.pdf"',
    'Content-Length': buffer.length
  });
  res.send(buffer);
});
```

### Frontend: Triggering Download

```js
async function downloadTailoredRfqPdf(data) {
  const res = await fetch('/api/rfq/pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  
  const blob = await res.blob();                           // Raw binary data
  const url = URL.createObjectURL(blob);                   // Temporary browser URL
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Malgudi_RFQ_Sheet.pdf';
  a.click();                                               // Trigger download
  URL.revokeObjectURL(url);                                // Clean up
}
```

---

## 12. The Order Workflow State Machine

A **state machine** is a system where something can only be in one state at a time, and transitions between states are controlled.

### States and Transitions

```
                   ┌─────────┐
                   │   NEW   │  ← Lead registered
                   └────┬────┘
                        │ send quotation request
                   ┌────▼────────────┐
                   │ QUOTATION REQ.  │  ← Customer asked for price
                   └────┬────────────┘
                        │ quotation sent
                   ┌────▼────────────┐
                   │QUOTATION SHARED │  ← Quote sent to customer
                   └────┬────────────┘
                        │ order received
                   ┌────▼────┐
                   │   WIN   │  ← 🎉 Order confirmed
                   └────┬────┘
                        │ upload Supply PO + Installation PO
                   ┌────▼─────────────────┐
                   │ Assigned to Project  │
                   └────┬─────────────────┘
                        │
                   ┌────▼─────────────────┐
                   │ Assigned to Design   │  ← Design sees: Tech specs only
                   └────┬─────────────────┘
                        │
                   ┌────▼─────────────────┐
                   │ Assigned to Service  │
                   └────┬─────────────────┘
                        │
                   ┌────▼──────────────────┐
                   │ Dispatched & Billed   │  ← Done ✅
                   └───────────────────────┘
```

### The Workflow API

```js
app.patch('/api/leads/:id/workflow', (req, res) => {
  const { stage } = req.body;
  
  const VALID_TRANSITIONS = {
    'WIN':                  'Assigned to Project',
    'Assigned to Project':  'Assigned to Design',
    'Assigned to Design':   'Assigned to Service',
    'Assigned to Service':  'Dispatched & Billed'
  };
  
  const lead = leadDb.getLead(req.params.id);
  const nextStage = VALID_TRANSITIONS[lead.inquiryStatus];
  
  if (!nextStage) return res.status(400).json({ error: 'Invalid transition' });
  
  leadDb.updateLead(req.params.id, { inquiryStatus: nextStage });
  res.json({ success: true, newStage: nextStage });
});
```

### Design Team Data Isolation

The Design module only gets technical data — PO files and financial values are **deliberately stripped**:

```js
app.get('/api/design/handoffs', (req, res) => {
  const leads = leadDb.getLeads().filter(l =>
    ['Assigned to Design', 'Assigned to Service'].includes(l.inquiryStatus)
  );
  
  // Strip sensitive financial/PO data
  const safe = leads.map(l => ({
    srNo: l.srNo,
    companyName: l.companyName,
    productType: l.productType,
    capacitySpecs: l.capacitySpecs,
    rfqDetails: l.rfqDetails,         // ✅ Tech specs
    // quotationFile: OMITTED         // ❌ No quotation
    // supplyPoFile: OMITTED          // ❌ No PO files
    // quotationValue: OMITTED        // ❌ No money values
    // orderValue: OMITTED            // ❌ No money values
  }));
  
  res.json(safe);
});
```

---

## 13. Email OTP Authentication System

### How It Works

```
1. Staff clicks "📧 Sign In with Free Email OTP"
2. Frontend: POST /api/auth/send-otp  { email: 'sales@malgudicranes.com' }
3. Backend (notifier.js):
   a. Generate 6-digit code: Math.floor(100000 + Math.random() * 900000)
   b. Store in memory: otpStore[email] = { code, expiresAt: Date.now() + 10*60*1000 }
   c. Send email via Nodemailer:
      To: sales@malgudicranes.com
      Subject: "Your Malgudi Hub Login Code: 847291"
      Body: "Your OTP is 847291. Valid for 10 minutes."
4. Staff enters the 6 digits
5. Frontend: POST /api/auth/verify-otp  { email, otp: '847291' }
6. Backend:
   a. Check otpStore[email].code === otp
   b. Check not expired
   c. If valid: return { success: true, user: {...} }
   d. Delete OTP from store (single use)
7. Frontend sets the staff username in sessionStorage after successful verification
```

### OTP Store (In-Memory)

```js
const otpStore = {};  // { email: { code, expiresAt } }

app.post('/api/auth/send-otp', async (req, res) => {
  const { email } = req.body;
  const user = USERS.find(u => u.email === email);
  if (!user) return res.status(404).json({ error: 'Email not found' });
  
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  otpStore[email] = { code, expiresAt: Date.now() + 10 * 60 * 1000 };
  
  await notifier.sendOtpEmail(email, code);
  res.json({ success: true, message: 'OTP sent' });
});

app.post('/api/auth/verify-otp', (req, res) => {
  const { email, otp } = req.body;
  const record = otpStore[email];
  
  if (!record) return res.status(400).json({ error: 'No OTP sent' });
  if (Date.now() > record.expiresAt) return res.status(400).json({ error: 'OTP expired' });
  if (record.code !== otp) return res.status(400).json({ error: 'Invalid OTP' });
  
  delete otpStore[email];  // Single use
  const user = USERS.find(u => u.email === email);
  res.json({ success: true, user });
});
```

> **Interview Q**: *"What are the security risks of this OTP system?"*  
> **A**: OTPs are stored in memory (lost on server restart), no rate limiting (brute-force possible), and 6-digit codes have 1,000,000 possibilities but short 10-minute window helps. For production: use a DB, add rate limiting (`express-rate-limit`), and log attempts.

---

## 14. Chart.js Analytics Dashboard

The Lead Tracker renders interactive charts using **Chart.js**.

### How a Chart is Built

```js
// 1. Get the canvas element
const ctx = document.getElementById('statusChart').getContext('2d');

// 2. Prepare data
const leads = await fetchLeads();
const statusCounts = {};
leads.forEach(l => {
  statusCounts[l.inquiryStatus] = (statusCounts[l.inquiryStatus] || 0) + 1;
});

// 3. Create the chart
const chart = new Chart(ctx, {
  type: 'doughnut',
  data: {
    labels: Object.keys(statusCounts),
    datasets: [{
      data: Object.values(statusCounts),
      backgroundColor: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444']
    }]
  },
  options: {
    responsive: true,
    plugins: {
      legend: { position: 'bottom' },
      tooltip: {
        callbacks: {
          label: (ctx) => `${ctx.label}: ${ctx.raw} leads`
        }
      }
    }
  }
});
```

### FY (Financial Year) Switcher

India's financial year runs **April to March**:
```js
function getCurrentFY() {
  const now = new Date();
  const year = now.getFullYear();
  // If month >= April (index 3), current FY started this year
  return now.getMonth() >= 3 ? `${year}-${year + 1}` : `${year - 1}-${year}`;
}
// November 2026 → "2026-2027"
// February 2027 → "2026-2027"
// April 2027   → "2027-2028"
```

---

## 15. Cache Busting & Static File Serving

### Why This Matters

When you update `nav.js`, the browser might show the old version for hours or days because it cached it.

**Without cache busting:**
```
You update nav.js at 2pm.
User opens the page at 3pm.
Browser says: "I have nav.js cached from 11am, I'll use that."
User sees broken/old UI. 😱
```

**With cache busting:**
```
You change: nav.js?v=20261130h → nav.js?v=20261130i
Browser says: "I've never seen nav.js?v=20261130i before, let me download it fresh."
User sees updated UI. ✅
```

### Version String Convention

This project uses `v=YYYYMMDD + letter`:
```
v=20261130a  ← First change on Nov 30, 2026
v=20261130b  ← Second change that day
...
v=20261130i  ← 9th change that day (current)
```

### Express Static File Caching

```js
// By default, Express caches static files in the browser for 1 day
app.use(express.static('../frontend'));

// You can control this:
app.use(express.static('../frontend', {
  maxAge: '1d',    // Cache for 1 day
  etag: true       // Enable ETag (hash-based cache validation)
}));

// API routes should NEVER be cached:
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
```

---

# PART 4 — INTERVIEW PREP

---

## 16. Core Concepts to Know

### JavaScript (ES6+)

| Concept | Used In This Project |
|---------|---------------------|
| `async/await` | Every API call in nav.js |
| `fetch()` | All REST API calls to backend |
| `Promise` | PDF generation in rfqPdf.js |
| Arrow functions `() => {}` | Everywhere |
| Destructuring `const { a, b } = obj` | API response handling |
| Template literals `` `Hello ${name}` `` | HTML generation in nav.js |
| `Array.filter()` | Filtering leads by FY, status |
| `Array.map()` | Transforming lead arrays |
| `Array.find()` | Finding user by username |
| Spread operator `{ ...obj, ...updates }` | Merging lead updates |
| `localStorage` | Browser preferences and cached profiles |
| `FileReader.readAsDataURL()` | Converting uploaded PDFs/POs to Base64 |

### Node.js / Express

| Concept | Used In This Project |
|---------|---------------------|
| CommonJS modules (`require`/`module.exports`) | All backend files |
| Express routing (`app.get`, `app.post`) | server.js |
| Middleware (`app.use`) | cors, json parser, static, auth |
| `req.body` | POST/PATCH request data |
| `req.params` | `:id` in route paths |
| `req.query` | `?year=2026-2027` in URLs |
| `fs.readFileSync/writeFileSync` | JSON database reads/writes |
| `path.join` | Cross-platform file paths |
| `pdfkit` / `pdf-parse` | PDF generation & PDF text extraction |
| `nodemailer` | Sending emails |
| `dotenv` | Environment variables |
| `Buffer` | PDF binary data |

### HTTP

| Concept | Description |
|---------|-------------|
| `GET` | Read data (safe, cacheable) |
| `POST` | Create new data |
| `PATCH` | Partial update |
| `DELETE` | Remove data |
| Status `200` | OK |
| Status `201` | Created |
| Status `400` | Bad Request (client error) |
| Status `404` | Not Found |
| Status `500` | Internal Server Error |
| `Content-Type: application/json` | Sending JSON |
| `Content-Type: multipart/form-data` | Sending files |

---

## 17. Common Interview Questions & Answers

### JavaScript Fundamentals

**Q: What is the event loop in Node.js?**
> Node.js is single-threaded but handles thousands of concurrent connections via the **event loop**. I/O operations (file reads, DB queries, network calls) are offloaded to the OS. When they complete, their callbacks are queued and the event loop picks them up. This is why `fs.readFileSync` blocks the whole server (bad!) while `fs.readFile(callback)` or `await fs.promises.readFile()` does not.
>
> In this project, we use `readFileSync` for the JSON DB since it's a local file (fast, < 1ms) and the app is single-user. For a multi-user production app, we'd use async file I/O.

---

**Q: What is `async/await` and how does it work?**
> `async/await` is syntactic sugar over Promises. An `async` function always returns a Promise. `await` pauses execution inside that function until the awaited Promise resolves, without blocking the event loop.
>
> ```js
> // With Promises:
> fetch('/api/leads')
>   .then(res => res.json())
>   .then(data => console.log(data))
>   .catch(err => console.error(err));
>
> // With async/await (same thing, cleaner):
> try {
>   const res = await fetch('/api/leads');
>   const data = await res.json();
>   console.log(data);
> } catch (err) {
>   console.error(err);
> }
> ```

---

**Q: What's the difference between `==` and `===`?**
> `==` does type coercion (`'5' == 5` is `true`). `===` checks both value and type (`'5' === 5` is `false`). Always use `===` to avoid subtle bugs. In this project we always use `===`.

---

### Node.js / Express

**Q: What is middleware in Express?**
> Middleware is a function that runs between receiving a request and sending a response. It has the signature `(req, res, next)`. It can modify `req`/`res`, end the response, or call `next()` to pass control to the next middleware.
>
> In this project:
> ```js
> // cors() — adds CORS headers to every response
> app.use(cors());
>
> // express.json() — parses JSON request body into req.body
> app.use(express.json());
>
> // Custom: disable caching for all /api routes
> app.use('/api', (req, res, next) => {
>   res.set('Cache-Control', 'no-store');
>   next();  // Don't forget this or the request hangs!
> });
> ```

---

**Q: How do you handle errors in Express?**
> Express has a special 4-argument middleware for errors:
> ```js
> app.use((err, req, res, next) => {
>   console.error(err.stack);
>   res.status(500).json({ error: err.message });
> });
> ```
> You trigger it by calling `next(err)` in any route. In this project, most routes use try/catch and return error responses directly.

---

### Database & Storage

**Q: Why use a JSON file as a database instead of MySQL?**
> For this internal tool running on a single office PC:
> - **No setup**: JSON file works out of the box — no DB server to install or manage
> - **No dependencies**: Just `fs.readFileSync` — no DB driver, no connection pooling
> - **Offline-first**: Works with no internet
> - **Easy backup**: Just copy the file
>
> The trade-offs: no transactions, no concurrent write safety, slow for 100k+ records, no SQL queries. For a web app with many users, we'd use PostgreSQL or MongoDB.

---

**Q: What is CORS and why do you need it?**
> **CORS (Cross-Origin Resource Sharing)** is a browser security policy. By default, a browser blocks a webpage from making API calls to a *different* domain/port than the one it loaded from.
>
> Example: `http://localhost:3000` (page) trying to call `http://localhost:4000` (API) → **blocked**.
>
> The server allows it by sending the header `Access-Control-Allow-Origin: *`. In Express:
> ```js
> const cors = require('cors');
> app.use(cors());   // Allows all origins (fine for internal apps)
> ```
> For production, restrict to your domain:
> ```js
> app.use(cors({ origin: 'https://malgudicranes.com' }));
> ```

---

**Q: What is the difference between REST and GraphQL?**
> **REST**: Resources are URLs. You have multiple endpoints (`/api/leads`, `/api/leads/:id`). The server decides what data you get.
>
> **GraphQL**: One endpoint (`/graphql`). The client writes a query specifying exactly what fields it wants. More flexible but more complex.
>
> This project uses **REST** — simpler, more appropriate for a small internal tool.

---

### Security

**Q: How do you prevent SQL injection?**
> This project uses a JSON file, not SQL, so SQL injection isn't applicable. For SQL:
> - **Never** concatenate user input into SQL strings
> - Use **parameterized queries**: `db.query('SELECT * FROM leads WHERE id = ?', [id])`
> - Or use an ORM like **Prisma** or **Sequelize** which handle this automatically

---

**Q: What is XSS and how do you prevent it?**
> **XSS (Cross-Site Scripting)**: An attacker injects malicious JavaScript into your page (e.g., via a lead's company name that contains `<script>alert('hacked')</script>`).
>
> Prevention:
> - **Escape HTML** before rendering user data: use `textContent` instead of `innerHTML`
> - Use a Content Security Policy (CSP) header
> - In this project, most UI uses `element.textContent = value` (safe) rather than `.innerHTML = value` (dangerous)

---

## 18. Design Patterns Used in This Project

| Pattern | Where Used | Description |
|---------|-----------|-------------|
| **Module Pattern** | `leadDb.js`, `notifier.js`, `rfqPdf.js` | Each file exports a set of functions — separation of concerns |
| **Middleware Chain** | `server.js` | Express `app.use()` chains that process requests in sequence |
| **State Machine** | Order workflow | Leads move through defined states with controlled transitions |
| **Observer / Event** | PDFKit | `doc.on('data', ...)` — event-driven streaming |
| **Factory Function** | `renderRfqGallerySlide()` | Generates HTML dynamically based on parameters |
| **Strategy Pattern** | `collectTailoredRfqData()` | Different data collection logic per equipment type (`if type === 'eot'` vs `'jib'` vs `'hoist'`) |
| **Singleton** | `otpStore` | One in-memory OTP store for the whole server process |
| **Read-Modify-Write** | `leadDb.js` | Load JSON → modify → save back (atomic-ish for single user) |

---

## 19. What to Say About This Project in an Interview

### 30-Second Elevator Pitch

> *"I built a full-stack business intelligence and lead management system for a crane manufacturing company. It's a Node.js/Express backend serving vanilla HTML/JS frontend — no framework — with a JSON file database, Chart.js dashboards, automated email notifications, PDF generation with letterhead, and an Excel import tool for IndiaMART leads. The whole thing runs on-premises via Cloudflare Tunnel for zero-cost HTTPS. I've iteratively added features like role-based access control, an RFQ PDF generator, state autocomplete, product image sliders, and an order-to-delivery workflow state machine."*

### Key Technical Talking Points

1. **Architecture decision**: *"I chose vanilla JS over React/Vue because this is a single-user internal tool. Zero build step, zero dependency maintenance, instant load times."*

2. **Database choice**: *"I used a JSON file DB instead of MySQL because it's an offline-first tool on a local PC. I designed the read-modify-write pattern to be safe for single-user access."*

3. **PDF generation**: *"I used PDFKit on the server to generate letterheaded technical RFQ PDFs. The main challenge was keeping it to exactly one A4 page — I solved it with `lineBreak: false` on footer text and careful margin tuning."*

4. **Security**: *"The Design team endpoint strips all PO files and financial values — they only see technical specs. The Hub uses a server session and an HTTP-only staff cookie."*

5. **Iterative development**: *"I added features incrementally — cache busters ensure users always get the latest JS/CSS without clearing browser cache manually."*

### Questions They Might Ask You

- *"How would you scale this if 100 users needed to use it simultaneously?"*
  > Switch to PostgreSQL or MongoDB, use proper async file I/O, add an authentication layer with JWT, deploy on a cloud server.

- *"How would you add real-time updates (live lead notifications)?**
  > Use **WebSockets** (`socket.io`) or **Server-Sent Events (SSE)** so the server can push updates to browsers without polling.

- *"What would you do differently if you rebuilt this from scratch?"*
  > Use a proper DB from day one, TypeScript for type safety, React for the UI, and JWT authentication.

---

## 🎯 Quick Reference Cheatsheet

```js
// ── FETCH API ───────────────────────────────────────────
const data = await (await fetch('/api/leads?year=2026-2027')).json();

await fetch('/api/leads', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ companyName: 'ABC Ltd' })
});

// ── FILE UPLOAD (BASE64 DATA URL) ───────────────────────
const reader = new FileReader();
reader.onload = () => fetch('/api/leads/123/quotation-file', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ dataUrl: reader.result, fileName: file.name })
});
reader.readAsDataURL(input.files[0]);

// ── LOCALSTORAGE ─────────────────────────────────────────
localStorage.setItem('key', JSON.stringify(obj));
const obj = JSON.parse(localStorage.getItem('key') || '{}');
localStorage.removeItem('key');

// ── ASYNC/AWAIT + ERROR HANDLING ─────────────────────────
try {
  const result = await someAsyncOperation();
} catch (err) {
  console.error('Failed:', err.message);
}

// ── EXPRESS ROUTE TEMPLATE ───────────────────────────────
app.post('/api/resource', async (req, res) => {
  try {
    const result = await doSomething(req.body);
    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── INDIA FINANCIAL YEAR ─────────────────────────────────
function getCurrentFY() {
  const now = new Date();
  const y = now.getFullYear();
  return now.getMonth() >= 3 ? `${y}-${y+1}` : `${y-1}-${y}`;
}

// ── PHONE NORMALIZATION ───────────────────────────────────
const digits = phone.replace(/\D/g, '');
const normalized = digits.startsWith('91') && digits.length === 12
  ? digits.slice(2) : digits;
```

---

## 20. Sales, PO, Invoice, RFQ & Accounts Updates (`sales.html`, `salesDocs.js`, `accounts.html`)

The Sales & Marketing platform runs **100% on your PC server's JSON datastore** (`backend/data/sales_docs.json`, `lead_tracker_db.json`, `incoming_rfqs.json`) with `Cache-Control: no-store` for instant multi-PC updates:

1. **Grouped Navigation & Global Table Tools (`frontend/shared/nav.js`):**
   - **📣 Marketing** group: `RFQ Sheet` (`rfq.html`) and `Lead Register` (`lead-register.html`).
   - **💹 Sales** group: `Sales Overview` (`sales.html`, containing `📑 PO` and `🧾 Invoice` tabs inside it), `Lead Tracker`, `Lead Register`, and `RFQ Sheet`.
   - Global `<input type="date">` popup calendar (`initGlobalDatePickers()`) and global Excel-style **Column Header Sort (`↕`) + Filter (`▾`)** popovers (`initGlobalTableHeaderTools()`).
2. **PO & Invoice Register (`backend/salesDocs.js` + `backend/data/sales_docs.json`):**
   - Reconciled FY 2026–27 POs (`OPEN`, `PARTIALLY CLOSED` with pending/billed amounts, `CLOSED`, `STATUS UPDATE`) and Tally Invoices (`MCE` & `MA`).
   - Tally Tax Invoice + e-Way Bill PDF extraction (`parseSalesDocFile`), bulk CSV/Excel import (`/api/sales/docs/bulk-import`), single/multi-PO drag-drop upload, inline PDF Preview (`#sdPreviewOverlay`) before download, and one-click `📤 PDF` / `🧾 Inv` / `📑 PO` row actions.
   - **Quotation Reference No (`quoteRef`):** Links uploaded POs directly to matching leads in `lead_tracker_db.json` (`linkedSalesPoId`, `Supply PO File`, `PO Number`, `Inquiry Status = WIN`) so Lead Register can open the uploaded PO PDF directly.
3. **Executive Target Turnover Bridge & Sales Overview Reports (`sales_mce_ma.js` + `salesDocs.js`):**
   - **Turnover Bridge (`₹50.00 Cr` Excl. GST / `₹59.00 Cr` Incl. GST):** Separates Actual Billed Turnover (`Invoices`) from Secured Pipeline (`Invoices + Open/Partial POs + Status Update`), tracks MA vs MCE split, and calculates Remaining Months Required Run-Rate.
   - **Reports (`GET /api/sales/docs/report`):** Generates PDF (with inline preview before download) and Word reports with Turnover Bridge, Smart Insights, separate Month-Wise PO vs Invoice charts, Product Category Mix, and Top 10 Customers (never combining PO & Invoice gross).
4. **RFQ Sheet & Live Accounts (`rfq.html` + `accounts.html`):**
   - `rfq.html` supports Edit, Delete (`DELETE /api/rfq/:sr` & `/api/rfqs/:id`), Bulk Status Update, and Bulk Delete across both Inbox and `RFQ.xlsx` views, while preserving submitted `Inquiry Status` (`QUOTATION REQ.`, etc.) on merge (`acceptIncomingRfq`).
   - `accounts.html` syncs live from `/api/sales/docs` for Billed Basic/Gross, Output GST, Pending PO Ageing, Entity Split, and Top Clients.

---

*Happy coding! — Malgudi Hub v2.2 · 14 December 2026*

## 21. ERP integration and troubleshooting

The Hub uses Node.js and Express for HTTP, vanilla HTML, CSS and JavaScript for the UI, Chart.js for dashboards, Tesseract.js for OCR, SheetJS for Excel, PDFKit and pdf-parse for PDFs, and Nodemailer for SMTP. Operational data lives in JSON and uploaded files. The [README](README.md) lists dependencies. The [Setup Guide](SETUP_GUIDE.md) walks through local startup.

[ERP](https://github.com/HR014/erp-system) runs separately on React, Vite, Java 17, Spring Boot and MySQL. ERP reads Hub leads and writes back draft or shared status. The quotation wizard, hoist import, A4 letterhead and terms live in ERP. PO and invoice reconciliation lives in the Hub.

For a handoff issue, check ports 3000, 5173 and 8080 and verify that the browser can reach each API. Confirm the Hub lead reference, ERP company and offer number before retrying. Test with sample records.


## Compare like-for-like totals

In **Sales Overview**, set the financial year, From and To dates, then choose **Lead status → Open Lead Register**. The link carries that period and stage. Product and PO search fields belong to the sales documents. In **Lead Tracker**, clear any extra state, product, source or owner restrictions before comparing.

| Stage | Next action |
| --- | --- |
| NEW | Assign an owner and review the enquiry. |
| CONTACTED | Record the conversation and next step. |
| SITE VISIT REQ. | Arrange the visit and collect dimensions. |
| QUOTATION REQ. | Prepare or revise the offer. |
| QUOTATION SHARED | Schedule follow-up. |
| PO EXPECTED | Follow up for the purchase order. |
| WIN | Record the order and hand over to Projects. |
| LOST | Record the loss reason. |
| CLOSED | Close an enquiry with no further action. |
| FAKE | Flag an invalid enquiry. |
| IRRELEVANT | Flag an out-of-scope enquiry. |

The shared quotation summary combines **QUOTATION SHARED** and **PO EXPECTED**. Select either stage to see just its records. Direct references are excluded from the numbered quotation count. Older WhatsApp and In Process entries appear under Contacted. Filtering leaves the saved record intact.

---

## 22. Service Module, Project Planning Charts, USD Lock & Demo Mode (Dec 2026)

1. **Service Dashboard & One-Shot Service RFQs (`services.html` + `shared/service-rfqs.js`):**
   - Switch between **All (Dashboard + RFQs)**, **Service Dashboard**, and **Service RFQs (One-Shot)** views, plus **🗂️ One-Shot Cards / 📋 Table View** toggle.
   - Service RFQs stay isolated from Sales standard RFQs (`incoming_rfqs.json`), use **AMC / Installation / Health Checkup / Spares** service categories, render in Malgudi's official letterheaded **Service RFQ Sheet** format, and launch ERP via **🚀 Open ERP** (`?quotationCategory=SERVICE`).
2. **Project Planning Lifecycle & Charts (`shared/project-planning.js` + `backend/localWorkbooks.js`):**
   - Tracks full **MOM / Kickoff → Design → Material → Fabrication → QC → Dispatch → Installation → Commissioning / Handover** stages with 6 KPI cards and 3 Chart.js charts (`Lifecycle Stage Completion`, `Production Status Mix`, `Monthly Dispatch Schedule`).
3. **USD Export Invoice Conversion & Rate Lock (`accounts.html` & `sales.html`):**
   - International USD invoices capture `exchangeRate`, `sourceBasicValue`, and `sourceGrossValue` with a lockable standard INR rate (`mg_std_usd_rate`) so `salesDocs.js` stores accurate INR equivalents.
4. **Demo Mode Auto-Start (`GET /api/demo/open`):**
   - Spawns `docs/demo/run-demo.js` on port `4310` with 100% fictional data and redirects to `http://127.0.0.1:4310/login.html` without touching `backend/data/`.

---

## 23. v2.2 Self-Service Passwords, RFQ Confirmation Popup & Hoist Form Automation (14 Dec 2026)

1. **Self-Service Password Updates (`backend/server.js` `POST /api/hub/change-password` + `backend/hubUsersDb.js`):**
   - Signed-in Hub users can update their password via the header **Password** modal (`openHubChangePasswordModal` in `frontend/shared/nav.js`), verified against `hub_users.json`.
2. **Non-Blocking RFQ Confirmation Popup (`server.js`, `shared/nav.js`, `shared/service-rfqs.js`):**
   - `POST /api/rfq` races `notifier.sendRfqNotifications(...)` against a `2500ms` timeout (`Promise.race`) so slow SMTP/WhatsApp responses never delay the browser confirmation popup.
   - `showRfqStatusPopup` and `closeRfqStatusPopup` explicitly toggle `style.display = 'flex'` / `'none'` alongside `.open`, guard `showToast(...)` with `try/catch`, and scroll missing-field alerts into view in `submitEquipmentRfq`. Service RFQs (`services.html`) also trigger `window.showRfqStatusPopup(...)` after saving.
   - Cache-busting query strings (`?v=20261214b`) across `index.html`, `rfq.html`, `lead-register.html`, `leads.html`, `sales.html`, and `services.html` ensure updated popup scripts load immediately.
3. **Hoist "Other" Automatic Trolley `N/A` (`syncHoistTrolleyDefault` in `frontend/shared/nav.js`):**
   - Added `Other` to **3. Hoist Type** and `N/A` to **4. Right/Left Movement (Trolley)** inside `_panel_hoist`.
   - `onchange="syncHoistTrolleyDefault(prefix)"` monitors Hoist Type, Hoist Make, and Beam Type: selecting any `Other` option automatically sets Trolley to `N/A` and restores `Power Trolley` when returning to standard selections.

---

## 24. Period Filter, Phone App (PWA), Clean Repo & Showcase Updates (21–23 Dec 2026)

1. **ERP-Style Period Filter (`frontend/shared/period-filter.js`):**
   - Provides **This Month**, **Last Month**, **This FY**, **All Time**, and **Custom Range** across dashboards, syncing cleanly with existing `#fFrom` / `#fTo` date inputs and honoring `?fFrom=&fTo=` query parameters in links.
   - Executive **Home** dashboard filters (`home.js`) now filter Home KPIs and charts consistently with the rest of the Hub.
2. **One-Click Office Startup (`Start_Malgudi.bat`):**
   - Launches BI Hub (`:3000`), ERP frontend (`:5173`), and ERP API (`:8080`) together without registering automatic Windows sign-in startup (`start.bat` no longer creates an auto-start entry). Passwords are excluded from all docs and launchers.
3. **Mobile Layout & Installable Phone App (PWA):**
   - Every dashboard fits smaller phone screens with the **☰** slide-out module menu and horizontally swipeable tables (keeping the company column visible in **Lead Register**).
   - Add BI Hub (and companion ERP) to the phone home screen over office Wi-Fi (`manifest.webmanifest`, `sw.js`, `offline.html`, icons) — no app store required and zero business data stored on the phone.
4. **Data Privacy & Enriched Fictional Demo Mode (`3af59be`):**
   - `/backend/data/` and `/GUIDEBOOK.pdf` are strictly gitignored so real leads, quotations, POs, and attachments are never committed to GitHub.
   - Placeholder customer examples across `leadDb.js`, `lead-register.html`, `sales.html`, `nav.js`, and `sample_rfq.png` now use fictional demo companies (`Apex Heavy Engineering`, `Zenith Logistics`).
   - `docs/demo/run-demo.js` ships enriched multi-month fictional fixtures (`FY 2025–26` & `FY 2026–27`: 41 leads, 10 POs, 10 invoices, 7 projects, 8 planning rows, and 8 Service RFQs).
   - *Upgrade safety note:* on any office checkout that previously tracked files inside `backend/data/`, back up `backend/data/` before syncing `origin/main` (or use `git reset --mixed origin/main` + targeted checkout of non-data files) so live local data is never deleted from disk.
5. **Companion ERP & Showcase Kit Updates (22–23 Dec 2026):**
   - Companion ERP (`HR014/erp-system`) added the Technical Sheet Reference Engine (`SGEOT`, `DGEOT`, `LCS`; **Jib Crane** intentionally kept on the compact `buildJibCraneSpecs` template), merged 2nd RFQ technical sheets, `CLH 01/05/10` + LCS images, girder plate width updates (`350`/`450 mm`), LCS `No. of CT`/Hoists/Travel scaling, Export `USD ($)` quotations, A4 auto-fit + signatures/signoff, and phone PWA support.
   - Updated `docs/demo/LINKEDIN_POST.md` (and `LinkedIn_Showcase_Kit/` videos) with the final HR Groups branding (`1 min 28 s` PC & Phone walkthrough and `1 min 52 s` full-screen walkthrough).
