# 🏗️ Malgudi BI Hub v2.3 — Complete Setup Guide

## Service quotations · December 2026

[Service RFQ walkthrough](docs/SERVICE.md) covers upload, attachment retry, manual entry, pricing, draft recovery and sharing checks. Use **Services → Upload RFQ** in BI Hub and select **Prepare quotation** on the saved row. In ERP choose **Service** for manual work. The customer sheet leads directly to Commercials and the final offer. Review service-specific payment, delivery, warranty and scope wording before issue. Equipment quotations retain their technical sheets.

After a release, check that Services loads shared/service-rfqs.js and that both apps are using compatible versions. Use a hard refresh after saving edits. Confirm the ERP company selector loads before attempting a handoff.

## FILE STRUCTURE
```
malgudi-hub/
├── backend/
│   ├── server.js               ← Node.js server (serves everything)
│   ├── package.json
│   └── data/
│       ├── leads.json          ← Sample fallback data (built-in)
│       ├── Lead Tracker.xlsx   ← or in a `LEAD TRACKER` folder above malgudi-hub
│       ├── Sales.xlsx
│       ├── Projects.xlsx
│       ├── Services.xlsx
│       ├── Design.xlsx
│       └── Accounts.xlsx
│
└── frontend/
    ├── login.html              ← Login page
    ├── index.html              ← Home page (professional hero slider)
    ├── leads.html              ← Lead Tracker (full analytics)
    ├── sales.html              ← Sales dashboard
    ├── projects.html           ← Projects tracker
    ├── services.html           ← Services / AMC dashboard
    ├── design.html             ← Design jobs tracker
    ├── accounts.html           ← Accounts dashboard
    └── shared/
        ├── style.css           ← Shared stylesheet
        └── nav.js              ← Auth, navigation, helpers, Google Sheets config
```

---

## 🚀 PART 1 — RUN ON YOUR PC (5 minutes)

### Step 1: Install Node.js
Install Node.js 22.12+ for the Hub and ERP setup.

### Step 2: Install dependencies
```powershell
cd C:\path\to\malgudi-hub\backend
npm ci
```

### Step 3: Start server
```powershell
node server.js
```
You'll see:
```
🏗️  ═══════════════════════════════════════════
    MALGUDI CRANES BI HUB — v2.0
    ═══════════════════════════════════════════

🚀  Server running at: http://localhost:3000
🌐  Share with office: http://192.168.1.105:3000
```

### Step 4: Open in browser
http://localhost:3000

Use your assigned staff account. Configure SMTP in `backend/.env` for email OTP and RFQ notifications. See `backend/.env.example` for the supported keys.

---

## 📊 PART 2 — CONNECT YOUR EXCEL DATA

### Fastest method — just drop your file:
1. Keep `Lead Tracker.xlsx` in a folder named `LEAD TRACKER` in any folder above `malgudi-hub`, or copy it to `backend/data/`. It is read only when the Hub database is first created
2. Make sure the first sheet is named **Lead Tracker** (or it reads any first sheet)
3. Restart server: Ctrl+C then `node server.js`
4. Dashboard auto-reads the file — no config needed!

### Column headers expected (Lead Tracker.xlsx):
```
Sr No | Date | Company Name | Location | State | Product Type | 
Capacity/Specs | Phone | Email | Inquiry Status | Contact Person | 
Lead Source | Lead Owner | Quotation No | Quotation Date | 
Expected Order Value | Quotation Status | Order Loss Analysis | Remarks
```

### Other Excel files (add these to backend/data/):
| File | Sheet Name | Used By |
|------|-----------|---------|
| Lead Tracker.xlsx | Lead Tracker | leads.html |
| Sales.xlsx | Sales | sales.html |
| Projects.xlsx | Projects | projects.html |
| Services.xlsx | Services | services.html |
| Design.xlsx | Design | design.html |
| Accounts.xlsx | Accounts | accounts.html |

---

## 🌐 PART 3 — OFFICE LAN ACCESS

### Find your PC's IP:
```powershell
ipconfig
# Look for IPv4 Address: 192.168.1.XXX
```

### Share with colleagues:
Tell them to open: `http://192.168.1.XXX:3000`

### Windows Firewall — allow access:
```powershell
# Run as Administrator:
netsh advfirewall firewall add rule name="Malgudi BI Hub" dir=in action=allow protocol=TCP localport=3000
```
OR: Windows Defender Firewall → Advanced → Inbound Rules → New Rule → Port 3000 → Allow

