@echo off
cd /d "%~dp0"
npm run dev:stop
if errorlevel 1 pause
