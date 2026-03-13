@echo off
setlocal
title Instalar Node.js LTS

echo =========================================
echo  Instalacao Node.js LTS (winget)
echo =========================================
echo.

where winget >nul 2>&1
if errorlevel 1 (
  echo [ERRO] winget nao encontrado no Windows.
  echo Atualize a Microsoft Store / App Installer.
  pause
  exit /b 1
)

echo [1/3] Instalando Node.js LTS...
winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
if errorlevel 1 (
  echo [ERRO] Falha na instalacao do Node.
  pause
  exit /b 1
)

echo [2/3] Atualizando PATH desta sessao...
set "PATH=%PATH%;C:\Program Files\nodejs\"

echo [3/3] Testando instalacao...
node -v
if errorlevel 1 (
  echo [ERRO] Node ainda nao disponivel nesta sessao.
  echo Feche e abra o terminal e teste novamente.
  pause
  exit /b 1
)

npm -v
echo.
echo [OK] Node e npm instalados com sucesso.
pause
exit /b 0
