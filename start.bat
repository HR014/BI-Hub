@echo off
title Malgudi Cranes BI Hub
echo =======================================================
echo   Starting Malgudi Cranes BI Hub Server...
echo =======================================================
cd /d "%~dp0backend"
node server.js
pause
