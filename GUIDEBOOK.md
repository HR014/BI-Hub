# BI Hub guidebook

## Open Demo Mode

Run `Start_Demo.bat` on the demo PC. Open [the local sign-in page](http://127.0.0.1:4310/login.html) and choose **Open Demo Mode**. The button uses a local sample administrator. Never use this build for real records or expose it on a public network.

Start both projects on the same computer for this walkthrough.

1. In BI Hub, open the RFQ Sheet and Lead Register. Filter for EOT Crane and check the sample lead details.
2. In ERP, open Quotation Generator. Select Example Works 1 from BI Hub, choose the sample hoist and open Technical & Costing. Change the scope, calculate the price and save a draft.
3. Review Saved Quotations and the PDF preview. Customer email delivery is disabled. Use Mark as Shared only with fictional records.
4. In BI Hub, review Sales and Projects. Open the tracker to compare delivery priorities, then select a project to review equipment and approvals.

The demo has its own local storage. Edits persist between runs. A fresh checkout creates the full example dataset. Existing workspaces keep their saved records. Use a separate fresh folder for a clean presentation. Do not copy office databases, private settings, prices, attachments or exports.


[Setup](SETUP_GUIDE.md) · [Project overview](README.md) · [Quotation guide](https://github.com/HR014/erp-system/blob/main/GUIDEBOOK.md)

## 1. Follow one enquiry

Use a fictional customer requesting two single-girder cranes. In **Sales → RFQ Sheet**, record the capacity, span, lift and customer contact. Review the RFQ and merge it once. Find the resulting serial number in **Lead Register**, assign the salesperson and choose **QUOTATION REQ.**. Use that serial number in ERP to prepare the offer.

## 2. Compare like-for-like totals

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

## 3. Register the purchase order

Open Sales and upload a sample PO. Choose the quotation reference when available or Direct for an independent order. Confirm the currency, basic value, GST treatment and gross amount. Review quantity and description before assigning the order to the project owner.

## Project execution and Design

- In **Projects → Tracker**, open a project to add its equipment numbers, set the project owner, and save the kickoff meeting. Use **Print kickoff MoM** for the operational minutes. The printout uses project references and technical meeting details.
- Fill and save each equipment's technical sheet, then select **Send to Design**. For a bought-out item, select **Bought-out equipment** to start at procurement.
- In **Design → Design Work Queue**, attach the GA and submit it for internal approval. Projects can return changes with a note or markup, approve the GA, draft the customer email, and record the customer's response. After recording the customer's approval, assign the manufacturing drawing to Design. Drawings and reviews are kept with the equipment.
- Log team work minutes separately from elapsed queue time. The EOT, Jib, and KBK/LCS equipment types include production checklists. Close the project when its equipment is ready for delivery.
- After upgrading the server, sign in again to establish the staff session used for workflow actions and drawing downloads. Workflow records are kept in `backend/data/projects.json` and workflow attachments in `backend/data/project_attachments`. Include both in local backups.

## 4. Plan work and review delivery

Use **Planning** to review uploaded rows and fill missing dates. Check selected rows before a bulk update. In **Dashboard**, review department counts, order value, delayed projects and upcoming dispatches. Filter the tracker before generating the project report. Keep commercial figures out of customer-facing kickoff minutes.

## 5. Invoice the order

Open Accounts, select the PO and confirm buyer and seller details. For an Indian invoice, check the tax split against the order. For an export invoice, confirm the currency, shipment terms and destination. Preview the A4 output and verify the invoice number, PO reference and total. Use saved-invoice search when correcting an existing invoice.

## 6. Trace a record in the code

| Request or file | What to inspect |
| --- | --- |
| `POST /api/rfq` | RFQ submission and the review queue |
| `GET /api/leads` | Financial-year selection and register records |
| `GET /api/erp/leads` | Lead fields available to the quotation wizard |
| `POST /api/reminders/quotation-req` | Selected pending lead IDs and the generated reminder |
| `GET /api/sales/docs` | PO and invoice links |
| `POST /api/reports/projects` | Selected project IDs and report format |

For a regression check, create two sample leads in different stages. Filter for one, reload the page and check the resulting records. A filter change should never issue a lead update. Use one sample equipment item to test a returned drawing, resubmission and approval.
