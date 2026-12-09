@echo off
REM Used by Windows Task Scheduler to run the server in the background. Log: server.log
cd /d "%~dp0..\server"
node src\index.js >> "%~dp0..\server.log" 2>&1
