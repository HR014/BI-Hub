@echo off
setlocal
cd /d "%~dp0backend"
if not exist node_modules\chart.js (call npm ci || exit /b 1)
call npm start
