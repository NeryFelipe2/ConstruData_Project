@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
title ConstruData v16

set "PROJECT_DIR=%~dp0"
set "BACKEND_SCRIPT=%PROJECT_DIR%backend\construdata_backend.py"
set "MAIN_URL=http://127.0.0.1:5500/ConstruData_v16_COMPLETO.html"

echo.
echo ==============================================
echo   CONSTRUDATA V16 - INICIANDO...
echo ==============================================
echo.

REM Find Python
if exist "%PROJECT_DIR%backend\.venv\Scripts\python.exe" (
    set "PYTHON=%PROJECT_DIR%backend\.venv\Scripts\python.exe"
) else if exist "%PROJECT_DIR%backend\venv\Scripts\python.exe" (
    set "PYTHON=%PROJECT_DIR%backend\venv\Scripts\python.exe"
) else (
    set "PYTHON=python"
)

REM Kill existing processes on ports
echo [1/3] Liberando portas...
powershell -Command "Get-NetTCPConnection -LocalPort 5001 -EA SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -EA SilentlyContinue }"
powershell -Command "Get-NetTCPConnection -LocalPort 5500 -EA SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -EA SilentlyContinue }"
timeout /t 2 /nobreak >nul

REM Start Backend
echo [2/3] Iniciando Backend (porta 5001)...
start "ConstruData API" /D "%PROJECT_DIR%" "%PYTHON%" "%BACKEND_SCRIPT%"

REM Wait for backend
echo    Aguardando...
:wait_api
timeout /t 1 /nobreak >nul
powershell -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:5001/api/hello' -Method GET -TimeoutSec 2 -EA Stop; if ($r.StatusCode -eq 200) { exit 0 } } catch { exit 1 }"
if errorlevel 1 goto wait_api
echo    OK!

REM Start HTTP Server
echo [3/3] Iniciando Interface (porta 5500)...
start "ConstruData UI" /D "%PROJECT_DIR%" "%PYTHON%" -m http.server 5500 --bind 127.0.0.1

timeout /t 2 /nobreak >nul
start "" "%MAIN_URL%"

echo.
echo ==============================================
echo   PRONTO!
echo ==============================================
echo.
echo   Interface: %MAIN_URL%
echo.
pause
