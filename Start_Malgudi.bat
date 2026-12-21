@echo off
setlocal
title Malgudi Hub + ERP - Start Everything
echo ============================================================
echo   Malgudi Hub + ERP - starting everything
echo   BI Hub (3000)  +  ERP screens (5173)  +  ERP backend (8080)
echo ============================================================
echo.
echo Please wait. The ERP backend takes about 1 minute to start.
echo Anything that is already running is left as it is.
echo.

if not defined MALGUDI_ERP_DIR set "MALGUDI_ERP_DIR=%~dp0..\erp-system"
if not exist "%MALGUDI_ERP_DIR%\Start_Malgudi_AutoBoot.bat" (
    echo [ERROR] The erp-system folder was not found next to this folder:
    echo         "%MALGUDI_ERP_DIR%"
    echo         Keep malgudi-hub and erp-system side by side.
    echo.
    pause
    exit /b 1
)

call "%MALGUDI_ERP_DIR%\Start_Malgudi_AutoBoot.bat" "%~dp0."
if errorlevel 1 (
    echo.
    echo [ERROR] Something did not start. Logs are in:
    echo         "%LOCALAPPDATA%\Malgudi\Startup"
    echo         Check that MySQL is running, then try again.
    echo.
    pause
    exit /b 1
)

start "" "http://localhost:3000"
start "" "http://localhost:5173"

echo.
echo [OK] Everything is running and opened in your browser.
echo      BI Hub : http://localhost:3000
echo      ERP    : http://localhost:5173
echo.
echo Other office PCs on the same network can open:
rem Only addresses on a network with a router, so virtual adapters are not listed.
for /f "usebackq delims=" %%b in (`powershell -NoProfile -Command "Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | ForEach-Object { $_.IPv4Address.IPAddress }"`) do (
    echo      BI Hub : http://%%b:3000
    echo      ERP    : http://%%b:5173
)
echo.
echo The apps keep running after this window closes.
echo This window closes in 30 seconds.
ping -n 31 127.0.0.1 >nul
exit /b 0
