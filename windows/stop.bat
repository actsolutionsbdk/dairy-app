@echo off
REM Stops the background server.
schtasks /End /TN "Dairy Centre"
echo Stopped.
pause
