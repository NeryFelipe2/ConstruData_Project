@echo off
chcp 65001 >nul 2>&1
title ConstruData v15 — NeryFelipe

:: ============================================================
::  ConstruData v15 — Launcher Completo
::  Pasta do projeto: C:\Users\felip\Downloads\ConstruData_Project
::
::  O que este bat faz:
::    1. Verifica Python instalado
::    2. Instala todas as dependências automaticamente
::    3. Inicia o backend Flask (porta 5001) em segundo plano
::    4. Inicia a Plataforma GUI (plataforma_sabesp.py) Tkinter
::    5. Abre o ConstruData_v14.html no navegador padrão
::    6. Abre o Maestro HydroNetwork (main.py, porta 5000)
::    7. Aguarda — fecha tudo junto ao fechar o bat
:: ============================================================

set "PROJECT=C:\Users\felip\Downloads\ConstruData_Project"
set "SCRIPTS=%PROJECT%\scripts"
set "PORT_BACKEND=5001"
set "PORT_MAESTRO=5000"

cls
echo.
echo  ╔══════════════════════════════════════════════════════════════╗
echo  ║   ConstruData v15 — Sistema Integrado de Eng. Sanitária    ║
echo  ║   NeryFelipe · SABESP · Esgoto Sanitário                   ║
echo  ╠══════════════════════════════════════════════════════════════╣
echo  ║   Pasta: %PROJECT%
echo  ╚══════════════════════════════════════════════════════════════╝
echo.

:: ─── PASSO 1 — Verificar Python ──────────────────────────────────────────────
echo [1/6] Verificando Python...
python --version >nul 2>&1
if errorlevel 1 (
    echo.
    echo  [ERRO] Python nao encontrado!
    echo  Acesse: https://www.python.org/downloads/
    echo  IMPORTANTE: Marque "Add Python to PATH" ao instalar.
    echo.
    pause
    exit /b 1
)
for /f "tokens=*" %%v in ('python --version 2^>^&1') do set PY_VER=%%v
echo  OK: %PY_VER%

:: ─── PASSO 2 — Verificar pasta do projeto ────────────────────────────────────
echo.
echo [2/6] Verificando pasta do projeto...
if not exist "%PROJECT%" (
    echo  [AVISO] Pasta nao encontrada: %PROJECT%
    echo  Criando estrutura de pastas...
    mkdir "%PROJECT%" 2>nul
    mkdir "%PROJECT%\scripts" 2>nul
    mkdir "%PROJECT%\data\uploads" 2>nul
    mkdir "%PROJECT%\data\output" 2>nul
    mkdir "%PROJECT%\logs" 2>nul
    echo  Pastas criadas. Copie os arquivos .py para %SCRIPTS%
)
echo  OK: %PROJECT%

:: ─── PASSO 3 — Instalar dependências ─────────────────────────────────────────
echo.
echo [3/6] Instalando/verificando dependencias Python...
echo  (pode demorar na primeira vez — aguarde)
echo.

python -m pip install --upgrade pip --quiet 2>nul

:: Dependências do requirements.txt
python -m pip install ^
    flask ^
    flask-cors ^
    pandas ^
    numpy ^
    openpyxl ^
    ezdxf ^
    pyyaml ^
    plotly ^
    lxml ^
    --quiet 2>nul

:: Tenta instalar as geo (podem falhar — não crítico)
python -m pip install geopandas shapely pyproj folium --quiet 2>nul
if errorlevel 1 (
    echo  [AVISO] geopandas/shapely nao instalados ^(nao critico para o backend^)
)

echo  OK: Dependencias verificadas.

:: ─── PASSO 4 — Backend Flask (construdata_backend.py, porta 5001) ─────────────
echo.
echo [4/6] Iniciando Backend Flask na porta %PORT_BACKEND%...
if exist "%PROJECT%\construdata_backend.py" (
    start "ConstruData Backend :5001" /MIN cmd /c "python \"%PROJECT%\construdata_backend.py\" && pause"
    echo  OK: Backend iniciado em http://localhost:%PORT_BACKEND%
) else (
    echo  [AVISO] construdata_backend.py nao encontrado em %PROJECT%
    echo  Copie o arquivo construdata_backend.py para %PROJECT%
)

