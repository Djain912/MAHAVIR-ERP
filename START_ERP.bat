ṇ@echo off
title MAHAVIR ERP - LAUNCHER
color 0A

echo.
echo  =====================================================
echo     MAHAVIR ERP - AUTO LAUNCHER
echo  =====================================================
echo.

REM -------------------------------------------------------
REM STEP 1 : Detect the local network IPv4 address
REM          (picks the first non-loopback LAN address)
REM -------------------------------------------------------
set "IP="
for /f "tokens=2 delims=:" %%A in ('ipconfig ^| findstr /i "IPv4"') do (
    set "RAW=%%A"
    setlocal EnableDelayedExpansion
    set "RAW=!RAW: =!"
    REM Skip loopback (127.x.x.x)
    echo !RAW! | findstr /b "127" >nul
    if errorlevel 1 (
        if not defined IP (
            endlocal & set "IP=%%A"
            goto :gotIP
        )
    )
    endlocal
)

:gotIP
if not defined IP (
    echo  [WARN] Could not auto-detect IP. Using localhost.
    set "IP= localhost"
)

REM Strip any leading spaces
set IP=%IP: =%

echo  Detected IP :  %IP%
echo.

REM -------------------------------------------------------
REM STEP 2 : Update .env files with detected IP
REM -------------------------------------------------------
echo  Updating .env files...

REM -- admin-dashboard/.env  (create/overwrite) --
echo VITE_API_URL=http://%IP%:5000/api> "admin-dashboard\.env"
echo  [OK] admin-dashboard\.env  --^>  http://%IP%:5000/api

REM -- counter-sale-app/.env  (always localhost - uses Vite proxy, not IP-specific) --
echo VITE_API_URL=http://localhost:5000> "counter-sale-app\.env"
echo  [OK] counter-sale-app\.env  --^>  http://localhost:5000  (proxy-based, no IP needed)

REM -- driver-cash-app/.env  (update EXPO_PUBLIC_API_URL if already set) --
if exist "driver-cash-app\.env" (
    powershell -NoProfile -Command ^
      "(Get-Content 'driver-cash-app\.env') -replace 'EXPO_PUBLIC_API_URL=http://[^:]+:5000/api', 'EXPO_PUBLIC_API_URL=http://%IP%:5000/api' | Set-Content 'driver-cash-app\.env'"
    echo  [OK] driver-cash-app\.env  --^>  http://%IP%:5000/api
)

echo.
echo  =====================================================
echo   Starting services in separate windows...
echo  =====================================================
echo.

REM -------------------------------------------------------
REM STEP 3 : Open a CMD window for each service
REM -------------------------------------------------------

REM --- BACKEND  (nodemon on port 5000) ---
start "MAHAVIR - BACKEND  (port 5000)" cmd /k ^
  "cd /d "%~dp0backend" && echo. && echo  [BACKEND] Checking dependencies... && npm ci && echo. && echo  [BACKEND] Starting on http://%IP%:5000 && echo. && npm run dev"

REM small pause so windows open in order
timeout /t 2 /nobreak >nul

REM --- ADMIN DASHBOARD  (Vite, typically port 5173) ---
start "MAHAVIR - ADMIN DASHBOARD  (port 5173)" cmd /k ^
  "cd /d "%~dp0admin-dashboard" && echo. && echo  [ADMIN] Checking dependencies... && npm ci && echo. && echo  [ADMIN] Starting on http://%IP%:5173 && echo. && npm run dev -- --host"

timeout /t 1 /nobreak >nul

REM --- COUNTER SALE APP  (Vite, typically port 5174) ---
start "MAHAVIR - COUNTER SALE APP  (port 5174)" cmd /k ^
  "cd /d "%~dp0counter-sale-app" && echo. && echo  [COUNTER SALE] Checking dependencies... && npm ci && echo. && echo  [COUNTER SALE] Starting on http://%IP%:5174 && echo. && npm run dev -- --host"

timeout /t 1 /nobreak >nul

REM --- DRIVER APP  (Expo) ---
REM Uncomment the block below if you want the driver Expo dev server too:
REM start "MAHAVIR - DRIVER APP  (Expo)" cmd /k ^
REM   "cd /d "%~dp0driver-cash-app" && echo. && echo  [DRIVER APP] Starting Expo... && echo. && npm start"

echo.
echo  =====================================================
echo   All services launched!
echo.
echo   Backend        :  http://%IP%:5000
echo   Admin Dashboard:  http://%IP%:5173
echo   Counter Sale   :  http://%IP%:5174
echo  =====================================================
echo.
echo  This window will close in 10 seconds...
timeout /t 10 /nobreak >nul
