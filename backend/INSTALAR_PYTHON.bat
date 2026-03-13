@echo off
title Instalar Python

echo Verificando Python...
where python >nul 2>&1
if %errorlevel%==0 (
    echo Python ja esta instalado:
    python --version
    echo.
    echo Instalando dependencias do backend...
    cd /d "%~dp0backend"
    python -m pip install flask pandas openpyxl
    echo.
    echo Tudo pronto! Execute INICIAR.bat
    pause
    exit /b 0
)

where py >nul 2>&1
if %errorlevel%==0 (
    echo Python ja esta instalado via launcher
    py --version
    echo.
    echo Instalando dependencias do backend...
    cd /d "%~dp0backend"
    py -m pip install flask pandas openpyxl
    echo.
    echo Tudo pronto! Execute INICIAR.bat
    pause
    exit /b 0
)

echo Python NAO encontrado.
echo.
echo Abrindo pagina de download do Python...
echo.
echo IMPORTANTE ao instalar:
echo   - Marque "Add Python to PATH"
echo   - Marque "Install for all users" (opcional)
echo.
start https://www.python.org/downloads/
pause
