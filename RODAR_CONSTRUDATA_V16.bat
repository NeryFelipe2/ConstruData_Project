@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
title ConstruData v16

set "PROJECT_DIR=%~dp0"
set "BACKEND_SCRIPT=%PROJECT_DIR%backend\construdata_backend.py"
set "STATIC_HTML=%PROJECT_DIR%ConstruData_v16_COMPLETO.html"
set "STATIC_PORT=5500"

set "API_URL=http://127.0.0.1:5001/"
set "STATIC_URL=http://127.0.0.1:%STATIC_PORT%/"
set "MAIN_URL=%STATIC_URL%ConstruData_v16_COMPLETO.html"

if exist "%PROJECT_DIR%backend\.venv\Scripts\python.exe" (
    set "PYTHON_EXE=%PROJECT_DIR%backend\.venv\Scripts\python.exe"
) else if exist "%PROJECT_DIR%backend\venv\Scripts\python.exe" (
    set "PYTHON_EXE=%PROJECT_DIR%backend\venv\Scripts\python.exe"
) else (
    set "PYTHON_EXE=python"
)

if not exist "%BACKEND_SCRIPT%" (
    echo [ERRO] Backend nao encontrado:
    echo %BACKEND_SCRIPT%
    pause
    exit /b 1
)

if not exist "%STATIC_HTML%" (
    echo [ERRO] HTML principal nao encontrado:
    echo %STATIC_HTML%
    pause
    exit /b 1
)

echo.
echo ==============================================
echo   INICIANDO CONSTRUDATA V16...
echo ==============================================
echo.

echo [1/3] Limpando processos antigos nas portas 5001 e %STATIC_PORT%...
powershell -NoProfile -Command "$port=5001; $c=Get-NetTCPConnection -LocalPort $port -State Listen -EA SilentlyContinue; if($c){$c|SP -ExpandProperty OwningProcess -Unique|Foreach{SP -Id $_ -Force -EA SilentlyContinue}}"
powershell -NoProfile -Command "$port=%STATIC_PORT%; $c=Get-NetTCPConnection -LocalPort $port -State Listen -EA SilentlyContinue; if($c){$c|SP -ExpandProperty OwningProcess -Unique|Foreach{SP -Id $_ -Force -EA SilentlyContinue}}"

echo.
echo [2/3] Iniciando API Flask (porta 5001)...
echo    Backend: %API_URL%
start "ConstruData API :5001" /D "%PROJECT_DIR%" "%PYTHON_EXE%" "%BACKEND_SCRIPT%"

echo    Aguardando backend iniciar...
:wait_backend
timeout /t 1 /nobreak >nul
powershell -Command "try { $r = Invoke-WebRequest -Uri '%API_URL%api/hello' -Method GET -TimeoutSec 2 -EA Stop; if ($r.StatusCode -eq 200) { exit 0 } } catch { exit 1 }"
if errorlevel 1 goto wait_backend
echo    Backend OK!

echo.
echo [3/3] Iniciando servidor HTTP (porta %STATIC_PORT%)...
echo    Interface: %MAIN_URL%
start "ConstruData UI :%STATIC_PORT%" /D "%PROJECT_DIR%" "%PYTHON_EXE%" -m http.server %STATIC_PORT% --bind 127.0.0.1

timeout /t 2 /nobreak >nul
start "" "%MAIN_URL%"

echo.
echo ==============================================
echo   CONSTRUDATA V16 INICIADO!
echo ==============================================
echo.
echo   Interface: %MAIN_URL%
echo   API:       %API_URL%
echo   Diagnóstico: %MAIN_URL%diagnostico.html
echo.
echo   Para importar DXF:
echo   1. Clique em "↑ Importar DXF / CSV"
echo   2. Selecione o arquivo .dxf
echo.
echo   Se der erro, abra diagnostico.html para verificar
echo.
pause
