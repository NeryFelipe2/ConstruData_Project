@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
title ConstruData + ConstruPlan + Hydro

set "PROJECT_DIR=%~dp0"
set "BACKEND_DIR=%PROJECT_DIR%backend"
set "FRONTEND_DIR=%PROJECT_DIR%frontend"
set "HYDRO_DIR=%PROJECT_DIR%hydronetwork"
set "BACKEND_SCRIPT=%BACKEND_DIR%\construdata_backend.py"

set "API_URL=http://127.0.0.1:5001/api/hello"
set "FRONTEND_URL=http://127.0.0.1:5175/"
set "CONSTRUPLAN_URL=http://127.0.0.1:5001/api/construplan"
set "HYDRO_URL=http://127.0.0.1:5180/hydronetwork-landing?sync=construdata&backend=http://127.0.0.1:5001"
set "NODE_DIR="

if exist "%BACKEND_DIR%\.venv\Scripts\python.exe" (
    set "PYTHON_EXE=%BACKEND_DIR%\.venv\Scripts\python.exe"
) else if exist "%BACKEND_DIR%\venv\Scripts\python.exe" (
    set "PYTHON_EXE=%BACKEND_DIR%\venv\Scripts\python.exe"
) else (
    set "PYTHON_EXE=python"
)

set "NPM_CMD="
if exist "C:\Program Files\nodejs\npm.cmd" (
    set "NPM_CMD=C:\Program Files\nodejs\npm.cmd"
) else (
    for /f "delims=" %%I in ('where npm.cmd 2^>nul') do (
        if not defined NPM_CMD set "NPM_CMD=%%I"
    )
)

if exist "C:\Program Files\nodejs\node.exe" (
    set "NODE_DIR=C:\Program Files\nodejs"
) else (
    for /f "delims=" %%I in ('where node.exe 2^>nul') do (
        if not defined NODE_DIR set "NODE_DIR=%%~dpI"
    )
)

if defined NPM_CMD (
    set "NPM_CMD=%NPM_CMD:'=%"
    set "NPM_CMD=%NPM_CMD:"=%"
    if not exist "%NPM_CMD%" set "NPM_CMD="
)

if not defined NODE_DIR if defined NPM_CMD (
    for %%I in ("%NPM_CMD%") do (
        if exist "%%~dpInode.exe" set "NODE_DIR=%%~dpI"
    )
)

if defined NODE_DIR (
    set "PATH=%NODE_DIR%;%PATH%"
)

if not defined NPM_CMD (
    echo [ERRO] npm nao encontrado.
    pause
    exit /b 1
)

if not defined NODE_DIR (
    echo [ERRO] node.exe nao encontrado.
    echo Verifique a instalacao do Node em C:\Program Files\nodejs
    pause
    exit /b 1
)

if not exist "%BACKEND_SCRIPT%" (
    echo [ERRO] Backend nao encontrado:
    echo %BACKEND_SCRIPT%
    pause
    exit /b 1
)

if not exist "%FRONTEND_DIR%\package.json" (
    echo [ERRO] Frontend nao encontrado:
    echo %FRONTEND_DIR%\package.json
    pause
    exit /b 1
)

if not exist "%HYDRO_DIR%\package.json" (
    echo [ERRO] HydroNetwork nao encontrado:
    echo %HYDRO_DIR%\package.json
    pause
    exit /b 1
)

echo [1/6] Liberando portas 5001, 5175 e 5180...
call :free_port 5001
call :free_port 5175
call :free_port 5180

echo [2/6] Garantindo dependencias do frontend principal...
call :ensure_node_modules "%FRONTEND_DIR%" "Frontend"
if errorlevel 1 exit /b 1

echo [3/6] Garantindo dependencias do HydroNetwork...
call :ensure_node_modules "%HYDRO_DIR%" "HydroNetwork"
if errorlevel 1 exit /b 1

echo [4/6] Iniciando backend canonicamente...
start "ConstruData Backend :5001" /D "%PROJECT_DIR%" "%PYTHON_EXE%" "%BACKEND_SCRIPT%"
call :wait_url "%API_URL%" 35 "Backend :5001"
if errorlevel 1 exit /b 1
call :wait_url "%CONSTRUPLAN_URL%" 35 "ConstruPlan integrado"
if errorlevel 1 exit /b 1

echo [5/6] Iniciando frontend principal...
start "ConstruData Frontend :5175" /D "%FRONTEND_DIR%" cmd /k "set PATH=%NODE_DIR%;%PATH% && npm run dev -- --host 127.0.0.1 --port 5175 --strictPort"
call :wait_url "%FRONTEND_URL%" 70 "Frontend :5175"
if errorlevel 1 exit /b 1

echo [6/6] Iniciando HydroNetwork...
start "HydroNetwork :5180" /D "%HYDRO_DIR%" cmd /k "set PATH=%NODE_DIR%;%PATH% && npm run dev -- --host 127.0.0.1 --port 5180 --strictPort"
call :wait_url "%HYDRO_URL%" 90 "HydroNetwork :5180"
if errorlevel 1 exit /b 1

echo [OK] Abrindo frontend, ConstruPlan e Hydro sincronizado...
start "" "%FRONTEND_URL%"
start "" "%CONSTRUPLAN_URL%"
start "" "%HYDRO_URL%"
echo.
echo Frontend principal: %FRONTEND_URL%
echo Backend canonico:   http://127.0.0.1:5001/
echo ConstruPlan:        %CONSTRUPLAN_URL%
echo Hydro sincronizado: %HYDRO_URL%
echo.
pause
exit /b 0

:free_port
set "P=%~1"
powershell -NoProfile -Command ^
  "$port=%P%; $cons=Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue; if($cons){$cons | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { try { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } catch {} }}"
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

:wait_url
set "WAIT_URL=%~1"
set "WAIT_RETRIES=%~2"
set "WAIT_NAME=%~3"
echo Aguardando %WAIT_NAME% responder em %WAIT_URL%...
powershell -NoProfile -Command ^
  "$url='%WAIT_URL%'; $max=%WAIT_RETRIES%; for($i=0; $i -lt $max; $i++){ try { $r = Invoke-WebRequest -UseBasicParsing $url -TimeoutSec 2; if($r.StatusCode -ge 200 -and $r.StatusCode -lt 500){ exit 0 } } catch {} Start-Sleep -Seconds 1 }; exit 1"
if errorlevel 1 (
    echo [ERRO] %WAIT_NAME% nao respondeu em %WAIT_URL%
    pause
    exit /b 1
)
exit /b 0
