@echo off
setlocal EnableExtensions
chcp 65001 >nul
title ConstruData v16 + LPS

set "PROJECT_DIR=%~dp0"
set "MAIN_LAUNCHER=%PROJECT_DIR%ABRIR_CONSTRUDATA_COMPLETO.bat"

rem Limite de upload para DXF grande (MB)
set "CONSTRUDATA_MAX_UPLOAD_MB=250"

if not exist "%MAIN_LAUNCHER%" (
    echo [ERRO] Launcher principal nao encontrado:
    echo %MAIN_LAUNCHER%
    pause
    exit /b 1
)

echo Iniciando ConstruData v16 + HydroNetwork + LPS...
call "%MAIN_LAUNCHER%"
exit /b %errorlevel%
