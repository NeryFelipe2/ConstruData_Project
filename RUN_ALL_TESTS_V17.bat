@echo off
setlocal EnableExtensions EnableDelayedExpansion
title RUN ALL TESTS - ConstruData v17

set "ROOT=%~dp0"

echo.
echo ==============================================
echo   RUN ALL TESTS - ConstruData v17
echo ==============================================
echo.

REM Detectar Python
set "PYTHON="
if exist "%ROOT%backend\.venv\Scripts\python.exe" (
    set "PYTHON=%ROOT%backend\.venv\Scripts\python.exe"
) else if exist "%ROOT%backend\venv\Scripts\python.exe" (
    set "PYTHON=%ROOT%backend\venv\Scripts\python.exe"
) else (
    set "PYTHON=python"
)

REM Kill existing processes on ports
echo [1/4] Liberando portas 5001 e 5500...
powershell -Command "Get-NetTCPConnection -LocalPort 5001 -EA SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -EA SilentlyContinue }"
powershell -Command "Get-NetTCPConnection -LocalPort 5500 -EA SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -EA SilentlyContinue }"
timeout /t 2 /nobreak >nul

REM Iniciar Backend
echo [2/4] Iniciando Backend Flask (porta 5001)...
start "ConstruData API :5001" /D "%ROOT%" "%PYTHON%" "%ROOT%backend\construdata_backend.py"

REM Wait for backend
echo    Aguardando backend iniciar...
:wait_api
timeout /t 1 /nobreak >nul
powershell -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:5001/api/hello' -Method GET -TimeoutSec 2 -EA Stop; if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 300) { exit 0 } } catch { exit 1 }"
if errorlevel 1 goto wait_api
echo    Backend OK!

REM Iniciar UI estático
echo [3/4] Iniciando UI (porta 5500)...
start "ConstruData UI :5500" /D "%ROOT%" "%PYTHON%" -m http.server 5500 --bind 127.0.0.1
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:5500/ConstruData_v16_COMPLETO.html"

REM Executar teste automatizado
echo [4/4] Rodando test_all.py
pushd "%ROOT%"
%PYTHON% test_all.py
popd

REM Abrir diagnóstico
start "" "%ROOT%diagnostico.html"

echo.
echo =========================
echo   Testes enviados.
echo =========================
pause
