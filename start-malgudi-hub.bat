@echo off
title Malgudi Cranes BI Hub + Cloudflare Tunnel
echo Starting Malgudi Cranes BI Hub Server on port 3000...
start "Malgudi BI Server" /D "%~dp0backend" cmd /k "node server.js"
timeout /t 3 /nobreak >nul
where cloudflared >nul 2>nul
if %errorlevel% neq 0 (
  echo.
  echo [!] cloudflared is not installed yet.
  echo Run: winget install Cloudflare.cloudflared
  echo Then re-run this script for instant free HTTPS access!
  pause
  exit /b
)
echo Starting Cloudflare Tunnel to http://localhost:3000 ...
cloudflared tunnel --protocol http2 --url http://localhost:3000
pause
