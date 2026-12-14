@echo off
setlocal
if not defined MALGUDI_ERP_DIR set "MALGUDI_ERP_DIR=%~dp0..\erp-system"
if not exist "%MALGUDI_ERP_DIR%\Setup_PC2.bat" (
    echo [ERROR] Sibling erp-system\Setup_PC2.bat not found at "%MALGUDI_ERP_DIR%".
    echo         For BI Hub alone, run: npm --prefix backend install ^&^& npm start
    pause
    exit /b 1
)
call "%MALGUDI_ERP_DIR%\Setup_PC2.bat" "%~dp0."
exit /b %errorlevel%
