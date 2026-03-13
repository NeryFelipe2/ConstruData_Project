@echo off  
title ConstruData v16 - COMPLETO  
chcp 65001  
cls  
echo.  
echo INICIANDO CONSTRUDATA v16  
echo.  
cd /d \"%%~dp0backend\"  
start \"Backend\" cmd /k \"python main.py\"  
cd /d \"%%~dp0\"  
timeout /t 5 /nobreak  
start \"\" \"ConstruData_v16_COMPLETO.html\"  
echo Pronto!  
pause  
