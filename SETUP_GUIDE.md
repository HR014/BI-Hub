# BI Hub setup

[README](README.md) · [Guidebook](GUIDEBOOK.md)

1. Install Node.js 22.12+ with npm. Verify with `node --version` and `npm --version`.
2. From `backend`, run `npm ci` followed by `npm start`. Keep the terminal open. Windows users can run `Start_Demo.bat` from the repository root instead.
3. Open [Staff login](http://127.0.0.1:4310/login.html). Sign in with the sample account in the README.
4. Choose the 2026–2027 financial year to see the seeded example. Open the register and verify the example lead.
5. For the quotation walkthrough, start the [ERP demo](https://github.com/HR014/erp-system#run-the-sample). Open both apps using 127.0.0.1. ERP reads leads on port 4310 and serves its interface on 4311.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Page unavailable | Read the terminal output. On Windows, check the listener with `Get-NetTCPConnection -LocalPort 4310`. |
| Empty register | Clear date, owner, source and status filters. Check the financial year and the response from `GET /api/leads`. |
| Missing workflow buttons | Sign in again, verify department permissions, select equipment and check its current stage. |
| Missing charts | Check the browser network panel for blocked chart scripts. |
| Changes disappear after restart | Confirm the active checkout and write access to `backend/data`. |

## Backup and restore drill

Stop the demo server before copying the entire data folder to separate storage. Restore into a separate test checkout, start it after stopping the original, and verify a lead, its attachment and an equipment history. Keep restore copies outside the repository.
