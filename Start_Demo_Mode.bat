@echo off
setlocal
title Malgudi BI Hub & ERP — PC2 Demo Mode Launcher
echo ============================================================
echo   Malgudi BI Hub (4310) + ERP System (4311) — DEMO MODE
echo   Fictional Data Only · Zero MySQL / Java / Y:\ Needed
echo ============================================================
echo.

set "HUB_DIR=%~dp0."
set "ERP_DIR=%~dp0..\erp-system"

if not exist "%HUB_DIR%\backend\node_modules\express" (
    echo [1/3] Installing BI Hub backend packages for first-time PC2 setup...
    call npm install --prefix "%HUB_DIR%\backend"
    if errorlevel 1 exit /b 1
)

if exist "%ERP_DIR%\frontend\package.json" (
    if not exist "%ERP_DIR%\frontend\node_modules\vite" (
        echo [2/3] Installing ERP frontend packages for first-time PC2 setup...
        call npm install --prefix "%ERP_DIR%\frontend"
        if errorlevel 1 exit /b 1
    )
)

echo [3/3] Starting Demo Servers on 127.0.0.1...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$hub = (Resolve-Path '%HUB_DIR%').Path; $erpPath = '%ERP_DIR%'; $q = [char]34; if (-not (Get-NetTCPConnection -LocalPort 4310 -State Listen -ErrorAction SilentlyContinue)) { $sHub = Join-Path $hub 'docs\demo\run-demo.js'; Start-Process -FilePath node.exe -ArgumentList ($q + $sHub + $q) -WorkingDirectory $hub -WindowStyle Minimized }; if (Test-Path (Join-Path $erpPath 'docs\demo\run-demo.js')) { $erp = (Resolve-Path $erpPath).Path; if (-not (Get-NetTCPConnection -LocalPort 4311 -State Listen -ErrorAction SilentlyContinue)) { $sErp = Join-Path $erp 'docs\demo\run-demo.js'; Start-Process -FilePath node.exe -ArgumentList ($q + $sErp + $q) -WorkingDirectory $erp -WindowStyle Minimized } }; for ($i = 0; $i -lt 30; $i++) { $hUp = [bool](Get-NetTCPConnection -LocalPort 4310 -State Listen -ErrorAction SilentlyContinue); $eUp = (-not (Test-Path (Join-Path $erpPath 'docs\demo\run-demo.js'))) -or [bool](Get-NetTCPConnection -LocalPort 4311 -State Listen -ErrorAction SilentlyContinue); if ($hUp -and $eUp) { break }; Start-Sleep -Milliseconds 500 }"

start "" "http://127.0.0.1:4310/login.html"
if exist "%ERP_DIR%\docs\demo\run-demo.js" (
    start "" "http://127.0.0.1:4311/?companyCode=DEMO-CRANES"
)
echo.
echo [OK] Demo Mode ready!
echo      BI Hub Demo : http://127.0.0.1:4310/login.html  (admin / demo123)
echo      ERP Demo    : http://127.0.0.1:4311/?companyCode=DEMO-CRANES  (admin / demo123)
exit /b 0
