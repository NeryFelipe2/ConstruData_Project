@echo off
setlocal
chcp 65001 >nul
title ConstruData API

set "PROJECT_DIR=%~dp0"
set "BACKEND_SCRIPT=%PROJECT_DIR%backend\construdata_backend.py"
set "PYTHON_EXE="

if exist "%PROJECT_DIR%backend\.venv\Scripts\python.exe" (
    set "PYTHON_EXE=%PROJECT_DIR%backend\.venv\Scripts\python.exe"
) else if exist "%PROJECT_DIR%backend\venv\Scripts\python.exe" (
    set "PYTHON_EXE=%PROJECT_DIR%backend\venv\Scripts\python.exe"
) else (
    set "PYTHON_EXE=python"
)

if not exist "%BACKEND_SCRIPT%" (
    echo [ERRO] Arquivo nao encontrado:
    echo %BACKEND_SCRIPT%
    pause
    exit /b 1
)

echo Iniciando backend com:
echo %PYTHON_EXE%
echo.

start "ConstruData API :5001" /D "%PROJECT_DIR%" "%PYTHON_EXE%" "%BACKEND_SCRIPT%"

echo Aguardando API responder em http://127.0.0.1:5001/ ...
powershell -NoProfile -Command "for($i=0; $i -lt 15; $i++){ try { $r = Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/ -TimeoutSec 2; if($r.StatusCode -eq 200){ exit 0 } } catch {} Start-Sleep -Seconds 1 }; exit 1"
if errorlevel 1 (
    echo [ERRO] A API nao respondeu apos 15 segundos.
    echo Verifique a janela "ConstruData API :5001".
    echo.
    pause
    exit /b 1
)

start "" "http://127.0.0.1:5001/"

echo Backend iniciado com sucesso.
echo Se o navegador nao abrir corretamente:
echo http://127.0.0.1:5001/
echo.
pause
