@echo off
title ConstruData v15

echo.
echo ConstruData v15 - Iniciando...
echo.

:: Detectar Python (py launcher ou python3 ou python)
set PYTHON=
where py >nul 2>&1 && set PYTHON=py
if "%PYTHON%"=="" where python >nul 2>&1 && set PYTHON=python
if "%PYTHON%"=="" where python3 >nul 2>&1 && set PYTHON=python3

if "%PYTHON%"=="" (
    echo.
    echo ERRO: Python nao encontrado no PATH!
    echo.
    echo Instale o Python em: https://www.python.org/downloads/
    echo IMPORTANTE: marque a opcao "Add Python to PATH" na instalacao!
    echo.
    pause
    exit /b 1
)

echo Python encontrado: %PYTHON%

:: Instalar dependencias e iniciar backend
echo [1/2] Iniciando backend Flask na porta 5001...
start "ConstruData Backend" cmd /k "cd /d "%~dp0backend" && %PYTHON% -m pip install flask pandas openpyxl -q && %PYTHON% construdata_backend.py"

timeout /t 4 /nobreak >nul

:: Iniciar frontend
echo [2/2] Iniciando frontend Vite na porta 5175...
start "ConstruData Frontend" cmd /k "cd /d "%~dp0frontend" && npm install && npm run dev"

echo.
echo Aguarde alguns segundos e acesse:
echo http://localhost:5175
echo.
pause