---

## 📊 PART 4 — GOOGLE SHEETS LIVE DATA

Instead of Excel, connect directly to Google Sheets for real-time updates!

Use the JSON stores for live office records. Use the optional Google Sheets route below for sample data intended for public sharing.

### Step 1: Prepare your Google Sheet
1. Open Google Sheets with your lead data
2. Name the sheet tab exactly: `Lead Tracker`
3. Headers must match the column names above

### Step 2: Publish to web
1. File → Share → Publish to web
2. Select sheet: **Lead Tracker**
3. Format: **CSV**
4. Click **Publish** → Copy the URL

### Step 3: Configure nav.js
Open `frontend/shared/nav.js` and update these 2 lines:
```javascript
GSHEET_URL: 'https://docs.google.com/spreadsheets/d/YOUR_ID/pub?gid=0&single=true&output=csv',
USE_GSHEETS: true,   // ← change false to true
```

### Step 4: Verify
- Dashboard header shows "🟢 Google Sheets Live"
- Add a row to your sheet → dashboard updates in 30 seconds

### If CORS error, use this URL format instead:
```
https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/gviz/tq?tqx=out:csv&sheet=Lead%20Tracker
```

**Priority order:** Backend API (Excel) → Google Sheets → Sample Data

---

## 🔁 PART 5 — AUTO-START (Keep server always running)

### Method A: PM2 (Best — restarts if server crashes)
```powershell
npm ci -g pm2
cd C:\path\to\malgudi-hub\backend
pm2 start server.js --name "malgudi-hub"
pm2 startup
pm2 save
```

### Method B: Windows Task Scheduler
```powershell
# Run once as Administrator:
schtasks /create /tn "MalgudiHub" /tr "node C:\path\to\malgudi-hub\backend\server.js" /sc onlogon /ru %USERNAME% /f
```

### Method C: Startup BAT file (simplest)
Create `start-malgudi.bat`:
```batch
@echo off
cd /d C:\path\to\malgudi-hub\backend
node server.js
```
Press Win+R → `shell:startup` → Place the .bat file there

---

## 🔐 PART 6 — CHANGE PASSWORDS

Configure staff access for the office environment. The frontend contains development account and role handling. A public deployment requires server-enforced authentication and authorization.

---

## 📱 PART 7 — PHONE APP (OFFICE WI-FI)

BI Hub and ERP install on a phone as apps, with their own Malgudi icon. They run from the office PC, so the phone must be on the office Wi-Fi and the PC must be running them (`Start_Malgudi.bat`).

1. Connect the phone to the office Wi-Fi.
2. Open the address that `Start_Malgudi.bat` shows, for example `http://192.168.0.121:3000` for BI Hub or `http://192.168.0.121:5173` for ERP.
3. Add it to the home screen:
   - **iPhone (Safari):** Share button → **Add to Home Screen**. It opens full screen, like an app.
   - **Android (Chrome):** ⋮ menu → **Add to Home screen** (or **Install app** when offered).
4. Open the Malgudi icon and sign in with your own account.

On phones the module menu is behind the **☰** button at the top left.

**Keep the address fixed.** Give the office PC a reserved address in the Wi-Fi router (DHCP reservation), so the phone icons keep working after the PC restarts.

**Android full-screen and offline page.** Android Chrome only opens the app full screen, and shows the "Can't reach the Malgudi server" page off the office Wi-Fi, when the address starts with `https://`. On a plain `http://` office address it still works, but opens with the browser's address bar. To get full screen, serve the Hub and ERP over `https://` with a certificate the phones trust.

Phone apps never store leads, sales or quotations on the phone. Every screen loads fresh from the office PC.

---

## 🗺️ NETWORK DIAGRAM
```
Office WiFi Router
       │
       ├── Your PC (Server)     → runs node server.js
       │      IP: 192.168.1.105   port: 3000
       │
       ├── Colleague PC         → http://192.168.1.105:3000
       ├── Manager Laptop       → http://192.168.1.105:3000
       ├── Sales Phone          → http://192.168.1.105:3000
       └── Accounts PC          → http://192.168.1.105:3000
```

---

## ✅ QUICK CHECKLIST

- [ ] Node.js installed (nodejs.org)
- [ ] `npm ci` done in backend/
- [ ] `node server.js` running — see green output
- [ ] Open http://localhost:3000 → login works
- [ ] `Lead Tracker.xlsx` is in the `LEAD TRACKER` folder (or backend/data/)
- [ ] Note your IP from `ipconfig`
- [ ] Firewall rule added for port 3000
- [ ] Colleagues can access via `http://YOUR_IP:3000`
- [ ] Use one-click `start.bat` to launch the local server and open the dashboard

