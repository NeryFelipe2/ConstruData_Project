@echo off  
title ConstruData v16 - Iniciando...  
color 0A  
echo.  
echo ========== CONSTRUDATA v16 - INICIANDO ==========  
echo. 
echo [1/3] Iniciando Backend...  
cd /d \"%%~dp0backend\"  
if exist \"main.py\" start \"Backend\" cmd /k \"python main.py\"  
cd /d \"%%~dp0\"  
timeout /t 3 /nobreak  
echo [2/3] Abrindo ConstruData v16...  
if exist \"ConstruData_v16_COMPLETO.html\" start \"\" \"ConstruData_v16_COMPLETO.html\"  
echo.  
echo CONSTRUDATA v16 INICIADO!  
pause 
