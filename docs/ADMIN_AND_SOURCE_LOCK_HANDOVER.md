# Malgudi Hub & ERP — Admin Security, File Lock & GitHub Maintenance Handover

This document is for the **Company Administrator** and the **Project Owner / Developer** maintaining **Malgudi BI Hub** (`malgudi-hub`) and **Malgudi ERP** (`erp-system`) after handover.

---

## 1. Access Control Model (Office Users vs Admin)

### Office Users (Sales, Service, Design, Projects, Accounts)
- Access the software **only from their own office PCs** over LAN/WiFi using the web links:
  - **BI Hub**: `http://<HOST-IP>:3000`
  - **ERP**: `http://<HOST-IP>:5173`
- Each user logs in with their own **User ID & Password** (`hub_users.json` in BI Hub; MySQL `users` table + JWT in ERP).
- Office users **cannot**:
  - Open BI Hub Admin Panel (Users, Passwords, Quotation Folder Locations)
  - Open ERP **Admin Approvals** or **Company Settings**
  - Edit **Rate Sheets & Settings** (`RateSheetPanel.jsx`)
  - Edit **Costing / Working Engine Master Rates** (`CostingEngine.jsx → 🔧 Rates (Blue Cells — Admin Only)`)

### Admin-Only Access
- **BI Hub Admin (`admin`)**:
  - Click the Admin shield / user menu while logged in as `admin` to add/edit users, reset passwords, assign module checkboxes, and set the offline quotation folders (`Y:\PC2\2026-27 Malgudi Pvt Ltd` for Sales, `Y:\PC2\Service Quotations` for Service).
- **ERP Admin (`ROLE_ADMIN`)**:
  - Approves/rejects new user sign-ups and **Forgot Password** requests in **Admin Approvals**.
  - Manages Company Profile, Rate Sheets, and Master Rates in Working Engine (`eotCostingMaster` / Blue Cells).

---

## 2. Password-Locking Main Project & Working Engine Files on the Host PC

> **Important Security Principle:** Web browsers cannot password-protect `.js` / `.java` files on Windows Explorer by themselves. Real source-file protection on the server PC requires **Windows Account Separation + NTFS Folder Permissions** (or BitLocker).

### Recommended Host PC Setup (5-Minute Setup)
1. **Keep the Host PC Locked with an Admin Password**:
   - The Windows user account that owns `Malgudi Hub and ERP` must have a **strong Windows Password** known only to the Admin / Developer.
   - If other staff ever log into that physical PC, give them a **Standard (Non-Admin) Windows Account** — never an Administrator account.
2. **Apply NTFS Read/Write Lock (`Lock_Source_Folder.ps1`)**:
   - Run PowerShell **as Administrator** and execute:
     ```powershell
     .\malgudi-hub\scripts\Lock_Source_Folder.ps1 -Lock
     ```
   - This uses Windows `icacls` to restrict modify/write access on the software source folders (`malgudi-hub` and `erp-system`, including the Working Engine files) to **Windows `Administrators` and `SYSTEM` only**, while keeping `malgudi-hub\backend\data` writable by the running app service.
   - To unlock later for developer/Working Engine edits (requires Windows Admin password / UAC prompt):
     ```powershell
     .\malgudi-hub\scripts\Lock_Source_Folder.ps1 -Unlock
     ```
3. **Auto-Start Without Logging In Manually**:
   - Use Windows **Task Scheduler** configured to run `Start_Malgudi_AutoBoot.ps1` at startup so `3000`, `5173`, and `8080` stay live for office LAN links even when the host screen is locked (`Win + L`).

---

## 3. Updating Features via GitHub Without Exposing Company Data

Your GitHub repositories (`HR014/BI-Hub.git` and `HR014/erp-system.git`) are connected for feature updates and Working Engine fixes later:

- **Office Data Isolation (Never Pushed to GitHub)**:
  - Live JSON/Excel records in `malgudi-hub/backend/data/`, `.env`, uploaded POs/RFQs, and `erp-system/backend/src/main/resources/application.properties` are protected by `.gitignore` and the repository `.git/hooks/pre-push` hook:
    > `Office checkout contains private records. Publish reviewed sample builds from the sample-releases folder.`
- **How Developer Pushes Updates**:
  1. Develop and test feature / Working Engine changes cleanly in a reviewed `sample-releases` clone (containing code + dummy/sample data only — zero live company records).
  2. Push changes from `sample-releases` to GitHub (`git push origin main`).
- **How Admin Applies Updates on the Office Server PC**:
  1. Unlock if needed (`Lock_Source_Folder.ps1 -Unlock` with Admin password), or open PowerShell **Run as Administrator**.
  2. Run `.\erp-system\Backup_Malgudi.ps1` first to back up MySQL + `backend\data`.
  3. Pull latest features (`git pull origin main` in `malgudi-hub` and `erp-system`), rebuild ERP frontend (`npm run build` in `erp-system/frontend`), and restart via `Start_Malgudi_AutoBoot.ps1`.
  4. Re-lock source files (`Lock_Source_Folder.ps1 -Lock`).

### How Folder Locking Affects `git push` and `git pull`
- **`git push` (from your own Developer / `sample-releases` clone)**: **Not affected.** Your separate `sample-releases` folder is not touched by `Lock_Source_Folder.ps1`, so you can push feature updates to GitHub normally. (Direct `git push` from the office checkout is intentionally blocked by `.git/hooks/pre-push` to protect company data.)
- **`git pull` (on the locked Office Server PC)**:
  - **Standard office users**: Cannot run `git pull`, `git reset`, or edit source/Working Engine files (`Permission denied`).
  - **Admin updates**: Because Windows UAC runs regular terminals without Admin tokens, either run `git pull` in **PowerShell (Run as Administrator)** OR run `.\Lock_Source_Folder.ps1 -Unlock` before pulling and `.\Lock_Source_Folder.ps1 -Lock` immediately afterward.

---

## 4. Disconnecting Your Personal Accounts Before Leaving (Offboarding Checklist)

Before handing over the office PC and shifting development to your personal laptop:

1. **Disconnect Antigravity & Personal Google Account**:
   - Sign out of your personal Google/Antigravity account inside **Antigravity** on the office PC.
   - Delete local Antigravity conversation/artifact history on the office PC (`%USERPROFILE%\.gemini\antigravity\brain\`).
2. **Disconnect Personal GitHub Credentials from Office PC**:
   - Open **Control Panel → Credential Manager → Windows Credentials**.
   - Remove any saved entry for **`git:https://github.com`** (`HR014`) and any personal SSH keys in `%USERPROFILE%\.ssh\`, so the office PC cannot push to your personal GitHub account. *(For public/read-only `git pull`, use only read-only repo access.)*
3. **Sign Out of Personal Browser & Cloud Sync Profiles**:
   - Sign out of personal Chrome/Edge Google profiles, Gmail, and any personal **MEGA / OneDrive** accounts on the office PC (leave only company storage active).
4. **Shift Code Development to Your Personal Laptop**:
   - On your personal laptop, clone `HR014/BI-Hub.git` and `HR014/erp-system.git` into your clean **`sample-releases`** workspace (code + sample data only — **never** copy live company `backend/data/`, `.env`, `application.properties`, or `Y:\PC2` customer PDFs to your personal laptop).
   - Keep `Lock_Source_Folder.ps1 -Lock` active on the office `Malgudi Hub and ERP` folder (locking both BI Hub and ERP).
