@echo off
REM ========================================
REM  BUILD ALL APPS FOR DEPLOYMENT
REM ========================================

echo.
echo ========================================
echo   MAHAVIR ERP - DEPLOYMENT BUILD
echo ========================================
echo.
echo Backend URL: https://mahvirbackend.onrender.com
echo.
echo This will build:
echo   1. Admin Dashboard
echo   2. Counter Sale App
echo.
echo The DIST folders will be ready to deploy!
echo.
pause

REM Build Admin Dashboard
echo.
echo ========================================
echo   Building Admin Dashboard...
echo ========================================
cd admin-dashboard
call npm run build
if errorlevel 1 (
    echo ERROR: Admin Dashboard build failed!
    pause
    exit /b 1
)
cd ..

REM Build Counter Sale App
echo.
echo ========================================
echo   Building Counter Sale App...
echo ========================================
cd counter-sale-app
call npm run build
if errorlevel 1 (
    echo ERROR: Counter Sale App build failed!
    pause
    exit /b 1
)
cd ..

echo.
echo ========================================
echo   BUILD COMPLETE!
echo ========================================
echo.
echo ✅ Admin Dashboard dist: admin-dashboard\dist
echo ✅ Counter Sale App dist: counter-sale-app\dist
echo.
echo Next steps:
echo   1. Upload these dist folders to your hosting
echo   2. Configure as Single Page Apps (SPA)
echo   3. Set redirects: /* → /index.html
echo.
echo For Driver App APK:
echo   cd driver-cash-app
echo   eas build -p android --profile preview
echo.
pause
