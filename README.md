# 🏗️ Malgudi Cranes & Equipments Pvt. Ltd.

## Service quotations · December 2026

[Service RFQ walkthrough](docs/SERVICE.md) covers upload, attachment retry, manual entry, pricing, draft recovery and sharing checks. Use **Services → Upload RFQ** in BI Hub and select **Prepare quotation** on the saved row. In ERP choose **Service** for manual work. The customer sheet leads directly to Commercials and the final offer. Review service-specific payment, delivery, warranty and scope wording before issue. Equipment quotations retain their technical sheets.
### Website · RFQ Portal · BI Hub · Lead Management System

> **Malgudi Cranes & Equipments Pvt. Ltd.** — Bhosari, Pune, Maharashtra  
> An all-in-one platform: public product website, smart RFQ portal, internal business intelligence dashboard, and full-lifecycle lead management.

---

## Start here

[Daily operations](GUIDEBOOK.md#daily-operations) · [Compare totals](GUIDEBOOK.md#compare-like-for-like-totals) · [Setup](SETUP_GUIDE.md) · [ERP](https://github.com/HR014/erp-system)

On the office host, open [BI Hub](http://localhost:3000) or [ERP](http://localhost:5173). On another office device, replace `localhost` with the host PC’s LAN address. Keep the host awake.

**Phone app:** on the office Wi-Fi, open the Hub or ERP address on a phone and choose **Add to Home Screen**. See [Phone app](SETUP_GUIDE.md#-part-7--phone-app-office-wi-fi).

**Start everything:** on the host PC, double-click `Start_Malgudi.bat` in this folder (or `Start Malgudi Hub and ERP.bat` in the folder above it). It starts BI Hub, the ERP screens and the ERP backend, waits until all three are ready (about a minute), opens both in the browser and shows the address other office PCs should use. Sign in with your own account; passwords are not listed in these guides.

| Task | Where to go |
| --- | --- |
| Review an enquiry and assign an owner | Sales → RFQ Sheet → Lead Register |
| Compare pipeline stages and follow up | Sales → Lead Tracker |
| Prepare an offer | Sales → ERP System |
| Check orders and billing | Sales → Sales Overview → PO or Invoice |
| Track equipment and drawings | Projects → Tracker → Project workspace |

The Lead Tracker shows 14 metrics in two rows. Swipe sideways on narrow screens. **EOT Crane** groups SGEOT and DGEOT in filters while each record keeps its girder type. The display follows the device clock from 6 AM to 6 PM in light mode and switches to dark overnight.

> **Office access** — The Hub `start.bat` can open a public tunnel when `cloudflared` is installed. Use `npm start` for the Hub alone or the ERP startup launcher for the paired office services. Keep all real records, files and backups out of public releases.

> **PC2 / Personal Laptop Full Software Setup (MySQL)** — After cloning both repos (`BI-Hub` as `malgudi-hub` and `erp-system` side-by-side), run **`Setup_PC2.bat`** once to verify/install prerequisites, configure MySQL `erp_db` + `application.properties`, and install dependencies. Then double-click **`Start_Full_Software.bat`** to run **BI Hub (`localhost:3000`) + ERP (`localhost:5173` / `8080`)** (sign in with your assigned account). Click **Demo Mode ↗** inside either live app anytime to auto-start Demo Mode (`4310` / `4311`).

> **PC2 Standalone Demo Mode (Zero MySQL / Java required)** — Double-click `Start_Demo_Mode.bat` (or run `npm run demo`) after cloning on PC2 to launch **BI Hub Demo** on `http://127.0.0.1:4310/login.html` and **ERP Demo** on `http://127.0.0.1:4311/?companyCode=DEMO-CRANES` with isolated fictional data (use the demo sign-in buttons on the login page).

## 📋 Table of Contents

1. [What This Project Does](#-what-this-project-does)
2. [Technology Stack](#-technology-stack)
3. [Folder Structure](#-folder-structure)
4. [Local Setup & Running](#-local-setup--running)
5. [Staff Accounts & Login](#-staff-accounts--email-otp-login)
6. [API Reference](#-api-reference)
7. [Key Features Deep Dive](#-key-features-deep-dive)
8. [Hosting & Deployment](#-hosting--deployment)
9. [Data & Security Rules](#-data--security-rules)

---

## 🎯 What This Project Does

| Module | Who Uses It | What It Does |
|--------|------------|--------------|
| **Public Website** | Customers | Product showcase, RFQ inquiry forms, company info |
| **Marketing** | Marketing / Sales | Grouped sidebar: RFQ Sheet (`rfq.html`) & Lead Register (`lead-register.html`) |
| **Sales, PO & Invoices** | Sales / Manager | Sales Overview (live PO & Invoice KPIs), separate **📑 PO** (`OPEN`/`CLOSED`) & **🧾 Invoice** (`PENDING`/`DONE`) tabs, multi-PO drag-drop, bulk invoice import, column hiding, PDF/Word reports |
| **Lead Tracker** | Sales / Manager | Analytics dashboard, KPIs, Chart.js graphs, PDF/Word executive reports |
| **Lead Register** | Sales Team | Full CRUD lead management, quotation upload & sync (`Y:\`), status tracking |
| **Projects** | Project Team | Order-to-project handoff, PO management |
| **Design** | Design Team | Tech sheet access only (PO & financial data stripped) |
| **Services / Accounts** | Respective Teams | Service records, financial accounts |

---

## 🛠️ Technology Stack

### Backend
| Package | Version | Purpose |
|---------|---------|---------|
| `Node.js` | 22.12+ recommended | JavaScript runtime |
| `express` | ^4.18.2 | HTTP server & REST API |
| `xlsx` | ^0.18.5 | Read/write Excel files |
| `nodemailer` | ^10.6.1 | SMTP email (Hostinger) |
| `pdfkit` | ^0.21.0 | Generate letterheaded RFQ PDFs |
| `pdf-parse` | ^2.4.5 | Extract text/metadata from uploaded quotation PDFs |
| `dotenv` | ^18.0.10 | Environment variable management |
| `cors` | ^2.8.5 | Cross-origin resource sharing |

### Frontend
| Technology | Purpose |
|-----------|---------|
| **Vanilla HTML5 / CSS3 / ES6+** | Zero framework — fast, lightweight |
| **Chart.js 4.4.1** | Interactive analytics charts |
| **SheetJS (xlsx)** | Client-side Excel import & parsing |
| **Tesseract.js** | OCR — scan RFQ screenshots to extract data |

### Storage
| File / Folder | What's Stored |
|--------------|--------------|
| `lead_tracker_db.json` | All leads (never modifies the Excel file) |
| `incoming_rfqs.json` | Queued website RFQs waiting for Sales review |
| `Lead Tracker.xlsx` | Read-only legacy Excel (source-of-truth import only) |
| `backend/data/quotations/` | Uploaded quotation PDFs |
| `backend/data/pos/` | Supply & Installation PO files |

---

## 📁 Folder Structure

```
malgudi-hub/
│
├── README.md                    ← You are here
├── GUIDEBOOK.md                 ← Beginner → Advanced code guide
├── .gitignore
├── package.json
├── Start_Malgudi.bat            ← One-click start: Hub + ERP screens + ERP backend (Windows)
├── start.bat                    ← Starts Hub + ERP and an optional public tunnel (Windows)
│
├── backend/
│   ├── server.js                ← 🧠 Main Express server + all API routes
│   ├── leadDb.js                ← 🗃️  JSON Lead DB engine (CRUD, import, PO handoffs)
│   ├── leadSync.js              ← 🔄 Excel helpers, RFQ parsing, WhatsApp reminders
│   ├── projectsDb.js            ← 🏗️  Projects handover & execution milestone DB
│   ├── salesDocs.js             ← 💰 Sales PO / Invoice register & USD→INR normalization
│   ├── hubUsersDb.js            ← 👥 Hub user accounts & page-access permissions
│   ├── notifier.js              ← 📧 SMTP email alerts + 6-digit OTP engine
│   ├── rfqPdf.js                ← 🖨️  PDFKit letterheaded RFQ PDF generator
│   ├── reportGenerator.js       ← 📊 Branded HTML/PDF report builder
│   ├── package.json
│   ├── .env                     ← 🔒 SMTP credentials (gitignored, local only)
│   ├── .env.example             ← Template for .env
│   └── data/                    ← 🔒 Live office data (gitignored, never pushed)
│       ├── lead_tracker_db.json ← Live JSON database
│       ├── incoming_rfqs.json   ← Website RFQ inbox queue
│       ├── projects_db.json     ← Project execution milestones
│       ├── sales_docs.json      ← PO & Invoice register
│       ├── hub_users.json       ← Hub user accounts
│       ├── quotations/          ← Uploaded quotation PDFs/docs
│       └── pos/                 ← Supply & Installation PO files
│
├── docs/
│   └── demo/
│       ├── run-demo.js          ← 🎭 Isolated fictional demo server (port 3099)
│       ├── LINKEDIN_POST.md     ← 📝 LinkedIn showcase post & carousel captions
│       └── screenshots/         ← 📸 Sanitized fictional UI screenshots
│
└── frontend/
    ├── index.html               ← 🌐 Public website + RFQ forms + Mr. Crane mascot
    ├── login.html               ← 🔑 Staff login (password or Email OTP)
    ├── leads.html               ← 📊 Lead Tracker analytics dashboard
    ├── lead-register.html       ← 📋 Full-screen Lead Register (CRUD)
    ├── sales.html               ← 💰 Sales analytics & PO/Invoice register
    ├── projects.html            ← 🏗️  Project management & handover execution
    ├── services.html            ← 🔧 Services & Service RFQs register
    ├── design.html              ← 📐 Design handoffs (filtered view)
    ├── accounts.html            ← 🧾 Accounts module & Export/GST Invoice generator
    └── shared/
        ├── nav.js               ← ⚙️  MASTER: Auth, sidebar, ALL modals & RFQ forms
        ├── style.css            ← 🎨 Global theme, sidebar, RFQ, modal styles
        ├── clock-theme.js       ← 🌓 Theme + live IST clock bootstrap
        ├── project-planning.js  ← 📅 Project timeline & milestone planning
        ├── project-workflow.js  ← 🔧 Project execution activity tracker
        ├── project-report.js    ← 📊 Project report exporter
        ├── service-rfqs.js      ← 🔧 Service RFQ intake & status helpers
        ├── home.js              ← 🏠 Homepage animations, hoist carousel
        ├── home.css             ← 🎨 Homepage-specific styles
        ├── mr_crane.png         ← 🤖 Mascot idle image
        ├── mr_crane_hover.png   ← 🤖 Mascot hover gesture
        ├── malgudi_logo.jpg     ← 🏷️  Company logo (used in PDF letterhead)
        ├── jib_crane.jpg
        ├── kbk_crane.jpg
        ├── rfq_*.jpg/png        ← Product images for RFQ slider
        ├── hoists/              ← Hoist product images
        └── clients/             ← Client logos (Atlas Copco, Cummins, etc.)
```

---

## ⚙️ Local Setup & Running

### Step 1 — Install Node.js
Download from [nodejs.org](https://nodejs.org/) (Node.js 22.12+ recommended for Hub and ERP).

### Step 2 — Install Dependencies
```bash
cd malgudi-hub/backend
npm ci
```

### Step 3 — Create Your `.env` File
Copy `backend/.env.example` to `backend/.env` and fill in your Hostinger SMTP credentials:
```env
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_USER=sales@malgudicranes.com
SMTP_PASS=YOUR_HOSTINGER_EMAIL_PASSWORD
SMTP_FROM="Malgudi Cranes & Equipments" <sales@malgudicranes.com>
SALES_NOTIFY_EMAIL=sales@malgudicranes.com
```

> SMTP delivery and email OTP require working mail settings.

### Step 4 — Start the Server
```bash
# From backend/ folder:
node server.js

# Or from project root:
npm start
```

### Step 5 — Open in Browser
```
http://localhost:3000
```

### Quick Start (Windows)
Double-click `Start_Malgudi.bat` to start BI Hub and both parts of ERP and open them. Use the root `npm start` command to start the Hub alone. The Windows launcher `start.bat` starts Hub and ERP when you run it (it does not add a Windows sign-in auto-start) and opens a public Quick Tunnel if `cloudflared` is present.

---
## 👥 Staff Accounts & Email OTP Login

Staff log in at `/login.html` using **Username + Password** OR the **📧 Free Email OTP** button.

| Role | Username | Email | Modules Accessible |
|------|----------|-------|--------------------|
| **Admin** | `admin` | `admin@malgudicranes.com` | All Modules |
| **Sales & Marketing** | `sales` | `sales@malgudicranes.com` | Home, Leads, Lead Register, Sales |
| **Marketing 1** | `sales_1` | `sales1@malgudicranes.com` | Home, Lead Register |
| **Marketing 2** | `sales_2` | `sales2@malgudicranes.com` | Home, Lead Register |
| **Marketing** | `marketing` | `marketing@malgudicranes.com` | Home, Leads, Lead Register |
| **Manager** | `manager` | `manager@malgudicranes.com` | Home, Leads, Lead Register, Sales, Projects |
| **Projects** | `projects` | — | Home, Projects |
| **Services** | `services` | — | Home, Services |
| **Design** | `design` | — | Home, Design |
| **Accounts** | `accounts` | — | Home, Accounts |

> 🔒 **Security Note:** Passwords are not listed in this README. Contact the system administrator for staff credentials or use **📧 Free Email OTP** on `/login.html`.
---

## 🔌 API Reference

### Leads (CRUD)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/leads?year=2026-2027` | Fetch all leads for a financial year |
| `POST` | `/api/leads` | Add a new lead |
| `PATCH` | `/api/leads/:id` | Update lead (status, values, fields) |
| `DELETE` | `/api/leads/:id` | Delete a single lead |
| `PATCH` | `/api/leads/bulk-update` | Bulk status update |
| `POST` | `/api/leads/bulk-delete` | Bulk delete |

### Sales, PO & Invoice Register

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/sales/docs` | List all POs & Invoices (`sales_docs.json`) |
| `POST` | `/api/sales/docs/parse` | Auto-extract PO/Invoice date, customer, doc no, and amounts from PDF |
| `POST` | `/api/sales/docs` | Save uploaded PO or Invoice (recalculates the matching PO billing) |
| `POST` | `/api/sales/docs/bulk-import` | Bulk import/update Tally Sales Register CSV/Excel invoices |
| `PATCH` | `/api/sales/docs/:id` | Edit PO/Invoice details, status (`OPEN`/`CLOSED`, `PENDING`/`DONE`), or PDF |
| `GET` | `/api/sales/docs/report?format=pdf\|docx` | Generate PO / Invoice Executive Report (PDF or Word) |
| `DELETE` | `/api/sales/docs/:id` | Delete a PO/Invoice entry |
| `GET` | `/api/leads/company-lookup?q=...` | Autocomplete company names |

### File Management

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/leads/:id/quotation-file` | Upload quotation PDF/doc |
| `GET` | `/api/leads/:id/quotation-file` | Download/view quotation |
| `POST` | `/api/leads/:id/assign-project` | Upload PO & assign to Project Team |
| `PATCH` | `/api/leads/:id/workflow` | Advance stage (Project→Design→Service→Dispatched) |

### Import & Sync

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/leads/import-excel` | Import IndiaMART/TradeIndia Excel with column mapping |
| `POST` | `/api/leads/import-excel/undo` | Undo last Excel import batch |
| `POST` | `/api/leads/import-rfq` | Cross-check & merge RFQ.xlsx into JSON DB |

### RFQ & PDF

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` / `POST` | `/api/rfqs/pending` | Incoming RFQ Sales inbox |
| `POST` | `/api/rfq/pdf` | Generate letterheaded RFQ PDF (download/print) |

### Auth & Notifications

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/auth/send-otp` | Send 6-digit OTP to email |
| `POST` | `/api/auth/verify-otp` | Verify OTP code |

### Data Feeds

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/design/handoffs` | Tech-only feed for Design Team (no PO/financial data) |
| `GET` | `/api/erp/leads` | Structured JSON with quotation URLs for ERP integration |

---

## 🌟 Key Features Deep Dive

### 🌐 Public Website (`index.html`)
- Product cards for all crane types: **Double Girder EOT, Single Girder EOT, Gantry, Jib Crane, LCS, Monorail, Hoists**
- Each card opens a fully customized **RFQ modal** with product image slider, tabs, and auto-date
- **Customer Scope / Vendor Scope** toggles on every RFQ line item
- Filled RFQ generates a **letterheaded PDF** you can download or print — no Excel needed
- **State Autocomplete**: 40 Indian states + UTs, with fuzzy/alias matching (e.g. "mh" → Maharashtra)
- **Mr. Crane Mascot**: Animated 3D mascot with hover gesture change + product chatbot

### 📊 Lead Tracker (`leads.html`)
- Seven cards per row show amounts, enquiry counts, conversion and outstanding work. Privacy Mode masks the amount cards.
- **Leads by inquiry status** shows the count and percentage for each stage after filtering. The longest bar represents the highest count.
- **Chart.js** interactive graphs with Compact/Standard/Large size switcher
- Financial Year switcher (e.g. 2025-2026, 2026-2027)
- **Incoming RFQ Sales Popup**: Auto-alerts Sales team when new website RFQs arrive
- **Pending Quotation Center**: WhatsApp + Email + CSV export for follow-ups

### 📋 Lead Register (`lead-register.html`)
- 7 KPI postcards, search, filter by date range / FY / status / source / owner
- Inline edits: status, quotation value, order value
- 📞 **Call** + 💬 **WhatsApp** buttons on each row (sends company profile automatically)
- 🖨️ **Print RFQ** button on every saved lead row
- **Excel Import** (IndiaMART / TradeIndia) with header detection & 1-click Undo
- **Bulk Select**: Update status or delete multiple leads at once

### 🖨️ RFQ PDF (`rfqPdf.js`)
- 1-page A4 PDF with Malgudi letterhead (logo + company header)
- Product image auto-selected based on equipment type
- Technical spec table, scope table (Customer / Vendor), and terms footer
- Works for **both new** (from modal) **and saved** (from Lead Register row) leads

### 🔄 Order Workflow
```
NEW → QUOTATION REQ. → QUOTATION SHARED → WIN
  ↓ (on WIN)
Assign to Project (upload Supply PO + Installation PO)
  ↓
Assigned to Design (Tech Sheet only — no PO values)
  ↓
Assigned to Service
  ↓
Dispatched & Billed
```

---

## 🚀 Hosting & Deployment

For trusted office-network access, start with `npm start`. The Windows launcher may also create a public Cloudflare Quick Tunnel when `cloudflared` is installed. Use managed access controls and HTTPS before opening live data to remote users. A hosted Hub needs persistent storage for its JSON files and uploads.

### ERP integration

Open **Sales > ERP System** for the quotation builder on port 5173. Follow the [ERP README](https://github.com/HR014/erp-system) to start its Spring Boot API on port 8080 and connect MySQL. Select a Hub enquiry in ERP. Saving a draft uses **QUOTATION REQ.**. After sending the offer, use **Mark as Shared** to set **QUOTATION SHARED**.

> **Note:** The Spring Boot ERP backend needs ~45–60 seconds to initialize (Maven compile + Tomcat startup). The Windows startup launcher waits up to 120 seconds for ports 3000, 5173, and 8080 to become ready. Check `%LOCALAPPDATA%\Malgudi\Startup\startup.log` if a service doesn't appear.

Read the [Setup Guide](SETUP_GUIDE.md) for local startup and the [Developer Guidebook](GUIDEBOOK.md) for the code walkthrough.

## Option B — Render.com *(For Demos / Cloud Hosting)*
| Setting | Value |
|---------|-------|
| Root Directory | `backend` |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Environment | Add all `.env` variables in Render dashboard |

> ⚠️ Render Free uses ephemeral storage — connect MongoDB Atlas / Supabase / PostgreSQL for persistent leads in the cloud.

---

## 🔒 Data & Security Rules

| Rule | Details |
|------|---------|
| **Never modify `Lead Tracker.xlsx` directly** | The app reads it once for import; all live data lives in `lead_tracker_db.json` |
| **Never commit `.env`** | Already in `.gitignore`; hold SMTP credentials |
| **Keep operational data private** | Back up lead, RFQ and sales JSON, quotation files and POs outside this public repository |
| **Use server-enforced access** | Configure authentication and permissions for live deployment |
| **Design Team isolation** | `/api/design/handoffs` strips PO files, PO values, and quotation data — Design sees specs only |

---

## 📞 Contact

**Malgudi Cranes & Equipments Pvt. Ltd.**  
📍 Bhosari, Pune, Maharashtra — 411039  
📧 sales@malgudicranes.com  
📱 +91 89569 47817  
🌐 [malgudicranes.com](https://malgudicranes.com)

---

*Last updated: 14 December 2026 · v2.2*

## Projects module — recent enhancements

- **Project Register**: each row now shows an execution symbol (✅/🏭/🚚/📦/🎨/⚠️/🔧), the responsible department badge, completion percentage, and order value (₹). Descriptive subtitles (PO ref, equipment id/type) are hidden until you hover the row.
- **Project Dashboard**: KPI postcards now include **Order Value (₹)** (total project value across the filtered list) alongside Active, Delivered, Delayed, This Month, and Avg Completion, with status-distribution and monthly-delivery charts.
- **Project Planning**: workbook import, tab/status/date filtering, and inline edit of planning rows linked to projects.
- **Project Workflow / Technical Sheet**: add equipment, fill the technical specification sheet (GA drawing → internal approval → customer approval → manufacturing drawing → production → ready for delivery), log work time, attach files, and print kickoff MoM / technical sheets. The technical sheet is available to the Projects team while equipment is in the **specification** stage.
- **Visual polish**: amber/yellow accent text lightened for readability; description helper text reveals on hover; professional dark/light theme.

## Project execution and Design

[Dispatch priority](GUIDEBOOK.md#dispatch-priority) updates with the expected dispatch date. Use the priority filter to review urgent deliveries and generate a focused project report.

- In **Projects → Tracker**, open a project to add its equipment numbers, set the project owner, and save the kickoff meeting. Use **Print kickoff MoM** for the operational minutes. The printout uses project references and technical meeting details.
- Fill and save each equipment's technical sheet, then select **Send to Design**. For a bought-out item, select **Bought-out equipment** to start at procurement.
- In **Design → Design Work Queue**, attach the GA and submit it for internal approval. Projects can return changes with a note or markup, approve the GA, draft the customer email, and record the customer's response. After recording the customer's approval, assign the manufacturing drawing to Design. Drawings and reviews are kept with the equipment.
- Log team work minutes separately from elapsed queue time. The EOT, Jib, and LCS equipment types include production checklists. Close the project when its equipment is ready for delivery.
- After upgrading the server, sign in again to establish the staff session used for workflow actions and drawing downloads. Workflow records are kept in `backend/data/projects.json` and workflow attachments in `backend/data/project_attachments`. Include both in local backups.

Use **Project Tracker** for the register, **Project Dashboard** for delivery and execution insights, and **Project Planning** for manual updates and workbook imports. The planning import keeps missing fields blank and preserves saved edits when the same rows are uploaded again. The Projects team sees the value before GST from a linked PO or a manually entered project value.

In **Sales → Overview**, choose **FY 2025–26** to use the local JSON sales archive for insights. The archive and project planning data are stored in `backend/data/historical_sales.json` and `backend/data/project_planning.json`. Include both in local backups.

---

## 🧩 Recent Additions & Interview Architecture Notes

- **Hub Admin Panel (`🛡️ Admin Users`)**: Manage staff accounts, passwords, and per-module permissions (`backend/hubUsersDb.js` → `hub_users.json`).
- **Accounts Invoice Generator (`accounts.html`)**: Dual-format **International Export Invoice** (USD/EUR, LUT ARN, RODTEP/FEMA declarations, SWIFT/MICR bank details) and **Indian Tax Invoice** (CGST/SGST or IGST) with PO pre-fill, Print/PDF, and Sales Register sync.
- **Why BI Hub & ERP Are Separate Folders/Repos**: BI Hub (`Node.js/Express + HTML/JS`, port `3000`) is a lightweight company-wide intelligence portal, while ERP (`Java 17 Spring Boot + MySQL + React/Vite`, ports `8080`/`5173`) is a dedicated engineering costing & quotation engine. Keeping them separate avoids coupling release cycles, supports multi-company onboarding (BI Hub first, ERP optional), and demonstrates a clean modular/service architecture.
- **GitHub Feature Sync vs. Local Company Data**: `.gitignore` excludes `/backend/data/`, `.env`, `*.xlsx`, `*.pptx`, `*.docx`, and `GUIDEBOOK.pdf`. You can push/pull feature updates on GitHub from any machine while live company data stays strictly on the office PC.
- **Safe LinkedIn Demo & Screenshots**: See [`docs/demo/LINKEDIN_POST.md`](docs/demo/LINKEDIN_POST.md) for a fictional-data demo script, sanitized screenshot collection, and ready-to-publish LinkedIn post.
- **Service Dashboard, One-Shot Service RFQs & Official Service RFQ Sheet (`services.html` + `shared/service-rfqs.js`)**: Live Service KPIs (`Service Enquiries`, `Quotation Req.`, `Quotation Shared (302+ series)`, `Orders Won`, `AMC / Health / Inst.`, `Pipeline Value`), 3 Chart.js charts, **One-Shot Cards / Table View** toggle, Malgudi letterheaded **Service RFQ Sheet** modal + PDF print, and a **🚀 Open ERP** launcher (`quotationCategory=SERVICE`).
- **Project Planning MOM-to-Commissioning & Charts (`shared/project-planning.js` + `backend/localWorkbooks.js`)**: Tracks `MOM / Kickoff` → `Design` → `Material` → `Fabrication` → `QC` → `Dispatch` → `Installation` → `Commissioning / Handover` with 6 KPI cards, 3 Chart.js charts (`Lifecycle Stage Completion`, `Production Status Mix`, `Monthly Dispatch Schedule`), and inline stage badges.
- **USD Export Invoice Conversion & Rate Lock (`accounts.html` & `sales.html`)**: Standard INR conversion rate (`84.50` default) with lock/unlock toggle (`🔒`/`🔓`) and automatic INR conversion when saving International USD invoices to `/api/sales/docs`.
- **Demo Mode Auto-Start & UX Polish (`server.js` `/api/demo/open`, `style.css`, `nav.js`, `lead-register.html`)**: One-click isolated Demo Mode auto-start on port `4310`, anti-autofill protection on all search bars, thicker high-contrast horizontal scrollbars, and Malgudi logo favicon on Lead Register.
- **Multi-Product Inquiries (`➕ Add Another Product`), PDF-to-ERP Parser & Handover Guides (`nav.js`, `server.js`, `docs/`)**:
  - Add or edit an inquiry with multiple products (`➕ Add Another Product`) to automatically create separate linked `Sr #` inquiries.
  - Full PDF-to-ERP converter (`/api/admin/quotation-folders/parse-file`, `parse-upload`, `view`) supporting both Word `Technical Sheet` (multi-area `PROJECT COST` sums) and ERP `ANNEXURE 1.x` PDFs plus inline original PDF streaming.
  - Detailed team user guides & versioned PDFs:
    - [Sales Team Handover & User Guide](docs/SALES_USER_GUIDE.md) ([PDF v2.2](docs/Malgudi_Sales_Team_User_Guide_v2.2.pdf))
    - [Service Team Handover & User Guide](docs/SERVICE_USER_GUIDE.md) ([PDF v2.2](docs/Malgudi_Service_Team_User_Guide_v2.2.pdf))
    - [Malgudi BI Hub Developer & Operations Guidebook (PDF v2.2)](docs/Malgudi_BI_Hub_Guide_v2.2.pdf)
- **v2.2 Updates (14 Dec 2026 — Passwords, Instant RFQ Popup & Smart Hoist Forms)**:
  - **Self-Service Change Password (`POST /api/hub/change-password`)**: Every BI Hub user can update their own password directly from the header `🔑 Password` dialog without sharing admin credentials.
  - **Instant RFQ Confirmation Popup (`showRfqStatusPopup` / `server.js` / `service-rfqs.js`)**: `POST /api/rfq` caps synchronous email/WhatsApp wait at `2500ms` via `Promise.race` so the confirmation modal opens immediately, wraps toast alerts in `try/catch`, forces `display: flex` overlay visibility, validates required Customer/Phone fields cleanly, and displays confirmation popups for Service RFQs as well.
  - **Smart Hoist "Other" → Trolley `N/A` (`syncHoistTrolleyDefault` in `shared/nav.js`)**: Selecting `Other` in **Hoist Type**, **Hoist Make** (`Other / Customer Specified`), or **Beam Type** (`No ISMB (Other Support Structure)`) automatically switches **Right/Left Movement (Trolley)** to `N/A` (and restores `Power Trolley` when switched back).
