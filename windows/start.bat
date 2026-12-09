@echo off
REM Starts the Dairy Centre server in this window (close the window to stop it).
cd /d "%~dp0..\server"
node src\index.js
pause
