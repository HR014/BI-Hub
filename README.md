# BI Hub

## Open Demo Mode

Run `Start_Demo.bat` on the demo PC. Open [the local sign-in page](http://127.0.0.1:4310/login.html) and choose **Open Demo Mode**. The button uses a local sample administrator. Never use this build for real records or expose it on a public network.

Start both projects on the same computer for this walkthrough.

1. In BI Hub, open the RFQ Sheet and Lead Register. Filter for EOT Crane and check the sample lead details.
2. In ERP, open Quotation Generator. Select Example Works 1 from BI Hub, choose the sample hoist and open Technical & Costing. Change the scope, calculate the price and save a draft.
3. Review Saved Quotations and the PDF preview. Customer email delivery is disabled. Use Mark as Shared only with fictional records.
4. In BI Hub, review Sales and Projects. Open the tracker to compare delivery priorities, then select a project to review equipment and approvals.

The demo has its own local storage. Edits persist between runs. A fresh checkout creates the full example dataset. Existing workspaces keep their saved records. Use a separate fresh folder for a clean presentation. Do not copy office databases, private settings, prices, attachments or exports.


A sales and project workspace for an industrial equipment supplier. Follow one enquiry from the first request for quotation (RFQ) through the purchase order, drawing approvals, dispatch and invoicing.

[Operator and developer guide](GUIDEBOOK.md) · [Setup and troubleshooting](SETUP_GUIDE.md) · [Companion ERP](https://github.com/HR014/erp-system)

## Run the sample

Install Node.js 22.12 or later. On Windows, run **Start_Demo.bat**. For a terminal launch, run these commands from the repository root.

```sh
cd backend
npm ci
npm start
```

Open [BI Hub](http://127.0.0.1:4310/login.html) and use the local demo account **admin** with password **demo-local-only**. First launch creates fictional leads, a PO, a project and a planning row. Outbound notifications are disabled. Some browser libraries load from a CDN.

## What to explore

| Workspace | What to try |
| --- | --- |
| RFQ Sheet and Lead Register | Review an RFQ, assign an owner and track the next sales action. |
| Sales Overview and Lead Tracker | Open the register for a selected stage and period. Compare shared quotations with orders won. |
| Sales documents | Link a PO to a quotation, review basic and tax amounts, then assign the order to Projects. |
| Projects and Design | Track equipment under one project, record kickoff minutes and return a drawing for revision. |
| Accounts | Preview an Indian tax invoice or an export invoice and print an A4 copy. |

## Technology stack

### Backend
| Package | Version | Purpose |
|---------|---------|---------|
| `Node.js` | 22.12+ recommended | JavaScript runtime |
| `express` | ^4.18.2 | HTTP server & REST API |
| `xlsx` | ^0.18.5 | Read/write Excel files |
| `nodemailer` | ^10.6.1 | SMTP support in the office edition, disabled in the demo |
| `pdfkit` | ^0.21.0 | Generate letterheaded RFQ PDFs |
| `pdf-parse` | ^2.4.5 | Extract text/metadata from uploaded quotation PDFs |
| `dotenv` | ^18.0.10 | Environment variable management |
| `cors` | ^2.8.5 | Cross-origin resource sharing |

### Frontend
| Technology | Purpose |
|-----------|---------|
| **Vanilla HTML5 / CSS3 / ES6+** | Browser interface and forms |
| **Chart.js 4.4.1** | Interactive analytics charts |
| **SheetJS (xlsx)** | Client-side Excel import & parsing |
| **Tesseract.js** | OCR — scan RFQ screenshots to extract data |


### Storage and application structure

| Path | Responsibility |
| --- | --- |
| `frontend/` | Module pages, including the lead register, sales, projects and accounts |
| `frontend/shared/lead-stages.js` | Approved status list and legacy labels shared by the browser and Node.js |
| `backend/server.js` | Express routes, static files and integration with ERP |
| `backend/leadDb.js`, `salesDocs.js` | Lead records, sales documents and linked files |
| `backend/projectsDb.js`, `projectWorkflow.js` | Project storage, stage transitions and approval checks |
| `backend/data/` | Locally generated JSON and attachments |

## Demo data and handover

Use fictional names, prices and attachments for public demonstrations. A fresh browser profile isolates browser settings. It still reads the running server’s records. Use a separate demo folder and verify the sample company before recording. Keep databases, uploads, environment files and backups outside Git.
