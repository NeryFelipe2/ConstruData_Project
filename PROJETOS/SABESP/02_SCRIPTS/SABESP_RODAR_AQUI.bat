@echo off
chcp 65001 > nul
title SABESP — Santos — Sistema de Rede de Esgoto
color 1F
cls
echo.
echo  ============================================================
echo   SABESP — Rede de Esgoto Sanitario — Santos
echo  ============================================================
echo.
echo  Localizando Python instalado...

:: Tentar encontrar Python automaticamente
set PYTHON=
for %%P in (
    "%LOCALAPPDATA%\Python\pythoncore-3.14-64\python.exe"
    "%LOCALAPPDATA%\Python\pythoncore-3.13-64\python.exe"
    "%LOCALAPPDATA%\Programs\Python\Python314\python.exe"
    "%LOCALAPPDATA%\Programs\Python\Python313\python.exe"
    "%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
    "%LOCALAPPDATA%\Programs\Python\Python311\python.exe"
    "C:\Python314\python.exe"
    "C:\Python313\python.exe"
    "C:\Python312\python.exe"
) do (
    if exist %%P (
        set PYTHON=%%P
        goto :achou_python
    )
)

:: Tentar pelo PATH
python --version >nul 2>&1
if not errorlevel 1 (
    set PYTHON=python
    goto :achou_python
)

echo  [ERRO] Python nao encontrado!
echo  Instale o Python em: https://www.python.org/downloads/
echo.
pause
exit /b 1

:achou_python
echo  Python encontrado: %PYTHON%
echo.

:: Instalar dependencias silenciosamente
echo  Verificando dependencias (pandas, openpyxl)...
%PYTHON% -m pip install pandas openpyxl xlrd lxml -q --no-warn-script-location
echo  Dependencias OK.
echo.

:: Definir pasta do projeto
set PROJ=C:\PROJETOS\SABESP

:: Verificar se pasta existe
if not exist "%PROJ%" (
    echo  [AVISO] Pasta %PROJ% nao encontrada.
    echo  Criando estrutura de pastas...
    mkdir "%PROJ%\01_ENTRADA"
    mkdir "%PROJ%\02_SCRIPTS"
    mkdir "%PROJ%\03_SAIDAS"
    echo  Pasta criada. Copie os arquivos de entrada para %PROJ%\01_ENTRADA\
    echo.
)

:: Verificar arquivos de entrada
if not exist "%PROJ%\03_SAIDAS\tabela_saneamento_final.csv" (
    echo  [AVISO] tabela_saneamento_final.csv nao encontrado.
    echo  Rodando processamento da rede primeiro...
    if exist "%PROJ%\02_SCRIPTS\processar_sabesp.py" (
        %PYTHON% "%PROJ%\02_SCRIPTS\processar_sabesp.py"
    ) else (
        echo  [ERRO] processar_sabesp.py nao encontrado em %PROJ%\02_SCRIPTS\
        pause & exit /b 1
    )
)

echo  ============================================================
echo   Gerando orcamento e medicao...
echo  ============================================================
echo.

if exist "%PROJ%\02_SCRIPTS\gerar_orcamento.py" (
    %PYTHON% "%PROJ%\02_SCRIPTS\gerar_orcamento.py"
) else (
    echo  [ERRO] gerar_orcamento.py nao encontrado em %PROJ%\02_SCRIPTS\
    pause & exit /b 1
)

echo.
echo  ============================================================
echo   Concluido! Abrindo pasta de saidas...
echo  ============================================================
echo.
echo  Arquivos gerados em: %PROJ%\03_SAIDAS\
echo    - tabela_saneamento_final.csv
echo    - orcamento_medicao_sabesp.xlsx
echo    - trechos_atributos.csv (para Global Mapper)
echo.
start "" "%PROJ%\03_SAIDAS"

pause
