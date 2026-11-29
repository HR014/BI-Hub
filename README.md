# Malgudi Cranes & Equipments Pvt. Ltd. — Website & BI Hub

Official customer-facing website, technical RFQ portal, and internal Business Intelligence (BI) & Lead Management Hub for **Malgudi Cranes & Equipments Pvt. Ltd.** (Bhosari, Pune).

---

## 1. Key Features

### Public Website (`frontend/index.html`)
- **Product Showcase**: Double Girder EOT, Single Girder EOT, Gantry/Semi-Gantry, Jib Cranes, and Electric Wire Rope & Chain Hoists.
- **Technical RFQ Forms**: Equipment-specific inquiry forms that automatically:
  - Email `sales@malgudicranes.com` + send an instant acknowledgment email to the customer via **Hostinger SMTP** (`nodemailer`).
  - Log to `RFQ.xlsx` and queue into the **Sales Incoming RFQ Inbox** (`incoming_rfqs.json`).
  - Provide 1-click **Confirm on WhatsApp** (`+91 89569 47817`).
- **Mr. Crane Interactive Mascot**: Appears on scroll/interaction on a rotating branded stage, switches gesture on hover, and opens a smart product/RFQ chatbot.

### Internal BI Hub & Lead Management
- **Left Sidebar Navigation (`frontend/shared/nav.js`)**: Role-based access across `Home`, `Lead Tracker`, `Lead Register`, `Sales`, `Projects`, `Services`, `Design`, and `Accounts`.
- **Lead Tracker (`frontend/leads.html`)**:
  - KPI postcards, interactive Chart.js analytics (with Compact / Standard / Large size switcher), and FY switcher (`2025-2026`, `2026-2027`).
  - **JSON Database (`backend/data/lead_tracker_db.json`)**: Reads `Lead Tracker.xlsx` read-only without ever modifying or locking the original Excel file.
  - **Incoming RFQ Sales Popup**: Alerts Sales when new RFQs arrive from the website or team owners (`Lead shared by <Owner>`), with 1-click **Move to Lead Tracker (as NEW)**.
  - **Pending Quotations Center**: Generates pending quotation lists for **WhatsApp**, **Email**, and **CSV export**, plus cross-checks/merges `RFQ.xlsx`.
  - **Floating `❓ Help Me` Guide**: Step-by-step user guide popup.
- **Full-Screen Lead Register (`frontend/lead-register.html`)**:
  - Dedicated full-screen register with 7 interactive KPI postcards, search, date range, FY, status, source, owner, quotation file filter, and sorting (`Newest / High Sr` default).
  - **Inline Updates**: Change `Inquiry Status`, attach/view Quotation PDFs (`backend/data/quotations/`), edit `Quotation Shared Value` & `Order Value (Received)`.
  - **1-Click Call & WhatsApp**: `📞` (`tel:+91...`) and `💬 WA` button (sends full Malgudi company profile & catalog link on WhatsApp and automatically updates status to `WHATSAPP`).
  - **Excel / CSV Import (IndiaMART / TradeIndia)**: Includes live **Excel Header Check & Column Mapping**, Lead Source/Owner/Status defaults, 12-digit `91...` phone normalization, duplicate skipping, and **1-Click Undo Last Import**.
  - **Bulk Actions & Delete**: Select rows (or use active filters) to bulk update status or delete fake/irrelevant leads.
- **Order-to-Project-Design-Service Handoff**:
  - Assign confirmed (`WIN`) orders to Project Team with Combined or Separate **Supply PO** & **Installation PO** uploads (`backend/data/pos/`).
  - Progress through `Assigned to Project` → `Assigned to Design` → `Assigned to Service` → `Dispatched & Billed`.
  - **Design Team Isolation (`GET /api/design/handoffs`)**: Shares Technical Sheet & Engineering Specs only — PO values, PO files, and Quotations are stripped out.

