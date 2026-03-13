@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
title ConstruData v16 Completo + HydroNetwork

set "PROJECT_DIR=%~dp0"
set "BACKEND_SCRIPT=%PROJECT_DIR%backend\construdata_backend.py"
set "HYDRONETWORK_DIR=%PROJECT_DIR%hydronetwork"
set "STATIC_HTML=%PROJECT_DIR%ConstruData_v16_COMPLETO.html"
set "STATIC_PORT=5500"

set "API_URL=http://127.0.0.1:5001/"
set "HYDRO_URL=http://127.0.0.1:5180/"
set "HYDRO_LANDING_URL=http://127.0.0.1:5180/hydronetwork-landing"
set "STATIC_URL=http://127.0.0.1:%STATIC_PORT%/"
set "MAIN_URL=%STATIC_URL%ConstruData_v16_COMPLETO.html"

set "PYTHON_EXE="
set "UI_PYTHON_EXE="
set "NPM_CMD="

if exist "%PROJECT_DIR%backend\.venv\Scripts\python.exe" (
    set "PYTHON_EXE=%PROJECT_DIR%backend\.venv\Scripts\python.exe"
) else if exist "%PROJECT_DIR%backend\venv\Scripts\python.exe" (
    set "PYTHON_EXE=%PROJECT_DIR%backend\venv\Scripts\python.exe"
) else (
    set "PYTHON_EXE=python"
)
set "UI_PYTHON_EXE=%PYTHON_EXE%"

if exist "C:\Program Files\nodejs\npm.cmd" (
    set "NPM_CMD=C:\Program Files\nodejs\npm.cmd"
) else (
    for /f "delims=" %%I in ('where npm.cmd 2^>nul') do (
        if not defined NPM_CMD set "NPM_CMD=%%I"
    )
)

if defined NPM_CMD (
    set "NPM_CMD=%NPM_CMD:'=%"
    set "NPM_CMD=%NPM_CMD:"=%"
    if not exist "%NPM_CMD%" set "NPM_CMD="
)

if exist "C:\Program Files\nodejs\node.exe" (
    set "PATH=C:\Program Files\nodejs;%PATH%"
)

if not exist "%BACKEND_SCRIPT%" (
    echo [ERRO] Backend nao encontrado:
    echo %BACKEND_SCRIPT%
    pause
    exit /b 1
)

if not exist "%HYDRONETWORK_DIR%\package.json" (
    echo [AVISO] HydroNetwork vendorizado nao encontrado:
    echo %HYDRONETWORK_DIR%\package.json
    set "HAS_HYDRO=0"
) else (
    set "HAS_HYDRO=1"
)

if not exist "%STATIC_HTML%" (
    echo [ERRO] HTML principal nao encontrado:
    echo %STATIC_HTML%
    pause
    exit /b 1
)

echo [0/4] Limpando processos antigos nas portas 5001, %STATIC_PORT% e 5180...
call :free_port 5001
call :free_port %STATIC_PORT%
call :free_port 5180

echo [1/4] Iniciando API Flask...
start "ConstruData API :5001" /D "%PROJECT_DIR%" "%PYTHON_EXE%" "%BACKEND_SCRIPT%"
call :wait_url "%API_URL%" 25 "ConstruData API :5001"
if errorlevel 1 exit /b 1

echo [2/4] Iniciando servidor HTTP local (UI)...
start "ConstruData UI :%STATIC_PORT%" /D "%PROJECT_DIR%" "%UI_PYTHON_EXE%" -m http.server %STATIC_PORT% --bind 127.0.0.1
call :wait_url "%STATIC_URL%" 25 "ConstruData UI :%STATIC_PORT%"
if errorlevel 1 exit /b 1
call :wait_url_contains "%MAIN_URL%" 25 "ConstruData UI HTML" "ConstruData v16"
if errorlevel 1 exit /b 1

if not defined NPM_CMD (
    echo [AVISO] npm nao encontrado. Abrindo v16 sem HydroNetwork externo.
    start "" "%MAIN_URL%"
    echo.
    echo Interface principal:
    echo %MAIN_URL%
    echo API ativa em:
    echo %API_URL%
    echo.
    pause
    exit /b 0
)

