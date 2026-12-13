# BI Hub service quotations

[Overview](../README.md) · [User guide](../GUIDEBOOK.md) · [Setup](../SETUP_GUIDE.md) · [Project overview](../README.md)

Start in **Services** to capture a service requirement, retain the original file and hand the correct lead to ERP.

## Walkthrough with fictional data

For training, use the two isolated demo applications on the same PC. Never enter practice records in the office system. For real work, verify the active company and follow the same steps using an authorised enquiry. Use the example below to compare what the operator enters with what the customer would see.

| Field | Example |
| --- | --- |
| Customer | Example Workshop North |
| Owner | Demo Sales |
| Contact | buyer@example.invalid |
| Service type | Inspection |
| Scope | Annual inspection at the north workshop, including a visit report |
| Price line 1 | Inspection visit, 1 JOB at ₹12,500 |
| Price line 2 | Travel, 2 trips at ₹750 each |

### 1. Capture the requirement in BI Hub

1. Open **Services → Upload RFQ**. For manual entry choose **New service RFQ**.
2. For an extraction test create a plain text file with the fictional company, email and scope above. Text-based PDFs and TXT files can be parsed. DOCX, XLS, XLSX, PNG and JPEG files can be attached with manual entry. For a scanned PDF verify the extracted text and fill missing fields.
3. Review the enquiry date, customer, contact person, phone, email, site, state and lead owner. Choose the type and enter the actual work in **Scope of service**. Include visit frequency and exclusions where applicable.
4. Choose **Save service RFQ** once. Record its serial. The service register reads the Lead Register directly. There is no second inbox merge for this path.
5. Select **File** to verify an uploaded attachment. Select **Prepare quotation** on that same row. If the browser blocks a new tab, allow it for the local Hub and try the link again.

### 2. Confirm the ERP handoff

Sign in to the linked company if requested. Confirm the customer, enquiry date, scope and lead reference. An RFQ attachment remains on the Hub record. Only the relevant quotation fields are carried into the wizard. Do not assume that the original file will be embedded in the customer PDF.

For manual entry open **Quotation Generator → New Quotation** and select **Service**. Enter the customer, scope and subject. A manually entered customer does not by itself identify a Hub lead. Choose Direct only when no numbered or linked offer is wanted.

### 3. Price the service

The three visible steps are **RFQ & Customer Sheet → Commercials & STC → Final Quotation**. STC means standard terms and conditions. The service path skips Technical & Costing. A service line starts at zero, so enter a rate before issuing the offer.

Edit the first service line and use **Add Line Item** for travel. Check unit, quantity and rate on each row. The example basic value is ₹12,500 + 2 × ₹750 = **₹14,000**. With zero packing and an illustrative 18% tax, the tax is ₹2,520 and the total is **₹16,520**. Use the selected terms and rates when comparing a different example.

Review customer responsibilities, service dates, payment conditions and warranty wording. Replace any equipment-specific default text that does not apply. If the customer also needs a crane with technical specifications, prepare a separate equipment quotation.

### 4. Save and verify

- Save a draft and confirm the database save message. Verify the reference in Saved Quotations. The service product code is `SVC`.
- Return to the same Services row and refresh. A new linked enquiry stays at **QUOTATION REQ.** until shared. A later status should not be reset just to repeat a demo.
- Reopen the saved draft. Verify both rates, the scope and the total. Use Back from Commercials to confirm the previous step is the customer sheet.
- Inspect the PDF preview. It should contain pricing, scope and terms without a technical annexure, technical drawing or reference to a missing TD page. Review any selected introduction or showcase pages separately.
- For a fictional sharing test choose **Mark as Shared**. Check the linked quotation number, **QUOTATION SHARED** stage and pre-tax value of ₹14,000. Use only the isolated demo for this exercise. In office use, verify actual delivery separately before marking an offer as shared.

## Troubleshooting

| Observation | Response |
| --- | --- |
| File could not be parsed | Keep the attachment selected, enter the details manually and review before saving. |
| RFQ saved but file failed | Use **Retry attachment** on the saved RFQ. Avoid creating another enquiry. |
| Already exists warning | Search for the existing customer and scope. Verify the date and serial before reusing a lead. |
| Wrong company or missing lead | Confirm the linked company, both ports and the Hub session. Open the original row again. Do not continue with an unrelated fallback lead. |
| Technical step still appears | Check the product field, refresh both apps and verify that both copies support Service. |
| ERP saved but the Hub row did not change | Check the save message and lead reference. Reconnect the Hub and reopen the saved offer before retrying. |
| Zero or unexpected total | Check the price mode, quantities, rates, packing and GST settings. Recheck any imported lines. |

## Implementation map

The Hub form uses `POST /api/rfq/upload-parse` for supported text extraction and `POST /api/leads` for registration. File attachment is a separate request to `POST /api/leads/:idOrSr/attachment`. The link goes through `/api/erp/open?serviceLead=…`. The wizard looks up the service lead and preserves its identifier in the quotation metadata. A linked save can update the lead by ID. Check both the quotation response and the Hub update when diagnosing partial success.