---

## 2. Technology Stack

- **Backend**: Node.js, Express (`^4.18.2`), `cors`, `dotenv`, `nodemailer` (`^10.6.1`), `xlsx` (`^0.18.5`)
- **Frontend**: Vanilla HTML5, CSS3, JavaScript (ES6+), Chart.js `4.4.1`, SheetJS (`xlsx`), Tesseract.js (OCR screenshot RFQ intake)
- **Storage**: JSON DB (`backend/data/lead_tracker_db.json`, `incoming_rfqs.json`) + local document folders (`backend/data/quotations/`, `backend/data/pos/`) + read-only Excel import (`Lead Tracker.xlsx`)

---

## 3. Folder Structure

```text
malgudi-hub/
├── README.md
├── .gitignore
├── backend/
│   ├── package.json
│   ├── .env                 # SMTP credentials (ignored by git — create locally)
│   ├── server.js            # Express API & static frontend server
│   ├── leadDb.js            # JSON Lead Tracker DB, Excel import/undo, PO handoffs
│   ├── leadSync.js          # Read-only Excel helpers & WhatsApp reminder builders
│   ├── notifier.js          # Hostinger SMTP RFQ emails & 6-digit Email OTP
│   └── data/
│       ├── Lead Tracker.xlsx
│       ├── lead_tracker_db.json
│       ├── incoming_rfqs.json
│       ├── quotations/      # Uploaded quotation PDFs/docs
│       └── pos/             # Uploaded Supply & Installation PO files
└── frontend/
    ├── index.html           # Public website + Customer portal + Mr. Crane
    ├── login.html           # Staff login (Username / Email + Free Email OTP)
    ├── leads.html           # Lead Tracker analytics & management
    ├── lead-register.html   # Full-screen Lead Register & KPI postcards
    ├── sales.html / projects.html / services.html / design.html / accounts.html
    └── shared/
        ├── nav.js           # Auth, role permissions, left sidebar, Sign In modal
        ├── style.css        # Core theme & left sidebar styles
        ├── home.css / home.js
        └── mr_crane.png / mr_crane_hover.png
```

---

## 4. Local Setup & Running

1. **Install dependencies**:
   ```bash
   cd backend
   npm install
   ```

2. **Create `backend/.env`** (for Hostinger SMTP & Free Email OTP):
   ```env
   SMTP_HOST=smtp.hostinger.com
   SMTP_PORT=465
   SMTP_USER=sales@malgudicranes.com
   SMTP_PASS=YOUR_HOSTINGER_EMAIL_PASSWORD
   SMTP_FROM="Malgudi Cranes & Equipments" <sales@malgudicranes.com>
   SALES_NOTIFY_EMAIL=sales@malgudicranes.com
   PUBLIC_URL=https://malgudicranes.com
   ```

3. **Start the server**:
   ```bash
   npm start
   ```
   Open **http://localhost:3000** in your browser.

---

## 5. Staff Accounts & Email OTP Login

Staff can sign in using **Username or Email + Password**, OR click **`📧 Sign In with Free Email OTP`** to receive a 6-digit verification code via Hostinger SMTP.

| Role | Username | Email ID | Default Password | Auto-Assigned Lead Owner | Accessible Modules |
|---|---|---|---|---|---|
| Admin | `admin` | `admin@malgudicranes.com` | `admin123` | `SALES` | All Modules |
| Sales & Marketing | `sales` | `sales@malgudicranes.com` | `sales123` | `SALES` | Home, Lead Tracker, Lead Register, Sales |
| Marketing & Sales 1 | `sales_1` | `sales1@malgudicranes.com` | `sales1@123` | `SALES_1` | Home, Lead Register |
| Marketing & Sales 2 | `sales_2` | `sales2@malgudicranes.com` | `sales2@123` | `SALES_2` | Home, Lead Register |
| Marketing | `marketing` | `marketing@malgudicranes.com` | `marketing123` | `SALES` | Home, Lead Tracker, Lead Register |
| Manager | `manager` | `manager@malgudicranes.com` | `manager456` | `SALES` | Home, Lead Tracker, Lead Register, Sales, Projects |
| Projects | `projects` | — | `projects123` | — | Home, Projects |
| Services | `services` | — | `services123` | — | Home, Services |
| Design | `design` | — | `design123` | — | Home, Design |
| Accounts | `accounts` | — | `accounts789` | — | Home, Accounts |

