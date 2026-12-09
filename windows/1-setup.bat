@echo off
REM ===== Dairy Centre: one-time setup. Right-click > "Run as administrator". =====
cd /d "%~dp0.."
where node >nul 2>nul || (echo Node.js is not installed. Install it from https://nodejs.org first. & pause & exit /b 1)

echo.
echo [1/5] Installing the server...
cd server
call npm ci --omit=dev || (echo Install failed. & pause & exit /b 1)

echo.
echo [2/5] Setting up the database...
node scripts\windows-setup.js || (pause & exit /b 1)
cd ..

echo.
echo [3/5] Building the website...
cd web
call npm ci || (echo Install failed. & pause & exit /b 1)
call npx vite build || (echo Build failed. & pause & exit /b 1)
cd ..

echo.
echo [4/5] Allowing phones and other computers to connect (port 8080)...
netsh advfirewall firewall delete rule name="Dairy Centre" >nul 2>nul
netsh advfirewall firewall add rule name="Dairy Centre" dir=in action=allow protocol=TCP localport=8080 >nul

echo.
echo [5/5] Starting automatically with Windows + daily backup at 11 PM...
schtasks /Create /F /TN "Dairy Centre" /SC ONSTART /RU SYSTEM /RL HIGHEST /TR "\"%~dp0start-hidden.bat\"" >nul
schtasks /Create /F /TN "Dairy Centre Backup" /SC DAILY /ST 23:00 /RU SYSTEM /TR "\"%~dp0backup.bat\"" >nul
schtasks /Run /TN "Dairy Centre" >nul

echo.
echo ============================================================
echo  Done! Open http://localhost:8080 on this computer.
echo  On phones / other computers use  http://THIS-PC-IP:8080
echo  (find THIS-PC-IP with the "ipconfig" command, "IPv4 Address")
echo  Log in as: admin  with the password you just chose.
echo ============================================================
pause