if "%HAS_HYDRO%"=="0" (
    echo [AVISO] Sem HydroNetwork vendorizado. Abrindo v16 apenas com API.
    start "" "%MAIN_URL%"
    echo.
    echo Interface principal: %MAIN_URL%
    echo API Flask:           %API_URL%
    echo.
    pause
    exit /b 0
)

echo [3/4] Garantindo dependencias do HydroNetwork...
call :ensure_node_modules "%HYDRONETWORK_DIR%" "HydroNetwork"
if errorlevel 1 exit /b 1

echo [4/4] Iniciando HydroNetwork completo...
start "HydroNetwork :5180" /D "%HYDRONETWORK_DIR%" cmd /k call "%NPM_CMD%" run dev -- --host 127.0.0.1 --port 5180 --strictPort
call :wait_url "%HYDRO_URL%" 70 "HydroNetwork :5180"
if errorlevel 1 exit /b 1

echo [OK] Abrindo ConstruData v16 COMPLETO...
start "" "%MAIN_URL%"
echo.
echo Interface principal: %MAIN_URL%
echo API Flask:           %API_URL%
echo Hydro completo:      %HYDRO_URL%
echo Landing Hydro:       %HYDRO_LANDING_URL%
echo Logs do backend:     %API_URL%api/logs
echo.
pause
exit /b 0

:free_port
set "P=%~1"
powershell -NoProfile -Command ^
  "$port=%P%; $cons=Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue; if($cons){$cons | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { try { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } catch {} }}; exit 0"
exit /b 0

:ensure_node_modules
set "TARGET_DIR=%~1"
set "TARGET_NAME=%~2"
if exist "%TARGET_DIR%\node_modules" exit /b 0
echo Instalando dependencias de %TARGET_NAME%...
pushd "%TARGET_DIR%"
call "%NPM_CMD%" install --no-fund --no-audit
set "INSTALL_EXIT=%ERRORLEVEL%"
popd
if not "%INSTALL_EXIT%"=="0" (
    echo [ERRO] Falha ao instalar dependencias de %TARGET_NAME%.
    pause
    exit /b %INSTALL_EXIT%
)
exit /b 0

:wait_url_contains
set "WC_URL=%~1"
set "WC_RETRIES=%~2"
set "WC_NAME=%~3"
set "WC_TOKEN=%~4"
echo Validando %WC_NAME% em %WC_URL%...
powershell -NoProfile -Command ^
  "$url='%WC_URL%'; $max=%WC_RETRIES%; $token='%WC_TOKEN%'; for($i=0; $i -lt $max; $i++){ try { $r = Invoke-WebRequest -UseBasicParsing $url -TimeoutSec 3; if($r.StatusCode -ge 200 -and $r.StatusCode -lt 500 -and ($r.Content -like ('*' + $token + '*'))){ exit 0 } } catch {} Start-Sleep -Seconds 1 }; exit 1"
if errorlevel 1 (
    echo [ERRO] %WC_NAME% nao retornou conteudo esperado: %WC_TOKEN%
    echo URL: %WC_URL%
    pause
    exit /b 1
)
exit /b 0

:wait_url
set "WAIT_URL=%~1"
set "WAIT_RETRIES=%~2"
set "WAIT_NAME=%~3"
echo Aguardando %WAIT_NAME% responder em %WAIT_URL%...
powershell -NoProfile -Command ^
  "$url='%WAIT_URL%'; $max=%WAIT_RETRIES%; for($i=0; $i -lt $max; $i++){ try { $r = Invoke-WebRequest -UseBasicParsing $url -TimeoutSec 2; if($r.StatusCode -ge 200 -and $r.StatusCode -lt 500){ exit 0 } } catch {} Start-Sleep -Seconds 1 }; exit 1"
if errorlevel 1 (
    echo [ERRO] %WAIT_NAME% nao respondeu em %WAIT_URL%
    echo Verifique a janela correspondente.
    pause
    exit /b 1
)
exit /b 0
