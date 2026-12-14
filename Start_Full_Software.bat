@echo off
setlocal
title Malgudi BI Hub & ERP — Full Software Launcher (PC2 / Local)
echo ============================================================
echo   Malgudi BI Hub (3000) + ERP System (5173 / 8080)
echo   Full Real Software (Non-Demo) · Auto H2/MySQL Support
echo ============================================================
echo.

if not defined MALGUDI_ERP_DIR set "MALGUDI_ERP_DIR=%~dp0..\erp-system"
if not exist "%MALGUDI_ERP_DIR%\Start_Malgudi_AutoBoot.bat" (
    echo [ERROR] Sibling erp-system folder not found at "%MALGUDI_ERP_DIR%".
    echo         For BI Hub standalone, run: npm --prefix backend install ^&^& npm start
    pause
    exit /b 1
)

call "%MALGUDI_ERP_DIR%\Start_Malgudi_AutoBoot.bat" "%~dp0."
if errorlevel 1 (
    echo [ERROR] Startup failed. Check logs in "%LOCALAPPDATA%\Malgudi\Startup".
    pause
    exit /b 1
)

start "" "http://localhost:3000"
start "" "http://localhost:5173"
echo.
echo [OK] Full software ready!
echo      BI Hub : http://localhost:3000
echo      ERP    : http://localhost:5173  (Default PC2 local login: admin / admin123)
exit /b 0
