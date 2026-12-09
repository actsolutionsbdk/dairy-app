@echo off
REM After downloading a new version of the code into this folder, run this (as administrator).
cd /d "%~dp0.."
schtasks /End /TN "Dairy Centre" >nul 2>nul
cd server && call npm ci --omit=dev && cd ..
cd web && call npm ci && call npx vite build && cd ..
schtasks /Run /TN "Dairy Centre" >nul
echo Updated and restarted.
pause
