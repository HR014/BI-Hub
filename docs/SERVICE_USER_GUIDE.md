# Malgudi Service Team — Software Handover & User Guide

Welcome to the **Service Module** in **Malgudi BI Hub** and **Malgudi ERP Core Platform**. Service inquiries, RFQ sheets, quotation numbers, and PDF archives are completely separated from Sales.

---

## 1. Software Access Links & Login Rules

| System | Office Network Link (LAN) | Login Details |
|---|---|---|
| **Malgudi BI Hub** (Service Dashboard & Service RFQs) | `http://<SERVER-IP>:3000/services.html` | Use your assigned Service Username & Password |
| **Malgudi ERP** (Service Quotation Generator `302+`) | `http://<SERVER-IP>:5173` | Use your assigned ERP Login ID & Password (`ROLE_SERVICE`) |

- **Role Isolation**: When logged in with a Service role (`ROLE_SERVICE`), ERP displays **only Service quotations (`302+` series)** and keeps Sales quotations (`610+` series) hidden.

---

## 2. BI Hub — Service Dashboard & Service RFQ Sheet

### A. Service Dashboard (`services.html`)
- View **6 Live Service KPIs**: Total Service RFQs, Pending Quotes, Shared Value, AMC / Spares / Health Checkup / Installation breakdown, and Conversion metrics.
- Switch between **Table View**, **Charts**, and **One-Shot Service RFQ Cards** to inspect every service inquiry in one glance.
- Filter by Status, Service Type (**AMC**, **Installation**, **Health Checkup**, **Spares**), and Date Range.

### B. Service RFQ Sheet
- Clicking any Service inquiry opens the dedicated **Malgudi Letterheaded Service RFQ Sheet** (kept separate from the Sales standard RFQ format).
- Use the **ERP Access** button directly from the Service tab to jump into Quotation Preparation.

---

## 3. ERP — Service Quotation Generator (`302+` Series)

### Step 1: Serial Number & Standard Formats
- Service quotations automatically start from **`302`** in the format:
  `302-<CUSTOMER NAME>-<SERVICE TYPE>-<DD-MMM-YY>`
- Choose from **5 pre-built Standard Service Formats**:
  1. **AMC (Annual Maintenance Contract)** — Scheduled preventive visits, inspection checklists, breakdown support terms.
  2. **Installation & Commissioning** — Erection, load testing, commissioning, handover checklist.
  3. **Crane Health Checkup / Safety Audit** — Structural, mechanical, electrical, wire rope & brake inspection.
  4. **Spares Supply** — Part-wise itemized pricing, HSN, lead time & warranty terms.
  5. **Custom Service Requirement** — Blank editable scope & line items.

### Step 2: Pricing, Discount & Markup
- Enter unit rates or use **Discount (%)** (defaults to `0%`) and **Markup (%)**, then click **`Apply`** to recalculate line totals and GST (`18%`).
- Save as **DRAFT** or proceed to Step 4 (**Preview & Print**).

### Step 3: Sending via Outlook & Marking Shared
1. Click **Save PDF** to archive the Service PDF into the configured Service Quotation folder (`Y:\PC2\Service Quotations`).
2. Click **Auto-Attach PDF & Open Outlook Draft** to compose the email on **your own PC** with customer email, Subject (`302-...`), and signature pre-filled.
3. Click **`Mark as Shared`** to mark the Service quotation as **`SENT`** and sync status back to the BI Hub Service Dashboard.

### Step 4: Service Saved Quotations & Folder Sync
- Under **Saved Quotations**, Service users only see `302+` Service offers.
- Submitting a new Service RFQ on **`services.html`** immediately displays the **Service RFQ Saved [Sr #...]** confirmation popup and refreshes the register.
- Every Service user can update their own password anytime using **Password** in the BI Hub header or **🔑 Password** in the ERP header.
- Use **`📄 PDF`** to open the original PDF directly from the Service folder, **`🧹 Remove Duplicates`** if a synced file overlaps an existing sequence, and Search / Status / Date filters to track pending drafts.

## Spare parts and hoist prices

1. Open **Services → Spare Parts & Hoists**. Choose the hoist model or type a part name or number.
2. Select the choices, for example motor make or height of lift, enter the quantity and press **Add**.
3. Choose the service RFQ, or leave **New quotation**, and press **Prepare quotation in ERP**.

Prices are Carl Stahl website prices on the date shown, without margin. The ERP adds the margin last used on that PC.

To load new prices, replace the workbook in `Carl Stahl Price Lists` beside this project and run `node scripts/import-price-lists.js` in this folder. This writes `backend/data/price_catalog.json`, which is private and never committed. No restart is needed.
