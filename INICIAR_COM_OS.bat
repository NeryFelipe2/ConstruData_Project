@echo off 
chcp 65001 >nul 
echo.  
echo ========================================  
echo   CONSTRU DATA V16 - Sistema de OS  
echo ========================================  
echo.  
echo [1/3] Iniciando backend...  
cd /d %~dp0backend  
start cmd /k python main.py  
timeout /t 3 >nul  
echo [2/3] Iniciando frontend...  
cd /d %~dp0frontend  
start cmd /k npm run dev  
timeout /t 5 >nul  
start http://localhost:5175  
echo.  
echo Pronto! Botao Gerar OS na aba Exportar!  
echo.  
pause 