> **Security Note**: Demo credential quick-fill pills and pre-filled inputs have been removed from both `login.html` and the `Sign In` modal in `nav.js`. Before deploying publicly on a custom domain, change default passwords in `frontend/shared/nav.js`.

---

## 6. Key API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/leads?year=2026-2027` | Fetch leads from `lead_tracker_db.json` |
| `POST` | `/api/leads` | Add a new lead directly to JSON DB |
| `PATCH` | `/api/leads/:idOrSr` | Update lead status, values, or fields |
| `DELETE` | `/api/leads/:idOrSr` | Delete a single lead |
| `PATCH` | `/api/leads/bulk-update` | Bulk update status across selected/filtered leads |
| `POST` | `/api/leads/bulk-delete` | Bulk delete selected/filtered leads |
| `GET` | `/api/leads/company-lookup?q=...` | Autocomplete past companies across all FYs |
| `POST` | `/api/leads/import-excel` | Import IndiaMART/TradeIndia Excel/CSV with `columnMap` |
| `POST` | `/api/leads/import-excel/undo` | Undo the last Excel import batch |
| `POST` | `/api/leads/import-rfq` | Cross-check & merge `RFQ.xlsx` into JSON DB |
| `POST` / `GET` | `/api/leads/:idOrSr/quotation-file` | Upload / view quotation PDF/doc |
| `POST` | `/api/leads/:idOrSr/assign-project` | Upload Supply/Install PO & assign to Project Team |
| `PATCH` | `/api/leads/:idOrSr/workflow` | Advance stage (`Project` → `Design` → `Service` → `Dispatched & Billed`) |
| `GET` | `/api/design/handoffs` | Tech-only feed for Design Team (no PO/Quotation data) |
| `GET` | `/api/erp/leads` | Structured JSON feed with quotation file URLs for ERP |
| `GET` / `POST` | `/api/rfqs/pending` | Incoming RFQ Sales popup inbox |
| `POST` | `/api/auth/send-otp` & `/api/auth/verify-otp` | Free 6-digit Email OTP via Hostinger SMTP |

---

## 7. Hosting & Deployment Checklist

1. **Keep the GitHub repository (`HR014/BI-Hub`) Private** (since `lead_tracker_db.json`, `quotations/`, and `pos/` hold customer contact and PO data).
2. **Never commit `backend/.env`** (already excluded in `.gitignore`).
3. **Free Hosting Options**:
   - **Option A — Cloudflare Tunnel (Active for Live Malgudi Data)**:
     - Double-click `start-malgudi-hub.bat` (starts `node server.js` on port `3000` + `cloudflared tunnel --protocol http2 --url http://localhost:3000`) for instant free HTTPS access with zero data loss and zero sleep timeouts.
     - For permanent domain binding (`https://malgudicranes.com`), map `malgudicranes.com` and `www.malgudicranes.com` in Cloudflare Zero Trust Tunnels to `http://localhost:3000` (`trust proxy` is enabled in `backend/server.js`).
   - **Option B — Render.com (Free Web Service / Interview Demo)**: Root Directory `backend`, Build `npm install`, Start `npm start`, and add the `.env` variables in Render's Environment settings. *(Note: Render Free uses an ephemeral filesystem, so connect a free cloud DB such as MongoDB Atlas / Supabase / PostgreSQL if editing leads in the cloud.)*
