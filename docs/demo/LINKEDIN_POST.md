# 📢 LinkedIn Demo Post & Screenshot Collection Guide

> **Privacy Rule**: All screenshots and demo records in this folder are generated from `node docs/demo/run-demo.js` (port `3099`) using **100% fictional sample data** (`Apex Heavy Engineering`, `Zenith Logistics`, `Vanguard Steelworks`, etc.). No real company records, pricing, or client details are included.

---

## 📝 Ready-to-Publish LinkedIn Post

**Headline / Hook:**
Most manufacturing & engineering SMEs run their entire sales, costing, projects, and billing pipeline across disconnected Excel sheets, WhatsApp chats, and emails.

So I built a **Modular Business Intelligence (BI) Hub + Engineering ERP Platform** from scratch — turning inquiry-to-dispatch into a single, connected workflow.

**What the System Does (End-to-End Workflow):**
1. **Marketing & Lead Capture (`BI Hub`)**: Website & team RFQs flow into a live Inquiry Inbox. Sales-1/Sales-2 inquiries marked *Quotation Required* automatically move to the Lead Register while alerting the Sales Team in real time.
2. **Engineering Costing & Quotation Engine (`ERP — Spring Boot + React + MySQL`)**: Sales picks a Lead Reference directly from BI Hub, configures technical specs (EOT Cranes, Jib Cranes, Gantry, KBK, Electric Chain/Wire Rope Hoists), runs automated margin & structural costing, and exports multi-page A4 PDF quotations with `Page X of Y` footers and automatic revision tracking (`R1`, `R2`).
3. **Sales & PO Reconciliation (`BI Hub`)**: Purchase Orders and Tax Invoices reconcile automatically (`OPEN` / `PARTIALLY CLOSED` / `CLOSED`) with live Target Turnover tracking.
4. **Projects & Design Handover (`BI Hub`)**: Sales assigns a PO to Projects (keeping commercial amounts hidden from Design/Engineering), auto-generating a 10-stage execution checklist (`Design → Procurement → Fabrication → QC → Dispatch → Commissioning`) with GA drawing approvals.
5. **Accounts & Export/Domestic Billing (`BI Hub`)**: Generates both **International Export Invoices** (USD/EUR, LUT, RODTEP/FEMA declarations, SWIFT/MICR) and **Indian GST Tax Invoices** (CGST/SGST/IGST) straight from pending POs.

**Why Two Modular Apps (`BI Hub` + `ERP`)?**
- **BI Hub** (`Node.js` + `Express` + `Chart.js` + `JSON DB`) stays fast and universal for any company.
- **ERP** (`Java 17` + `Spring Boot` + `MySQL` + `React/Vite`) acts as an optional multi-tenant add-on that companies can register for when they need engineering costing & quotation automation.

**Tech Stack:**
`Java 17` · `Spring Boot 3` · `MySQL` · `React` · `Vite` · `Node.js` · `Express` · `Chart.js` · `html2pdf.js`

#FullStackDevelopment #Java #SpringBoot #ReactJS #NodeJS #ERP #BusinessIntelligence #ManufacturingTech #SystemDesign #SoftwareEngineering

---

## 🖼️ Screenshot Collection Order (for LinkedIn Carousel / Post)

Capture or use the sanitized screenshots in `docs/demo/screenshots/`:

| Slide | File | Screen | Caption for LinkedIn Carousel |
|-------|------|--------|-------------------------------|
| **1** | `01_lead_tracker.png` | **Lead Tracker Analytics** | **1. Real-Time Lead Pipeline**: Live KPIs, monthly trends, funnel conversion, and follow-up tracking — zero manual Excel formulas. |
| **2** | `02_projects_tracker.png` | **Projects Execution & Activities** | **2. Sales → Projects Handover**: POs convert into tracked execution projects with a 10-step checklist and Design isolation (no commercial amounts exposed). |
| **3** | `03_accounts_invoice.png` | **Accounts & Invoice Generator** | **3. Dual-Format Billing**: Generate International Export Invoices (USD, LUT, RODTEP) or Indian GST Tax Invoices straight from pending POs. |
| **4** | `04_erp_quotation_builder.png` | **ERP Quotation & Costing Wizard** | **4. Engineering ERP**: Multi-company quotation builder (Spring Boot + React + MySQL) with hoist/crane rate sheets, revision tracking, and A4 PDF export. |

---

## 🔄 How to Re-Run the Safe Fictional Demo Anytime

```bash
# Start isolated fictional demo on http://localhost:3099 (zero live office data)
node docs/demo/run-demo.js
```
Open `http://127.0.0.1:3099/login.html` and sign in with `admin` / `demo123` (or `admin123`).
