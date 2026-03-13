@echo off
REM MAESTRO SUPREMO - Inicializador para Windows
REM Basta clicar 2x neste arquivo!

title MAESTRO SUPREMO - Master Control Center

echo.
echo ╔════════════════════════════════════════════════════════════════════════════╗
echo ║                                                                            ║
echo ║                  ^^🚀^^🚀^^🚀 MAESTRO SUPREMO ^^🚀^^🚀^^🚀                          ║
echo ║                                                                            ║
echo ║                  Iniciando Master Control Center...                       ║
echo ║                                                                            ║
echo ╚════════════════════════════════════════════════════════════════════════════╝
echo.

REM Verifica se Python está instalado
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo.
    echo ^^❌ ERRO: Python não encontrado!
    echo.
    echo Instale Python em: https://www.python.org
    echo (Marque a opção: "Add Python to PATH")
    echo.
    pause
    exit /b 1
)

echo ✓ Python detectado

REM Instala dependências
echo.
echo ⏳ Instalando dependências essenciais...
pip install --break-system-packages flask flask-cors requests gitpython >nul 2>&1

if %errorlevel% neq 0 (
    echo ⚠️  Aviso: Algumas dependências podem não ter instalado corretamente
)

echo ✓ Dependências prontas

REM Inicia o servidor
echo.
echo ✓ TUDO PRONTO!
echo.
echo 🌐 Abrindo interface em http://localhost:5000
echo    Aguarde o navegador abrir...
echo.
echo Você verá:
echo   ✓ Dashboard super intuitivo
echo   ✓ 11 repositórios prontos
echo   ✓ Botão "CLONAR TUDO"
echo   ✓ Logs em tempo real
echo   ✓ Tudo 100%% visual
echo.
echo Pressione CTRL+C para parar o servidor
echo.

REM Aguarda um pouco
timeout /t 3 /nobreak >nul

REM Inicia o navegador
start http://localhost:5000

REM Executa o maestro
python maestro_supremo.py

pause
