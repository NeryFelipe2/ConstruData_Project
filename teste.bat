@echo off
chcp 65001 >nul 2>&1
title ConstruData v15 — NeryFelipe (Fix: Downloads direto)
:: ============================================================
::  Estrutura esperada (TUDO na pasta Downloads):
::    C:\Users\felip\Downloads\
::      ├── construdata_backend.py
::      ├── ConstruData_v14_DEFINITIVO.html
::      ├── scripts\
::      │    ├── main.py
::      │    └── plataforma_sabesp.py
::      └── data\uploads\  (será criada automaticamente)
:: ============================================================
cls
echo.
echo  ╔══════════════════════════════════════════════════════════════╗
echo  ║   ConstruData v15 — Sistema Integrado de Eng. Sanitária    ║
echo  ║   Pasta atual: %CD%
echo  ╚══════════════════════════════════════════════════════════════╝
echo.

:: ─── PASSO 1 — Verificar Python ──────────────────────────────────────────────
echo [1/6] Verificando Python...
python --version >nul 2>&1
if errorlevel 1 (
    echo.
    echo  [ERRO] Python nao encontrado!
    echo  Baixe em: https://www.python.org/downloads/
    echo  MARQUE "Add Python to PATH" ao instalar.
    echo.
    pause
    exit /b 1
)
for /f "tokens=*" %%v in ('python --version 2^>^&1') do set PY_VER=%%v
echo  OK: %PY_VER%

:: ─── PASSO 2 — Criar pastas necessárias ──────────────────────────────────────
echo.
echo [2/6] Criando pastas (data\uploads, logs)...
if not exist "data\uploads" mkdir "data\uploads" >nul
if not exist "logs" mkdir "logs" >nul
if not exist "scripts" mkdir "scripts" >nul
echo  OK: Pastas prontas.

:: ─── PASSO 3 — Instalar dependências ─────────────────────────────────────────
echo.
echo [3/6] Instalando dependências...
python -m pip install --upgrade pip --quiet >nul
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
--quiet >nul
python -m pip install geopandas shapely pyproj folium --quiet >nul
echo  OK: Dependências instaladas.

:: ─── PASSO 4 — Iniciar backend Flask (porta 5001) ───────────────────────────
echo.
echo [4/6] Iniciando Backend Flask...
if exist "construdata_backend.py" (
    start "Backend :5001" /MIN cmd /c "cd /d "%CD%" && python construdata_backend.py && pause"
    echo  OK: http://localhost:5001/
) else (
    echo  [ERRO] construdata_backend.py NAO ENCONTRADO aqui!
    echo  Coloque-o nesta pasta: %CD%
)

:: ─── PASSO 5 — Iniciar Maestro (main.py, porta 5000) ─────────────────────────
echo.
echo [5/6] Iniciando Maestro HydroNetwork...
if exist "scripts\main.py" (
    start "Maestro :5000" /MIN cmd /c "cd /d "%CD%" && python scripts\main.py && pause"
    echo  OK: http://localhost:5000/
) else (
    echo  [AVISO] scripts\main.py nao.
)

:: ─── PASSO 6 — Abrir HTML no navegador ───────────────────────────────────────
echo.
echo [6/6] Abrindo ConstruData_v14.html...
if exist "ConstruData_v14_DEFINITIVO.html" (
    start "" "ConstruData_v14_DEFINITIVO.html"
    echo  OK: Arquivo aberto.
) else (
    echo  [AVISO] ConstruData_v14_DEFINITIVO.html nao encontrado.
)

:: ─── PASSO 7 — Iniciar GUI Tkinter ──────────────────────────────────────────
echo.
echo [7/7] Iniciando Plataforma SABESP (GUI)...
if exist "scripts\plataforma_sabesp.py" (
    start "Plataforma SABESP" cmd /c "cd /d "%CD%" && python scripts\plataforma_sabesp.py && pause"
    echo  OK: GUI iniciada.
) else (
    echo  [AVISO] scripts\plataforma_sabesp.py nao encontrado.
)

:: ─── STATUS FINAL ─────────────────────────────────────────────────────────────
echo.
echo  ╔══════════════════════════════════════════════════════════════╗
echo  ║   TUDO INICIADO!                                            ║
echo  ║   Backend:   http://localhost:5001                         ║
echo  ║   Maestro:   http://localhost:5000                         ║
echo  ║   Frontend:  ConstruData_v14_DEFINITIVO.html               ║
echo  ║   GUI:       Janela "Plataforma SABESP"                    ║
echo  ╚══════════════════════════════════════════════════════════════╝
echo.
echo  Pressione qualquer tecla para ENCERRAR tudo...
pause >nul

:: ─── Encerramento limpo ───────────────────────────────────────────────────────
echo.
echo  Encerrando servidores...
taskkill /F /FI "WINDOWTITLE eq Backend :5001*" >nul 2>&1
taskkill /F /FI "WINDOWTITLE eq Maestro :5000*" >nul 2>&1
taskkill /F /FI "WINDOWTITLE eq Plataforma SABESP*" >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":5001" 2^>nul') do taskkill /F /PID %%p >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":5000" 2^>nul') do taskkill /F /PID %%p >nul 2>&1
echo  OK: Sistema encerrado.
timeout /t 2 /nobreak >nul