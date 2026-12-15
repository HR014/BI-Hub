# LinkedIn Launch Kit — Malgudi BI Hub & Engineering ERP

---

## 🎯 Post Header Options (Pick 1 Top Hook Line)

**Option A (Recommended — Real Operations → Custom Software):**
> **Most SMEs force their team to fit rigid off-the-shelf software. We did the opposite: we mapped how a crane manufacturing company actually works from first inquiry to dispatch — and built the exact software around it (100% offline-capable).**

**Option B (Problem → Solution Punchy Hook):**
> **From scattered Excel sheets, WhatsApp RFQs, and manual Word quotes to a unified, offline-first Business Intelligence Hub & Engineering ERP — built from the shop floor up.**

**Option C (Architecture & Ownership Hook):**
> **Zero cloud lock-in. Zero per-seat SaaS fees. Here is how we engineered an end-to-end Inquiry-to-Dispatch platform + interactive Website Mascot (*Mr. Crane*) for industrial crane manufacturing.**

---

## 📝 Full Ready-to-Publish LinkedIn Post Body

Most engineering & manufacturing SMEs run on fragmented tools: RFQs in emails and WhatsApp, lead trackers in Excel, quotations in Word templates, costing in separate spreadsheets, and project updates buried in chats.

Instead of forcing teams into a generic SaaS tool, we shadowed every department inside a real crane manufacturing workflow and translated their exact daily process into two modular, **offline-first** software applications:

### 🌐 1. Interactive Public Website + Mascot Assistant ("Mr. Crane")
- Customers browse product portfolios (**Single/Double Girder EOT Cranes, Gantry Cranes, Jib Cranes, LCS Workstation Systems & Carl Stahl Electric Hoists**), submit structured technical RFQs, and interact with **Mr. Crane** — our custom animated brand mascot & quick-spec assistant.

### ⚙️ 2. Offline-First & Local-LAN Architecture (Built for Real Factories)
- **Runs Locally Without Internet Lock-In**: Host on an office PC and access across the factory/office Wi-Fi (`BI Hub` on Node.js/Express + JSON DB; `ERP` on Java 17 / Spring Boot + MySQL + React/Vite).
- **Offline Quotation Folder Sync**: Directly scans local/shared quotation folders (`Sales` & `Service` separately), automatically parses uploaded/offline PDFs (line items, technical specs & commercial totals), and updates Lead Status & Values in one click.
- **Offline Document Generation**: Generates standardized multi-page A4 PDF quotations (`Page X of Y`), executive Lead/Sales PDF & Word reports, and Outlook drafts locally without external APIs.
- **Automated Local Backups & Clean PC2 Setup**: Built-in backup exporter (`erp.sql` + JSON snapshots), role-based module permissions, and one-click Demo Mode (`Port 4310 & 4311`) with isolated fictional data.

### 🔄 3. End-to-End Business Workflow in One Connected System
1. **Marketing & Lead Inbox (`BI Hub`)**: Website & team RFQs land in a live popup inbox. Sales inquiries move directly to the **Lead Register** with full FY analytics and 14 live KPIs in the **Lead Tracker**.
2. **Engineering Costing & Working Engine (`ERP`)**: Automated **SGEOT / DGEOT / LCS Rail & Bay-wise** structural & hoist costing (`%` or fixed margin rules, `Total CT = Span + 1m`) — pushes straight into a quotation in one click.
3. **Multi-Page Quotation Builder (`ERP`)**: Handles **Sales (`601+`)** and **Service (`302+` AMC/Installation/Audit/Spares)** separately, embeds technical CAD visuals, exports formatted A4 PDFs with automatic revision tracking (`R1`, `R2`), and syncs totals back to BI Hub.
4. **Projects & Design Isolation (`BI Hub`)**: Converts won POs into a 10-stage engineering checklist (`Design → Procurement → Fabrication → QC → Dispatch → Commissioning`) while stripping confidential commercial pricing from the Design team view.
5. **Sales PO Reconciliation & Dual Billing (`BI Hub Accounts`)**: Tracks `OPEN / PARTIAL / CLOSED` Purchase Orders and generates both **Indian GST Tax Invoices** and **International USD Export Invoices** (LUT / RODTEP / SWIFT).

**Tech Stack:**  
`Java 17` · `Spring Boot 3` · `MySQL` · `React 19` · `Vite 7` · `Node.js` · `Express` · `Chart.js` · `PDFKit` · `html2pdf.js`

🎥 Watch the walkthrough below: starting on our public website with **Mr. Crane**, then switching into isolated **Demo Mode** across **BI Hub & ERP**!

#SoftwareEngineering #FullStackDevelopment #ManufacturingTech #ERP #BusinessIntelligence #Java #SpringBoot #ReactJS #NodeJS #OfflineFirst #IndustrialAutomation #SystemDesign #MakeInIndia
