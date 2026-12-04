@echo off
title Malgudi Cranes BI Hub
echo =======================================================
echo   Malgudi Cranes BI Hub — One-Click Launcher
echo =======================================================

:: Check if server is already running on port 3000
netstat -ano | findstr ":3000 " | findstr "LISTENING" >nul 2>&1
if %errorlevel%==0 (
    echo [INFO] Server is already running on port 3000!
    start "" "http://localhost:3000"
    exit /b 0
)

echo [INFO] Starting Node.js BI Hub Server...
cd /d "%~dp0backend"
start "Malgudi BI Hub Server" /min cmd /k "node server.js"

echo [INFO] Waiting for server to start...
timeout /t 2 /nobreak >nul
start "" "http://localhost:3000"
echo [OK] Malgudi BI Hub opened at http://localhost:3000
exit /b 0
