@echo off
setlocal
title MTG Peso Price Checker - Local Launcher
cd /d "%~dp0"

echo ==========================================
echo   MTG Peso Price Checker - Local Launcher
echo ==========================================
echo.
echo This will refresh Hareruya and import your downloaded Card Kingdom feed,
echo validate it, and open the local checker.
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js was not found. Install Node.js LTS first.
  goto :fail
)

where npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm was not found. Reinstall Node.js with npm enabled.
  goto :fail
)

where py >nul 2>nul
if errorlevel 1 (
  echo ERROR: Python launcher "py" was not found.
  echo Install Python and enable the Python launcher.
  goto :fail
)

if not exist "node_modules\playwright" (
  echo ERROR: Project dependencies are missing.
  echo Run: npm install
  goto :fail
)

echo [1/4] Refreshing Hareruya prices...
call npm run scrape:hareruya
if errorlevel 1 (
  echo.
  echo ERROR: Hareruya refresh failed. The existing feed, if any, was not validated.
  goto :fail
)

echo.
echo [2/4] Validating Hareruya feed...
call npm run validate:hareruya
if errorlevel 1 (
  echo.
  echo ERROR: Feed validation failed. The checker was not launched.
  goto :fail
)

echo.
echo [3/4] Importing Card Kingdom NM prices...
call npm run scrape:cardkingdom
if errorlevel 1 (
  echo.
  echo WARNING: Card Kingdom import failed. Check cardkingdom\pricelist.json; keeping any previous local feed.
) else (
  call npm run validate:cardkingdom
  if errorlevel 1 echo WARNING: Card Kingdom feed validation failed. Check the local feed before relying on it.
)
echo.
echo [4/4] Starting local web server...
start "MTG Price Checker - Local Server" /D "%~dp0" cmd /k py -m http.server 8000
timeout /t 2 /nobreak >nul
start "" "http://localhost:8000"

echo.
echo The checker should now be open at http://localhost:8000
echo Keep the separate Local Server window open while using it.
echo To stop the server, focus that window and press Ctrl+C.
echo.
exit /b 0

:fail
echo.
echo The launcher stopped because a required step failed.
echo Review the message above. Your local Hareruya feed was not uploaded.
pause
exit /b 1
