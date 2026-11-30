@echo off
title Reftha Web Server (http://localhost:5173)
cd /d "%~dp0"

echo ========================================================
echo  Reftha - Web Version (Local Testing)
echo  URL: http://localhost:5173
echo  Tekan Ctrl+C di window ini untuk menghentikan server.
echo ========================================================
echo.

if exist "%~dp0node_modules\electron\dist\electron.exe" (
    if exist "%~dp0node_modules\vite\bin\vite.js" (
        set "ELECTRON_RUN_AS_NODE=1"
        "%~dp0node_modules\electron\dist\electron.exe" "%~dp0node_modules\vite\bin\vite.js" --open
        exit /b %errorlevel%
    )
)

where npm >nul 2>nul
if %errorlevel% equ 0 (
    npm run dev -- --open
    exit /b %errorlevel%
)

echo [ERROR] Tidak menemukan runtime Node.js atau Vite di node_modules.
pause
