@echo off
chcp 65001 >nul 2>&1
title ConstruData Frontend
color 0B

cd /d "%~dp0frontend"

echo.
echo  ╔══════════════════════════════════════════════════╗
echo  ║   ConstruData BIM SABESP — Frontend             ║
echo  ║   Vite + React + TypeScript + Tailwind          ║
echo  ╚══════════════════════════════════════════════════╝
echo.

:: Verificar Node.js
node --version >nul 2>&1
if errorlevel 1 (
    echo  [ERRO] Node.js nao encontrado!
    echo  Instale em: https://nodejs.org
    pause
    exit /b 1
)

:: Instalar dependencias se necessario
if not exist "node_modules\vite" (
    echo  Instalando dependencias (aguarde)...
    npm install --include=dev
    echo.
)

echo  Iniciando servidor...
echo  O browser abrira automaticamente em http://localhost:5173
echo.
echo  Para encerrar: feche esta janela ou pressione Ctrl+C
echo.

npm run dev -- --open

pause
