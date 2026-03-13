@echo off
cd /d "%~dp0"
title ConstruData v16
cls

rem Detectar Python (priorizar virtualenv do backend)
set "PYTHON_EXE="
if exist "%~dp0backend\.venv\Scripts\python.exe" set "PYTHON_EXE=%~dp0backend\.venv\Scripts\python.exe"
if "%PYTHON_EXE%"=="" set "PYTHON_EXE=python"

rem Iniciar backend atual
start "Backend - ConstruData v16" /D "%~dp0backend" "%PYTHON_EXE%" construdata_backend.py

rem Esperar alguns segundos para o backend subir
timeout /t 5 /nobreak >nul

rem Abrir o frontend HTML standalone
start "" "%~dp0ConstruData_v16_COMPLETO.html"

exit
