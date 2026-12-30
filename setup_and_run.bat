@echo off
setlocal enabledelayedexpansion
title CellSense Setup & Launcher

cd /d "%~dp0"

echo ==================================================
echo   CellSense - Breast Cell Nuclei Assessment Demo
echo ==================================================
echo.

REM --- 1. Check for Node.js & npm ---
where node >nul 2>nul
if errorlevel 1 (
    echo [INFO] Node.js was not found. Attempting to install Node.js LTS via winget...
    where winget >nul 2>nul
    if errorlevel 1 (
        echo [ERROR] winget is not available on this system.
        echo Please install Node.js LTS manually from: https://nodejs.org/
        echo Then re-run this script.
        start "" "https://nodejs.org/en/download"
        pause
        exit /b 1
    )

    winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements
    if errorlevel 1 (
        echo [ERROR] Failed to install Node.js automatically.
        echo Please install Node.js LTS manually from: https://nodejs.org/
        pause
        exit /b 1
    )

    REM Refresh PATH in this session so node/npm are immediately usable
    set "PATH=%ProgramFiles%\nodejs;%LOCALAPPDATA%\Programs\nodejs;%PATH%"
)

where node >nul 2>nul
if errorlevel 1 (
    echo [WARN] Node.js was installed, but PATH needs a restart.
    echo Please close this window and double-click setup_and_run.bat again.
    pause
    exit /b 0
)

for /f "tokens=*" %%v in ('node -v') do set NODE_VER=%%v
echo [OK] Node.js detected: %NODE_VER%

REM --- 2. Install npm packages (cleanly fetches Windows binaries) ---
if not exist "node_modules" (
    echo.
    echo [INFO] Installing dependencies (npm install)...
    call npm install --no-audit --no-fund
    if errorlevel 1 (
        echo [ERROR] npm install failed. Check your internet connection and try again.
        pause
        exit /b 1
    )
    echo [OK] Dependencies installed.
) else (
    echo [OK] node_modules already present. Skipping npm install.
)

REM --- 3. Launch Vite dev server and open browser ---
echo.
echo [INFO] Starting CellSense at http://localhost:5173 ...
echo [INFO] Press Ctrl+C in this window to stop the server.
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:5173"
call npm run dev

endlocal