---

## 🆕 LATEST UPDATES (FY 2026–27)

- **One-Click Startup (`start.bat`):** Double-click `start.bat` to start the Node.js server (`http://localhost:3000`) and automatically launch the dashboard. All API & static responses include `Cache-Control: no-store` so office PCs always stay synced.
- **100% Local JSON Storage:** Sales Overview, PO & Invoice Register, RFQ Sheet, Lead Register, and Accounts now run directly from `backend/data/*.json` on your PC server — no Google Sheets sync required.
- **Sales Overview & ₹50 Cr Turnover Bridge (`sales.html`):** Tracks ₹50.00 Cr Excl. GST (₹59.00 Cr Incl. GST) target, Realized Billed (MA vs MCE), Open/Partially Closed PO Backlog, Total Secured Pipeline, Shortfall, and Required Monthly Run-Rate.
- **PO & Invoice Tabs + Auto-Reconciliation:** Supports `OPEN`, `PARTIALLY CLOSED` (highlighting unbilled pending balance), `CLOSED`, and `STATUS UPDATE`, Tally Tax Invoice + e-Way Bill PDF extraction, Quotation Reference No auto-linking to Lead Register, and inline **PDF Preview** before downloading any PDF.
- **RFQ Sheet & Global Table Filters:** Includes `✏️ Edit`, `🗑️ Delete`, Bulk Status Update, Bulk Delete, Lead Status preservation on merge, and Excel-style column header Sort (`↕`) + Filter (`▾`) popovers across tables.
- **Live Accounts (`accounts.html`):** Displays live FY 2026–27 Billed Basic/Gross, Output GST, Pending PO Ageing, Entity Split, and Top Clients directly from `/api/sales/docs`.

---

## 🆘 TROUBLESHOOTING

| Problem | Solution |
|---------|----------|
| `Cannot find module 'express'` | Run `npm ci` in backend/ |
| `Port 3000 in use` | Set `PORT` in `backend/.env` and update dependent URLs |
| Colleagues can't connect | Check firewall rule, verify same WiFi network |
| Excel not loading | Verify file is in backend/data/, sheet name matches |
| Google Sheets CORS error | Use `gviz/tq?tqx=out:csv` URL format |
| Dashboard shows "—" everywhere | Excel has no data, or column names don't match |
| Login redirect loop | Clear browser sessionStorage (DevTools → Application) |

---

*Malgudi Cranes & Equipments Private Limited — BI Hub v2.0 © 2025*


## Connect the ERP quotation builder

Keep the Hub on port 3000. Follow the [ERP README](https://github.com/HR014/erp-system) to configure MySQL, start Spring Boot on port 8080 and run the React frontend on port 5173. Open **Sales > ERP System** in the Hub sidebar. It uses the Hub hostname and port 5173. Other office PCs need frontend and API addresses reachable from their browsers.

Use a sample enquiry to verify lead lookup, draft save and sharing. Back up the operational JSON stores and uploaded files together in private storage.

## Start Hub and ERP

Hub and ERP do not start on their own at Windows sign-in. Double-click `Start_Malgudi.bat` in the Hub checkout (or `Start Malgudi Hub and ERP.bat` in the folder above it) after installing both applications and configuring MySQL. It starts Hub on port 3000 and ERP on ports 5173 and 8080 in the background and opens both in the browser. It also lists the address other office PCs should use. `start.bat` and `Start_Full_Software.bat` still work the same way. If ERP is installed outside the sibling `erp-system` folder, set `MALGUDI_ERP_DIR` to its location first. Service logs are in `%LOCALAPPDATA%\Malgudi\Startup`.

To have them start at every Windows sign-in instead, run `Start_Malgudi_AutoBoot.bat --install "C:\path\to\malgudi-hub"` once from the ERP checkout. It adds a "Malgudi Hub and ERP" shortcut to the Startup folder (Win+R → `shell:startup`); delete that shortcut to turn auto-start off again.

> **Note:** The Spring Boot ERP backend needs ~45–60 seconds to initialize (Maven compile + Tomcat startup). The launcher waits up to 120 seconds for ports 3000, 5173, and 8080 to become ready. Check `%LOCALAPPDATA%\Malgudi\Startup\startup.log` if a service doesn't appear.
