@echo off
REM CONSTRUDATAMAX - Script de Deploy Automático (Windows)
REM Uso: deploy.bat

echo 🚀 CONSTRUDATAMAX - Deploy Automático
echo ======================================
echo.

REM Verificar se está no diretório correto
if not exist "package.json" (
    echo Erro: package.json não encontrado
    exit /b 1
)
if not exist "backend" (
    echo Erro: diretório backend não encontrado
    exit /b 1
)
if not exist "frontend" (
    echo Erro: diretório frontend não encontrado
    exit /b 1
)

REM Verificar Git
echo 📦 Verificando Git...
git status --porcelain > temp.txt
for %%A in (temp.txt) do set SIZE=%%~zA
if %SIZE%==0 (
    echo ✅ Working directory limpo
) else (
    echo ⚠️  Há mudanças não commitadas
    set /p CONTINUE="Deseja continuar mesmo assim? (s/n): "
    if /i not "%CONTINUE%"=="s" (
        del temp.txt
        exit /b 1
    )
)
del temp.txt

REM Fazer pull das últimas mudanças
echo 📥 Puxando últimas mudanças...
git pull origin main

REM Testar build do frontend
echo 🔨 Testando build do frontend...
cd frontend
call npm ci
call npm run build
if errorlevel 1 (
    echo ❌ Build do frontend falhou
    cd ..
    exit /b 1
)
echo ✅ Build do frontend OK
cd ..

echo.
echo ✅ Todos os testes passaram!
echo.
echo 📋 Próximos passos:
echo    1. Faça commit e push das mudanças:
echo       git add .
echo       git commit -m "deploy: preparação para produção"
echo       git push origin main
echo.
echo    2. O deploy automático será acionado na Vercel e Render
echo.
echo    3. Monitore os deploys:
echo       - Vercel: https://vercel.com/dashboard
echo       - Render: https://dashboard.render.com
echo.
