@echo off
title Reftha - Visual Reference Studio
cd /d "%~dp0"

:: 1. Cek langsung executable Electron lokal yang sudah terpasang di node_modules
if exist "%~dp0node_modules\electron\dist\electron.exe" (
    start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
    exit /b 0
)

:: 2. Cek CLI runner Electron di node_modules
if exist "%~dp0node_modules\.bin\electron.cmd" (
    start "" "%~dp0node_modules\.bin\electron.cmd" "%~dp0."
    exit /b 0
)

:: 3. Cek electron di environment PATH
where electron >nul 2>nul
if %errorlevel% equ 0 (
    start "" electron .
    exit /b 0
)

:: 4. Cek npx jika Node.js terinstall
where npx >nul 2>nul
if %errorlevel% equ 0 (
    start "" npx electron .
    exit /b 0
)

:: 5. Cek path default Node.js jika ada di Program Files
if exist "C:\Program Files\nodejs\node.exe" (
    set "PATH=C:\Program Files\nodejs;%PATH%"
    start "" npx electron .
    exit /b 0
)

echo.
echo ========================================================
echo  [ERROR] Gagal membuka Reftha!
echo ========================================================
echo  Executable Electron tidak ditemukan di:
echo  "%~dp0node_modules\electron\dist\electron.exe"
echo.
echo  Silakan buka terminal dan jalankan 'npm install'.
echo ========================================================
echo.
pause
