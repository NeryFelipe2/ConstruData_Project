@echo off
setlocal EnableExtensions
title ConstruData - Abrir Projeto Todo

set "PROJECT_DIR=%~dp0"
if "%PROJECT_DIR:~-1%"=="\" set "PROJECT_DIR=%PROJECT_DIR:~0,-1%"
set "BACKEND_DIR=%PROJECT_DIR%\backend"
set "FRONTEND_DIR=%PROJECT_DIR%\frontend"
set "BACKEND_SCRIPT=construdata_backend.py"

echo.
echo ===== ConstruData =====
echo Projeto: "%PROJECT_DIR%"
echo.

if not exist "%PROJECT_DIR%" (
  echo [ERRO] Pasta do projeto nao encontrada.
  pause
  exit /b 1
)

start "" explorer "%PROJECT_DIR%"

REM --- Detecta Python ---
set "PYTHON_CMD="
where py >nul 2>&1 && set "PYTHON_CMD=py"
if not defined PYTHON_CMD where python >nul 2>&1 && set "PYTHON_CMD=python"
if not defined PYTHON_CMD where python3 >nul 2>&1 && set "PYTHON_CMD=python3"

if defined PYTHON_CMD (
  if exist "%BACKEND_DIR%\%BACKEND_SCRIPT%" (
    echo [OK] Backend sera iniciado com %PYTHON_CMD%
    start "ConstruData - Backend" cmd /k "cd /d "%BACKEND_DIR%" && %PYTHON_CMD% -m pip install flask pandas openpyxl -q && %PYTHON_CMD% %BACKEND_SCRIPT%"
  ) else (
    echo [AVISO] Backend script nao encontrado: %BACKEND_DIR%\%BACKEND_SCRIPT%
  )
) else (
  echo [AVISO] Python nao encontrado. Backend nao iniciado.
)

REM --- Detecta Node/npm ---
where node >nul 2>&1
if errorlevel 1 (
  echo [AVISO] Node nao encontrado no PATH.
  echo         Instale Node LTS: https://nodejs.org
  goto :open_term
)

where npm >nul 2>&1
if errorlevel 1 (
  echo [AVISO] npm nao encontrado no PATH.
  goto :open_term
)

if exist "%FRONTEND_DIR%\package.json" (
  echo [OK] Frontend sera iniciado com npm.
  start "ConstruData - Frontend" cmd /k "cd /d "%FRONTEND_DIR%" && npm install && npm run dev"
  timeout /t 4 /nobreak >nul
  start "" "http://localhost:5175"
) else (
  echo [AVISO] package.json nao encontrado em %FRONTEND_DIR%
)

:open_term
start "ConstruData - Terminal Projeto" cmd /k "cd /d "%PROJECT_DIR%""

echo.
echo Finalizado. Veja os avisos acima.
echo.
pause
exit /b 0
