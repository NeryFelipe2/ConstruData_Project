@echo off  
title ConstruData v16  
chcp 65001  
cls  
pushd %%~dp0backend  
start \"Backend\" cmd /k python main.py  
popd  
timeout /t 4 /nobreak  
start \"\" \"ConstruData_v16_COMPLETO.html\"  
echo Sistema iniciado!  
pause  
