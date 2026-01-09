@echo off
echo ============================================
echo   MAHAVIR ERP - IP ADDRESS UPDATE SCRIPT
echo ============================================
echo.
echo Getting your current IP address...
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4 Address"') do (
    set IP=%%a
    goto :found
)

:found
set IP=%IP: =%
echo.
echo Current IP Address: %IP%
echo.
echo Updating .env files...
echo.

REM Update driver-cash-app .env
powershell -Command "(Get-Content driver-cash-app\.env) -replace 'EXPO_PUBLIC_API_URL=http://.*:5000/api', 'EXPO_PUBLIC_API_URL=http://%IP%:5000/api' | Set-Content driver-cash-app\.env"
echo [OK] Updated driver-cash-app\.env

REM Update admin-dashboard .env if it exists
if exist admin-dashboard\.env (
    powershell -Command "(Get-Content admin-dashboard\.env) -replace 'VITE_API_URL=http://.*:5000/api', 'VITE_API_URL=http://%IP%:5000/api' | Set-Content admin-dashboard\.env"
    echo [OK] Updated admin-dashboard\.env
)

echo.
echo ============================================
echo   IP UPDATE COMPLETE!
echo ============================================
echo.
echo New API URL: http://%IP%:5000/api
echo.
echo IMPORTANT: You MUST restart the apps:
echo   1. Driver App: Press Ctrl+C, then run: npm start
echo   2. Admin Dashboard: Press Ctrl+C, then run: npm run dev
echo.
pause