:: ─── PASSO 5 — Maestro HydroNetwork (main.py, porta 5000) ────────────────────
echo.
echo [5/6] Iniciando Maestro HydroNetwork na porta %PORT_MAESTRO%...
if exist "%SCRIPTS%\main.py" (
    start "Maestro HydroNetwork :5000" /MIN cmd /c "python \"%SCRIPTS%\main.py\" && pause"
    echo  OK: Maestro iniciado em http://localhost:%PORT_MAESTRO%
) else (
    echo  [AVISO] main.py nao encontrado em %SCRIPTS%
)

:: ─── Aguarda servidores subirem ───────────────────────────────────────────────
echo.
echo  Aguardando servidores iniciarem...
timeout /t 4 /nobreak >nul

:: ─── PASSO 6 — Abrir ConstruData_v14 no navegador ────────────────────────────
echo.
echo [6/6] Abrindo ConstruData no navegador...

:: Procura o HTML em locais comuns
set "HTML_FILE="
if exist "%PROJECT%\ConstruData_v14_DEFINITIVO.html"  set "HTML_FILE=%PROJECT%\ConstruData_v14_DEFINITIVO.html"
if exist "%PROJECT%\ConstruData_v15.html"              set "HTML_FILE=%PROJECT%\ConstruData_v15.html"
if exist "%PROJECT%\ConstruData.html"                  set "HTML_FILE=%PROJECT%\ConstruData.html"

if defined HTML_FILE (
    start "" "%HTML_FILE%"
    echo  OK: Abrindo %HTML_FILE%
) else (
    echo  [AVISO] Nenhum arquivo HTML ConstruData encontrado em %PROJECT%
    echo  Copie o ConstruData_v14_DEFINITIVO.html para %PROJECT%
)

:: ─── Abre Maestro no navegador ────────────────────────────────────────────────
timeout /t 2 /nobreak >nul
start "" "http://localhost:%PORT_MAESTRO%"

:: ─── PASSO 7 — Plataforma GUI Tkinter ────────────────────────────────────────
echo.
echo [7/7] Iniciando Plataforma SABESP ^(GUI Tkinter^)...
if exist "%SCRIPTS%\plataforma_sabesp.py" (
    echo  OK: Abrindo plataforma_sabesp.py
    start "Plataforma SABESP GUI" cmd /c "python \"%SCRIPTS%\plataforma_sabesp.py\" && pause"
) else (
    echo  [AVISO] plataforma_sabesp.py nao encontrado em %SCRIPTS%
)

:: ─── Status final ─────────────────────────────────────────────────────────────
echo.
echo  ╔══════════════════════════════════════════════════════════════╗
echo  ║   TUDO INICIADO!                                            ║
echo  ╠══════════════════════════════════════════════════════════════╣
echo  ║   Backend Python (API):  http://localhost:5001              ║
echo  ║   Maestro HydroNetwork:  http://localhost:5000              ║
echo  ║   Frontend:              ConstruData_v14.html               ║
echo  ║   GUI Tkinter:           Plataforma SABESP (janela aberta)  ║
echo  ╠══════════════════════════════════════════════════════════════╣
echo  ║   Para encerrar: feche esta janela                          ║
echo  ║   As janelas em segundo plano se fecham automaticamente     ║
echo  ╚══════════════════════════════════════════════════════════════╝
echo.
echo  Pressione qualquer tecla para ENCERRAR tudo...
pause >nul

:: ─── Encerramento limpo ───────────────────────────────────────────────────────
echo.
echo  Encerrando servidores...
taskkill /F /FI "WINDOWTITLE eq ConstruData Backend :5001*" >nul 2>&1
taskkill /F /FI "WINDOWTITLE eq Maestro HydroNetwork :5000*" >nul 2>&1
taskkill /F /FI "WINDOWTITLE eq Plataforma SABESP GUI*" >nul 2>&1

:: Mata processos Python nas portas usadas (mais agressivo se preciso)
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":5001" 2^>nul') do (
    taskkill /F /PID %%p >nul 2>&1
)
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":5000" 2^>nul') do (
    taskkill /F /PID %%p >nul 2>&1
)

echo  OK: Sistema encerrado.
timeout /t 2 /nobreak >nul
