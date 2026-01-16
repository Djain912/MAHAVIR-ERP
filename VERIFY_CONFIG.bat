@echo off
REM ========================================
REM  VERIFY DEPLOYMENT CONFIGURATION
REM ========================================

echo.
echo ========================================
echo   MAHAVIR ERP - Configuration Check
echo ========================================
echo.

echo Checking environment files...
echo.

REM Check Admin Dashboard
echo [1/3] Admin Dashboard:
if exist "admin-dashboard\.env" (
    echo   ✅ .env exists (local)
    type "admin-dashboard\.env" | findstr "VITE_API_URL"
) else (
    echo   ❌ .env missing!
)

if exist "admin-dashboard\.env.production" (
    echo   ✅ .env.production exists (production)
    type "admin-dashboard\.env.production" | findstr "VITE_API_URL"
) else (
    echo   ❌ .env.production missing!
)
echo.

REM Check Counter Sale App
echo [2/3] Counter Sale App:
if exist "counter-sale-app\.env" (
    echo   ✅ .env exists (local)
    type "counter-sale-app\.env" | findstr "VITE_API_URL"
) else (
    echo   ❌ .env missing!
)

if exist "counter-sale-app\.env.production" (
    echo   ✅ .env.production exists (production)
    type "counter-sale-app\.env.production" | findstr "VITE_API_URL"
) else (
    echo   ❌ .env.production missing!
)
echo.

REM Check Driver App
echo [3/3] Driver App:
if exist "driver-cash-app\.env" (
    echo   ✅ .env exists
    type "driver-cash-app\.env" | findstr "EXPO_PUBLIC_API_URL"
) else (
    echo   ❌ .env missing!
)
echo.

echo ========================================
echo   Configuration Summary
echo ========================================
echo.
echo Backend URL: https://mahvirbackend.onrender.com
echo.
echo Local Testing:
echo   - npm run dev → Uses .env (local IP)
echo.
echo Production Build:
echo   - npm run build → Uses .env.production
echo.
echo Ready to deploy! 🚀
echo.
pause
