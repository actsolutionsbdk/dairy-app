@echo off
REM Saves a copy of all data in the "backups" folder. Copy that folder to a pen drive / Google Drive regularly.
cd /d "%~dp0..\server"
node scripts\backup.js
