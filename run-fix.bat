@echo off
REM ==========================================
REM SETTLEMENT BIFURCATION FIX - BATCH RUNNER
REM ==========================================
REM This script runs the MongoDB settlement fix
REM ==========================================

echo.
echo ^*^*^* COLLECTION SETTLEMENT FIX ^*^*^*
echo.
echo This script will recalculate grandTotals for all affected collections.
echo.
echo WARNING: This modifies the database. Make sure you have a backup!
echo.
pause

cd backend

echo.
echo ^[1^] Verifying Node.js installation...
node --version || (
  echo ERROR: Node.js not found. Please install Node.js v18 or higher.
  pause
  exit /b 1
)

echo ^[2^] Checking MongoDB connection...
echo MongoDB connection will be tested when script runs.

echo.
echo ^[3^] Running fix script...
echo.

node fix-settlement-final.mjs

if %ERRORLEVEL% EQU 0 (
  echo.
  echo ========================================
  echo ^✓ FIX COMPLETED SUCCESSFULLY
  echo ========================================
  echo.
  echo Next steps:
  echo 1. Refresh your browser (Ctrl+R)
  echo 2. Navigate to Collection Bifurcation
  echo 3. Verify that cash/cheque/credit values are now showing
  echo.
) else (
  echo.
  echo ==========================================
  echo X FIX ENCOUNTERED AN ERROR
  echo ==========================================
  echo.
  echo Please check:
  echo - MongoDB is running and accessible
  echo - .env file has correct MONGODB_URI
  echo - Network connection to database is working
  echo.
)

pause
