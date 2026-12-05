@echo off
title Malgudi Cranes BI Hub + ERP System — Launcher
echo =======================================================
echo   Malgudi Cranes BI Hub & ERP — Auto-Start & Server
echo =======================================================

:: 1. Ensure Windows Firewall allows ports 3000 (BI Hub) and 5173 (ERP)
netsh advfirewall firewall show rule name="Malgudi BI Hub 3000" >nul 2>&1
if not %errorlevel%==0 (
    netsh advfirewall firewall add rule name="Malgudi BI Hub 3000" dir=in action=allow protocol=TCP localport=3000 >nul 2>&1
)
netsh advfirewall firewall show rule name="Malgudi ERP 5173" >nul 2>&1
if not %errorlevel%==0 (
    netsh advfirewall firewall add rule name="Malgudi ERP 5173" dir=in action=allow protocol=TCP localport=5173 >nul 2>&1
)

:: Register the sign-in launcher and start both applications now.
if not defined MALGUDI_ERP_DIR set "MALGUDI_ERP_DIR=%USERPROFILE%\harsh\erp-system"
if not exist "%MALGUDI_ERP_DIR%\Start_Malgudi_AutoBoot.bat" (
    echo [ERROR] ERP startup launcher not found in "%MALGUDI_ERP_DIR%".
    exit /b 1
)
call "%MALGUDI_ERP_DIR%\Start_Malgudi_AutoBoot.bat" --install "%~dp0."
if errorlevel 1 (
    echo [ERROR] Check the logs in "%LOCALAPPDATA%\Malgudi\Startup".
    exit /b 1
)

:: 5. Show Local Wi-Fi URLs for phone/office PCs
echo.
echo [LOCAL WI-FI ACCESS] Open on office PC or phone (same Wi-Fi):
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
    for /f "tokens=1" %%b in ("%%a") do (
        echo   BI Hub: http://%%b:3000
        echo   ERP   : http://%%b:5173
    )
)

:: 6. If cloudflared is installed, start public HTTPS tunnel for phone access from ANYWHERE
where cloudflared >nul 2>&1
if %errorlevel%==0 (
    echo.
    echo [ANYWHERE ACCESS] Starting Cloudflare HTTPS Tunnel for phone access...
    start "Malgudi BI Hub Remote Tunnel" cmd /k "cloudflared tunnel --url http://localhost:3000"
) else (
    echo.
    echo [TIP - PHONE ACCESS FROM ANYWHERE] Run once:
    echo   winget install Cloudflare.cloudflared
    echo   Then re-run start.bat to get a live https://... URL for your phone anywhere!
)

start "" "http://localhost:3000"
start "" "http://localhost:5173"
echo.
echo [OK] BI Hub (http://localhost:3000) & ERP (http://localhost:5173) started!
exit /b 0
