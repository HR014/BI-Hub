# Malgudi Sales Team — Software Handover & User Guide

Welcome to the **Malgudi BI Hub** and **Malgudi ERP Core Platform**. This guide covers the complete daily workflow for the **Sales Team**.

---

## 1. Software Access Links & Login Rules

> **Important:** Office users must access the software from their own PCs using the office network links below and their personal **User ID & Password**. Do **not** edit files directly on the server PC.

| System | Office Network Link (LAN) | Login Details |
|---|---|---|
| **Malgudi BI Hub** (Leads, RFQs, Follow-Ups, Projects) | `http://<SERVER-IP>:3000` (e.g. `http://192.168.0.121:3000`) | Use your assigned Sales Username (`sales_1`, `sales_2`, etc.) & Password |
| **Malgudi ERP** (Quotation Generator & Costing) | `http://<SERVER-IP>:5173` (e.g. `http://192.168.0.121:5173`) | Use your assigned ERP Login ID & Password (`ROLE_SALES`) |

- **Change Your Own Password Anytime**: In BI Hub click **Password** in the header, and in ERP click **🔑 Password** in the header to update your personal password without needing Admin help.
- If you forget your ERP password, use **Forgot Password** on the login screen; the **Admin** will approve the reset from **Admin Approvals**.
- **Admin Panels, User Creation, Folder Paths, Rate Sheets, and Working Engine Master Rates** are restricted strictly to **Admin** accounts.

---

## 2. BI Hub — Daily Sales Workflow

### A. Adding a New Inquiry / RFQ
1. Open **Lead Tracker** (`leads.html`) or **Lead Register** (`lead-register.html`).
2. Click **Add RFQ** (or **📄 Upload RFQ**):
   - **Technical RFQ Sheet Tab**: Fill Customer Name, Contact Person, Phone, Email, City/State, Equipment Type, SWL, Span, HOL, Bay Length, Control Type, etc.
   - **Paste Email / WhatsApp Tab**: Paste raw inquiry text and click **⚡ Extract & Fill Technical RFQ Sheet** to auto-fill fields.
   - **Upload / Screenshot Tab**: Drop a PDF/screenshot or press **Ctrl+V** to extract details.
3. **Multiple Products in the Same Inquiry (`➕ Add Another Product`) & Instant Popup**:
   - Enter Customer/Contact details once and fill the first product's specs.
   - In the **Electric Hoist** RFQ panel, selecting **Other** for **Hoist Type**, **Hoist Make**, or **Beam Type** automatically sets **Right/Left Movement (Trolley)** to **`N/A`**.
   - Click **`➕ Add Another Product`** — it queues Product #1 and clears the technical fields so you can enter Product #2 (works in both **Add RFQ** and **Edit RFQ** modes).
   - Clicking **`💾 Save RFQ Lead`** (or submitting from the website RFQ modal) automatically creates separate linked inquiry rows (`Sr #...`) and immediately opens a confirmation popup with the registered `Sr #`.
4. **Inquiry Statuses**:
   - Set **Inquiry Status** to **`QUOTATION REQ.`** to send it directly to the Sales Engineering / ERP **Pending Quotations** queue with an incoming RFQ notification.
   - Use **`CONTACTED`** after initial client contact (WhatsApp / Call).

### B. Lead Follow-Ups & Loss Tracking
- Click **`📝 Word`** beside a quotation PDF (Lead Tracker or Lead Register) to download an editable Word copy. The PDF is not changed. Page breaks can move, so check the layout before sending. A PDF made of page pictures or scans downloads with a notice, because its text cannot be edited. This needs Microsoft Word on the PC that runs the Hub.
- Open **`QUOTATION SHARED`** or **`PO EXPECTED`** leads and click **`📝 F/U`** to log follow-up notes and set the **Next Follow Up** date.
- Check the **Follow-Up** tab to track overdue and today's scheduled follow-ups.
- Marking any lead **`LOST`** requires selecting/entering a **Lost Reason** so Sales Insights stay accurate.

### C. Assigning PO to Project & Design
- When a PO is received, update status to **`PO RECEIVED`** and upload the PO details/document.
- **Confidentiality Rule**: PO commercial amounts remain visible only to Sales/Accounts/Management and are **not** forwarded to Design. Attach quotation reference, notes, or GA drawings for the Project/Design team.

---

## 3. ERP — Sales Quotation Generator (`610+` Series)

### Step 1: RFQ & Customer Sheet
1. Click **`➕ New Quotation`** (or **`🔄 Revise Quotation`** for `R1`, `R2`, ...).
2. Fetch one or **multiple inquiries for the same customer**:
   - Type the **SR No.** (e.g. `2928`) or **Company Name** in **Quick Fetch by RFQ / SR No.** and press Enter, **OR**
   - Pick from **Pending Quotations (BI Hub)** queue.
   - Select multiple SR numbers for the same customer to combine them into one quotation.

### Step 2: Technical Specifications & Product Sheets
- Choose product type (**SGEOT**, **DGEOT**, **Jib Crane**, **LCS Crane**, **Wire Rope Hoist**, **Chain Hoist**, **Gantry**, **Goods Lift**, or **Other / Custom**).
- **Multiple Hoists / Multiple Areas**: Add additional hoist sheets or bay areas without overwriting existing technical sheets.

### Step 3: Commercial Pricing, Working Engine & Discounts
- Use **Costing / Working Engine** (`Offer A & B`) and click **`🚀 Push Option A to Quotation`** to auto-populate structured items and specs.
  > **Note:** Base Working Engine formulas & master rates (**Rates — Blue Cells**) are locked to **Admin Only**.
- Adjust **Markup (%)** or **Discount (%)** in Commercial Settings and click **`Apply`** (available for both Single Area and Multi-Area quotations).

### Step 4: Preview, Outlook Draft & Mark as Shared
1. Review the letterheaded preview (`Page X of Y` footer, GST breakup, Annexure-STC).
2. Click **Email / Share**:
   - Click **`Save PDF`** (saves with standard filename e.g. `630-CUSTOMER-SGEOT-14-Dec-26.pdf`).
   - Click **`Auto-Attach PDF & Open Outlook Draft`** — opens Outlook on **your own PC** with To/CC/BCC, Subject, and Body pre-filled.
   - Click **`📝 Download Word`** for an editable Word copy. Each page keeps its border, letterhead and footer.
   - Click **`Mark as Shared`** — marks the quotation `SENT` in ERP and automatically updates the matching lead(s) in BI Hub to **`QUOTATION SHARED`** with date and value.

---

## 4. Saved Quotations & Home Insights

- **Software-Only Standard View**: Use the **Source** filter (`ERP Software Only` / `All Sources`) or **`🧹 Keep Software Only`** to keep Saved Quotations focused on ERP-generated offers.
- **Original Folder PDF Access (`📄 PDF`)**: For synced/archived offers in `Y:\PC2\2026-27 Malgudi Pvt Ltd`, click **`📄 PDF`** to open the exact original PDF inline.
- **Duplicate & `₹0` Cleanup**:
  - **`🧹 Remove Duplicates`**: Automatically removes duplicate sequence+revision rows while keeping the primary ERP record.
  - **`🔄 Re-sync ₹0 Amounts`**: Re-parses manual multi-area PDFs (including multi-table `PROJECT COST` formats) and updates amounts accurately.
- **Home & Insights (`This Month` default)**:
  - Automatically counts only the **latest revision (`R1+`)** for revised quotations so pipeline totals are never double-counted.
  - Multi-product offers (e.g. `DG EOT-10T AND SG EOT 5T`) group cleanly as **`SGEOT / DGEOT`**.
