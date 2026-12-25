# 🏗️ Malgudi BI Hub

**Public Product Website · Smart RFQ Portal · Multi-Department BI Dashboards · Lead & Project Management**

A full-lifecycle Business Intelligence & operations hub designed for industrial crane manufacturing — paired optionally with the companion **[ERP System (`HR014/erp-system`)](https://github.com/HR014/erp-system)** for engineering costing, rate sheets, and A4 techno-commercial quotations.

> **🔒 Public Demo Repository — Zero Real Company Data**  
> This repository ships with **100% fictional demo data only** (no real customer leads, quotations, POs, attachments, or credentials). Every chart, KPI card, filter, and workflow works out of the box in **Demo Mode** — with **zero MySQL, Java, or external files required**.

---

## ⚡ Quick Start (Demo Mode — Recommended)

Anyone cloning this repository can launch the complete project with dummy data in under 30 seconds:

### 1. Clone the repository (optionally side-by-side with `erp-system`)

```bash
git clone https://github.com/HR014/BI-Hub.git malgudi-hub
# Optional — for paired ERP Demo Mode (port 4311):
git clone https://github.com/HR014/erp-system.git erp-system
```

### 2. Install backend dependencies (once)

```bash
cd malgudi-hub/backend
npm install
cd ..
```

### 3. Run Demo Mode

| Option | Command / Action | URLs |
|---|---|---|
| **Windows one-click (Hub + ERP Demo)** | Double-click `Start_Demo_Mode.bat` | Hub: `http://127.0.0.1:4310/login.html`<br>ERP: `http://127.0.0.1:4311/?companyCode=DEMO-CRANES` |
| **CLI (Hub Demo only)** | `npm run demo` | `http://127.0.0.1:4310/login.html` |

### 4. Sign in with any Demo Account

All demo accounts share password **`demo123`** (in-memory only — no emails sent, no files written to disk):

| Username | Role | Dashboards / Modules |
|---|---|---|
| `admin` | Admin (Demo) | All modules (Home, Leads, Lead Register, RFQ, Sales, Projects, Services, Design, Accounts) |
| `sales` | Sales Team (Demo) | Home, Lead Tracker, Lead Register, RFQ, Sales Overview |
| `sales_1` | Sales Engineer 1 (Demo) | Home, Lead Register, RFQ |
| `sales_2` | Sales Engineer 2 (Demo) | Home, Lead Register, RFQ |
| `marketing` | Marketing (Demo) | Home, Lead Tracker, Lead Register, RFQ |
| `manager` | Sales Manager (Demo) | Home, Lead Tracker, Lead Register, RFQ, Sales, Projects |
| `projects` | Projects Dept (Demo) | Home, Projects & Planning |
| `services` | Services & AMC (Demo) | Home, Services Dashboard |
| `design` | Design Dept (Demo) | Home, Design Work Queue |
| `accounts` | Accounts Dept (Demo) | Home, Accounts & GST |

---

## 📊 What Works Out of the Box in Demo Mode

The isolated demo server (`docs/demo/run-demo.js`) loads rich, **100% fictional multi-month datasets** spanning **FY 2025–26 & FY 2026–27 (Apr–Dec 2026)** so every dashboard graph renders meaningfully:

| Module / Page | Functional Demo Data & Charts |
|---|---|
| **Public Website** (`index.html`) | Product catalog, interactive RFQ modals, Customer/Vendor scope toggles, letterheaded demo RFQ PDF generation, Mr. Crane assistant |
| **Lead Tracker** (`leads.html`) | 41 fictional leads (36 across Apr–Dec 2026 + 5 in FY 2025–26), 14 KPI metrics, status pipeline bars, Chart.js trend/source/product/owner charts, FY & period filters, PDF/Word export |
| **Lead Register** (`lead-register.html`) | Full in-memory CRUD, search/filter, inline edits, bulk actions, sample OCR RFQ email (`sample_rfq.png` — fictional), virtual quotation sync |
| **RFQ Inbox** (`rfq.html`) | Pending website RFQs queue with accept/dismiss workflow synced to Lead Register |
| **Sales Overview** (`sales.html`) | 10 fictional POs & 10 Invoices across Apr–Dec 2026 (`MCE` / `MA`), monthly PO vs Invoice chart, execution status chart, USD export conversion |
| **Projects & Planning** (`projects.html`) | 7 fictional projects (`IN_DESIGN`, `IN_PRODUCTION`, `READY_FOR_DISPATCH`, `DELIVERED`, `DELAYED`) + 8 planning rows (`OCT 2026`–`FEB 2027`) powering status, lifecycle, and dispatch charts |
| **Services & AMC** (`services.html`) | 8 fictional Service RFQs (AMC, Installation, Health Checkup, Spares) with KPI cards and 3 Chart.js charts |
| **Design Queue** (`design.html`) | Technical handoff view isolated from PO and financial values |
| **Accounts & Billing** (`accounts.html`) | Monthly billed vs PO intake, ageing buckets, top clients, entity split, quarterly trend charts, GST / Export invoice builder |

> **Virtual quotation & PO handling:** Demo Mode uses **in-memory virtual records only** — no real quotation PDFs, PO documents, or `Y:\` network drives are included or required.

---

## 🧩 Architecture

```mermaid
flowchart LR
    Web["Public Website & RFQ Forms"] --> Hub["BI Hub Server (Node.js / Express)<br/>Live: :3000 · Demo: :4310"]
    Hub --> Dash["Multi-Dept Dashboards<br/>(HTML / CSS / JS / Chart.js)"]
    Hub <-->|"REST API (/api/erp/leads)"| ERP["ERP Frontend (React + Vite)<br/>Live: :5173 · Demo: :4311"]
    ERP <--> API["ERP Backend (Spring Boot / Java 17)<br/>Live: :8080"]
    API <--> DB[("MySQL 8.x (erp_db)")]
```

| Layer | Technologies |
|---|---|
| **Backend** | Node.js (22+ recommended), Express, PDFKit, pdf-parse, SheetJS (`xlsx`), Nodemailer, dotenv |
| **Frontend** | Vanilla HTML5 / CSS3 / ES6+, Chart.js 4.4.1, SheetJS, Tesseract.js (OCR), PWA manifest & service worker |
| **Live Storage** | Local JSON DBs & uploads inside `backend/data/` (gitignored — never pushed to GitHub) |
| **Demo Storage** | Isolated in-memory fictional fixtures in `docs/demo/run-demo.js` |

---

## 📁 Folder Structure

```text
malgudi-hub/
├── README.md                  # This guide
├── GUIDEBOOK.md               # Detailed developer & operations guidebook
├── SETUP_GUIDE.md             # Private office / LAN setup guide
├── Start_Demo_Mode.bat        # One-click Demo Mode (Hub 4310 + ERP 4311)
├── Start_Malgudi.bat          # Start paired live Hub (3000) + ERP (5173/8080)
├── Start_Full_Software.bat    # Full live launcher (non-demo)
├── Setup_PC2.bat              # Prerequisites & MySQL setup helper
│
├── backend/
│   ├── server.js              # Express server & REST API routes
│   ├── leadDb.js              # JSON lead DB engine (CRUD, import, workflow)
│   ├── leadSync.js            # Excel parsing & RFQ helpers
│   ├── projectsDb.js          # Project handover & milestone DB
│   ├── projectWorkflow.js     # Drawing/approval/production workflow logic
│   ├── salesDocs.js           # PO & Invoice register + currency normalization
│   ├── hubUsersDb.js          # Hub user management & module permissions
│   ├── localWorkbooks.js      # Optional local Excel workbook loader
│   ├── notifier.js            # SMTP email alerts & OTP handler
│   ├── rfqPdf.js              # PDFKit letterheaded RFQ generator
│   ├── reportGenerator.js     # Branded PDF/Word executive report builder
│   ├── .env.example           # Template for local SMTP configuration
│   └── data/                  # 🔒 Local-only live data (gitignored)
│
├── docs/
│   ├── demo/
│   │   ├── run-demo.js        # 🎭 Isolated fictional demo server (port 4310)
│   │   ├── LINKEDIN_POST.md   # Showcase copy
│   │   └── screenshots/       # Sanitized demo screenshots
│   ├── SALES_USER_GUIDE.md
│   ├── SERVICE_USER_GUIDE.md
│   └── SERVICE.md
│
└── frontend/
    ├── index.html             # Public product website + RFQ modals
    ├── login.html             # Staff sign-in (password / OTP / Demo shortcut)
    ├── leads.html             # Lead Tracker analytics dashboard
    ├── lead-register.html     # Full-screen Lead Register CRUD
    ├── rfq.html               # Incoming RFQ inbox
    ├── sales.html             # Sales Overview, PO & Invoice register
    ├── projects.html          # Project Tracker, Dashboard & Planning
    ├── services.html          # Services & AMC pipeline dashboard
    ├── design.html            # Design Team technical work queue
    ├── accounts.html          # Accounts, GST & Export Invoice generator
    └── shared/                # Navigation, themes, charts, period filter, media
```

---

## 🔌 Key API Endpoints

| Group | Method & Endpoint | Description |
|---|---|---|
| **Health** | `GET /api/health` | Server status & mode (`live` / `demo`) |
| **Auth** | `POST /api/hub/login` · `POST /api/hub/logout` · `POST /api/hub/change-password` | Session login, logout & self-service password change |
| **Login check** | every `/api` route (`backend/hubAuth.js`) | Needs a Hub sign-in with the right page, or an ERP login of our company. Public: sign-in, website RFQ form, brochure, site photos. New routes must be added to `RULES` |
| **Leads** | `GET /api/leads?year=2026-2027` · `POST` · `PATCH /:id` · `DELETE /:id` | Lead Tracker & Register CRUD (FY-scoped) |
| **ERP Feed** | `GET /api/erp/leads?year=2026-2027` | Structured lead list consumed by the ERP Quotation Builder |
| **RFQs** | `GET /api/rfq` · `POST /api/rfq` · `GET /api/rfqs/pending` · `POST /api/rfq/pdf` | Website RFQ intake & PDFKit RFQ sheet generation |
| **Sales & Accounts** | `GET /api/sales/docs` · `POST /api/sales/docs` · `PATCH /:id` · `DELETE /:id` | PO & Invoice register powering Sales & Accounts dashboards |
| **Projects** | `GET /api/projects` · `POST` · `PATCH /:id` · `GET /api/project-planning` | Project tracking, milestones & planning charts |
| **Services** | `GET /api/services` | AMC, installation, health checkup & spares feed |
| **Design** | `GET /api/design/handoffs` | Tech-only handoffs (PO/quotation amounts stripped) |
| **Reports** | `POST /api/reports/leads?format=pdf\|word` | Executive pipeline report export |

---

## 🏠 Full Live Setup (Private Office / Local PC Only)

If deploying privately with real operational data (never commit real data back to GitHub):

1. Install **Node.js 22+**, **Java 17**, **Maven**, and **MySQL 8.x**.
2. Clone `BI-Hub` (as `malgudi-hub`) and `erp-system` side-by-side.
3. Run `Setup_PC2.bat` once to configure MySQL `erp_db` and install packages.
4. Copy `backend/.env.example` to `backend/.env` if enabling SMTP email alerts or OTP login.
5. Double-click `Start_Malgudi.bat` (starts BI Hub `:3000`, ERP frontend `:5173`, ERP API `:8080`).
6. On office Wi-Fi phones, open `http://<host-lan-ip>:3000` and select **Add to Home Screen**.

See [`SETUP_GUIDE.md`](SETUP_GUIDE.md) and [`GUIDEBOOK.md`](GUIDEBOOK.md) for detailed configuration steps.

---

## 🔒 Data Privacy & Git Safety Rules

- **`backend/data/` is strictly gitignored** — keep real leads, RFQs, quotation PDFs/DOCX, POs, Excel workbooks, and backups exclusively on private office storage.
- **No `.env` or credentials in Git** — copy `backend/.env.example` locally.
- **Office PC upgrade note:** If an older checkout still tracks files inside `backend/data/`, **back up `backend/data/` before running `git pull`**, then restore them into `backend/data/` afterward. Once untracked, future `git pull`s will never touch your local data.
- **Design isolation:** `/api/design/handoffs` strips financial and PO fields from Design views.

---

## ✨ Recent Updates (Dec 21–23, 2026)

- **ERP-Style Period Filter & Home Filters (`8a8fd9d`)**: Added `This Month / Last Month / This FY / All Time / Custom Range` via `frontend/shared/period-filter.js` (honoring `?fFrom=&fTo=` URL links) and working filters across the Home executive dashboard.
- **One-Click `Start_Malgudi.bat` (`ed961f6`, `e9194aa`)**: Starts BI Hub (`:3000`), ERP frontend (`:5173`), and ERP API (`:8080`) together without registering Windows sign-in auto-start; passwords removed from docs.
- **Phone Layout & Installable PWA (`8eb3854`)**: Responsive mobile views (`☰` navigation drawer, horizontal swipeable tables with sticky company column in Lead Register) and `Add to Home Screen` app support over office Wi-Fi (zero business data stored on the phone).
- **Zero Tracked Company Data & Enriched Demo Mode (`3af59be`)**: Untracked and gitignored `/backend/data/` completely while expanding fictional multi-month Demo Mode fixtures across Leads, Sales, Projects, Services, and Accounts.
- **Updated LinkedIn Showcase Copy (`f8cf253`)**: Refreshed `docs/demo/LINKEDIN_POST.md` for the final HR Groups demo videos (`1 min 28 s` PC & Phone side-by-side and `1 min 52 s` full-screen walkthrough, with HR Groups intro/outro audio and top-right logo).

---

## 🤝 Companion Repository

- **[ERP System (`HR014/erp-system`)](https://github.com/HR014/erp-system)** — Engineering costing sheets, rate sheet management, and A4 techno-commercial quotation builder (React 19 + Vite + Spring Boot 3.5 + MySQL).


HR GROUPS
