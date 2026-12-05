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

:: 2. Register automatic background startup when PC boots
set "STARTUP_VBS=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\MalgudiBIHub_AutoStart.vbs"
set "ERP_DIR=%USERPROFILE%\harsh\erp-system"
(
    echo Set WshShell = CreateObject^("WScript.Shell"^)
    echo WshShell.CurrentDirectory = "%~dp0backend"
    echo WshShell.Run "cmd /c node server.js", 0, False
    if exist "%ERP_DIR%\frontend\package.json" (
        echo WshShell.CurrentDirectory = "%ERP_DIR%\frontend"
        echo WshShell.Run "cmd /c npm run dev -- --host", 0, False
    )
) > "%STARTUP_VBS%"

:: 3. Start BI Hub Server (Port 3000)
netstat -ano | findstr ":3000 " | findstr "LISTENING" >nul 2>&1
if %errorlevel%==0 (
    echo [INFO] BI Hub Server is already running on port 3000.
) else (
    echo [INFO] Starting Malgudi BI Hub Server (Port 3000)...
    cd /d "%~dp0backend"
    start "Malgudi BI Hub Server" /min cmd /k "node server.js"
    timeout /t 2 /nobreak >nul
)

:: 4. Start ERP System simultaneously (Port 5173 Frontend + Backend)
if exist "%ERP_DIR%\frontend\package.json" (
    netstat -ano | findstr ":8080 " | findstr "LISTENING" >nul 2>&1
    if not %errorlevel%==0 (
        where docker >nul 2>&1
        if %errorlevel%==0 (
            cd /d "%ERP_DIR%"
            start "Malgudi ERP Backend (Docker)" /min cmd /c "docker compose up -d"
        ) else (
            where mvn >nul 2>&1
            if %errorlevel%==0 (
                cd /d "%ERP_DIR%\backend"
                start "Malgudi ERP Backend" /min cmd /c "mvn spring-boot:run"
            )
        )
    )
    netstat -ano | findstr ":5173 " | findstr "LISTENING" >nul 2>&1
    if %errorlevel%==0 (
        echo [INFO] ERP Frontend is already running on port 5173.
    ) else (
        echo [INFO] Starting Malgudi ERP Frontend (Port 5173)...
        cd /d "%ERP_DIR%\frontend"
        start "Malgudi ERP Frontend" /min cmd /k "npm run dev -- --host"
        timeout /t 2 /nobreak >nul
    )
) else (
    echo [WARN] ERP folder not found at "%ERP_DIR%"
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
if exist "%ERP_DIR%\frontend\package.json" start "" "http://localhost:5173"
echo.
echo [OK] BI Hub (http://localhost:3000) & ERP (http://localhost:5173) started!
exit /b 0
