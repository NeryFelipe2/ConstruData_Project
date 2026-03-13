@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
title ConstruData v17

set "PROJECT_DIR=%~dp0"
set "BACKEND_SCRIPT=%PROJECT_DIR%backend\construdata_backend.py"
set "MAIN_URL=http://127.0.0.1:5500/ConstruData_v16_COMPLETO.html"

echo.
echo ==============================================
echo   CONSTRUDATA V17 - INICIANDO...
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
echo [1/3] Liberando portas 5001 e 5500...
powershell -Command "Get-NetTCPConnection -LocalPort 5001 -EA SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -EA SilentlyContinue }"
powershell -Command "Get-NetTCPConnection -LocalPort 5500 -EA SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -EA SilentlyContinue }"
ping -n 3 127.0.0.1 >nul

REM Start Backend
echo [2/3] Iniciando Backend Flask (porta 5001)...
start "ConstruData API" "%PYTHON%" "%BACKEND_SCRIPT%"

REM Start HTTP Server
echo [3/3] Iniciando Interface (porta 5500)...
start "ConstruData UI" /D "%PROJECT_DIR%" "%PYTHON%" -m http.server 5500 --bind 127.0.0.1

ping -n 4 127.0.0.1 >nul
start "" "%MAIN_URL%"

echo.
echo ==============================================
echo   CONSTRUDATA V17 - PRONTO!
echo ==============================================
echo.
echo   Interface: %MAIN_URL%
echo   API:       http://127.0.0.1:5001/api/
echo.
echo   Se nao abriu, acesso manualmente:
echo   http://127.0.0.1:5500/ConstruData_v16_COMPLETO.html
echo.
pause
