@echo off
rem if not %1a==a %1
if not %2a==a cd %2
if %1a==a echo Finalize o CAD se ele estiver em execucao!!!
if %1a==a echo Tecle <enter> para continuar!
if %1a==a pause
if exist ARX\NK_PICAPI.2 del ARX\NK_PICAPI.2
if exist NK_PICAPI.2 del NK_PICAPI.2
if exist ARX\R14\monok\pro_pic1.arx copy ARX\R14\monok\pro_pic1.arx ARX\R14
if exist ARX\R15\monok\pro_pic1.arx copy ARX\R15\monok\pro_pic1.arx ARX\R15
if exist ARX\R16\monok\pro_pic1.arx copy ARX\R16\monok\pro_pic1.arx ARX\R16
if exist ARX\R17\monok\pro_pic1.arx copy ARX\R17\monok\pro_pic1.arx ARX\R17
if exist ARX\R17x64\monok\pro_pic1.arx copy ARX\R17x64\monok\pro_pic1.arx ARX\R17x64
if exist ARX\R18\monok\pro_pic1.arx copy ARX\R18\monok\pro_pic1.arx ARX\R18
if exist ARX\R18x64\monok\pro_pic1.arx copy ARX\R18x64\monok\pro_pic1.arx ARX\R18x64
if exist ARX\R1i\monok\pro_pic1.dll copy ARX\R1i\monok\pro_pic1.dll ARX\R1i
if exist ARX\R2i\monok\pro_pic1.dll copy ARX\R2i\monok\pro_pic1.dll ARX\R2i
if exist ARX\R3i\monok\pro_pic1.dll copy ARX\R3i\monok\pro_pic1.dll ARX\R3i
if exist ARX\R19\monok\pro_pic1.arx copy ARX\R19\monok\pro_pic1.arx ARX\R19
if exist ARX\R4i\monok\pro_pic1.dll copy ARX\R4i\monok\pro_pic1.dll ARX\R4i
if exist ARX\R19x64\monok\pro_pic1.arx copy ARX\R19x64\monok\pro_pic1.arx ARX\R19x64
if exist ARX\R5i\monok\pro_pic1.dll copy ARX\R5i\monok\pro_pic1.dll ARX\R5i
if exist ARX\R20\monok\pro_pic1.arx copy ARX\R20\monok\pro_pic1.arx ARX\R20
if exist ARX\R20x64\monok\pro_pic1.arx copy ARX\R20x64\monok\pro_pic1.arx ARX\R20x64
if exist ARX\R21\monok\pro_pic1.arx copy ARX\R21\monok\pro_pic1.arx ARX\R21
if exist ARX\R21x64\monok\pro_pic1.arx copy ARX\R21x64\monok\pro_pic1.arx ARX\R21x64
if exist ARX\R22\monok\pro_pic1.arx copy ARX\R22\monok\pro_pic1.arx ARX\R22
if exist ARX\R22x64\monok\pro_pic1.arx copy ARX\R22x64\monok\pro_pic1.arx ARX\R22x64
if exist ARX\R23\monok\pro_pic1.arx copy ARX\R23\monok\pro_pic1.arx ARX\R23
if exist ARX\R23x64\monok\pro_pic1.arx copy ARX\R23x64\monok\pro_pic1.arx ARX\R23x64
if exist ARX\R24x64\monok\pro_pic1.arx copy ARX\R24x64\monok\pro_pic1.arx ARX\R24x64
if exist ARX\R25x64\monok\pro_pic1.arx copy ARX\R25x64\monok\pro_pic1.arx ARX\R25x64
if exist ARX\R2G\monok\pro_pic1.arx copy ARX\R2G\monok\pro_pic1.arx ARX\R2G
if exist ARX\R2Gx64\monok\pro_pic1.arx copy ARX\R2Gx64\monok\pro_pic1.arx ARX\R2Gx64
if exist ARX\R3G\monok\pro_pic1.arx copy ARX\R3G\monok\pro_pic1.arx ARX\R3G
if exist ARX\R3Gx64\monok\pro_pic1.arx copy ARX\R3Gx64\monok\pro_pic1.arx ARX\R3Gx64
if exist ARX\R4G\monok\pro_pic1.arx copy ARX\R4G\monok\pro_pic1.arx ARX\R4G
if exist ARX\R4Gx64\monok\pro_pic1.arx copy ARX\R4Gx64\monok\pro_pic1.arx ARX\R4Gx64
if exist ARX\R5G\monok\pro_pic1.arx copy ARX\R5G\monok\pro_pic1.arx ARX\R5G
if exist ARX\R5Gx64\monok\pro_pic1.arx copy ARX\R5Gx64\monok\pro_pic1.arx ARX\R5Gx64
if exist ARX\R2Z\monok\pro_pic1.arx copy ARX\R2Z\monok\pro_pic1.arx ARX\R2Z
if exist ARX\R2Zx64\monok\pro_pic1.arx copy ARX\R2Zx64\monok\pro_pic1.arx ARX\R2Zx64
if exist ARX\R3Z\monok\pro_pic1.arx copy ARX\R3Z\monok\pro_pic1.arx ARX\R3Z
if exist ARX\R3Zx64\monok\pro_pic1.arx copy ARX\R3Zx64\monok\pro_pic1.arx ARX\R3Zx64
if exist ARX\R4Z\monok\pro_pic1.arx copy ARX\R4Z\monok\pro_pic1.arx ARX\R4Z
if exist ARX\R4Zx64\monok\pro_pic1.arx copy ARX\R4Zx64\monok\pro_pic1.arx ARX\R4Zx64
if exist ARX\R5Z\monok\pro_pic1.arx copy ARX\R5Z\monok\pro_pic1.arx ARX\R5Z
if exist ARX\R5Zx64\monok\pro_pic1.arx copy ARX\R5Zx64\monok\pro_pic1.arx ARX\R5Zx64
if exist ARX\R6Z\monok\pro_pic1.arx copy ARX\R6Z\monok\pro_pic1.arx ARX\R6Z
if exist ARX\R6Zx64\monok\pro_pic1.arx copy ARX\R6Zx64\monok\pro_pic1.arx ARX\R6Zx64
if exist ARX\R7Zx64\monok\pro_pic1.arx copy ARX\R7Zx64\monok\pro_pic1.arx ARX\R7Zx64
if exist ARX\R2B\monok\pro_pic1.arx copy ARX\R2B\monok\pro_pic1.arx ARX\R2B
if exist ARX\R2Bx64\monok\pro_pic1.arx copy ARX\R2Bx64\monok\pro_pic1.arx ARX\R2Bx64
if exist ARX\R3B\monok\pro_pic1.arx copy ARX\R3B\monok\pro_pic1.arx ARX\R3B
if exist ARX\R3Bx64\monok\pro_pic1.arx copy ARX\R3Bx64\monok\pro_pic1.arx ARX\R3Bx64
if exist ARX\R4B\monok\pro_pic1.arx copy ARX\R4B\monok\pro_pic1.arx ARX\R4B
if exist ARX\R4Bx64\monok\pro_pic1.arx copy ARX\R4Bx64\monok\pro_pic1.arx ARX\R4Bx64
if exist ARX\R5Bx64\monok\pro_pic1.arx copy ARX\R5Bx64\monok\pro_pic1.arx ARX\R5Bx64
if exist ARX\R6Bx64\monok\pro_pic1.arx copy ARX\R6Bx64\monok\pro_pic1.arx ARX\R6Bx64
if exist ARX\R7bx64\monok\pro_pic1.arx copy ARX\R7bx64\monok\pro_pic1.arx ARX\R7bx64
if exist ARX\R6Gx64\monok\pro_pic1.arx copy ARX\R6Gx64\monok\pro_pic1.arx ARX\R6Gx64
if exist ARX\R8Bx64\monok\pro_pic1.arx copy ARX\R8Bx64\monok\pro_pic1.arx ARX\R8Bx64
if exist ARX\R9Bx64\monok\pro_pic1.arx copy ARX\R9Bx64\monok\pro_pic1.arx ARX\R9Bx64
if exist ARX\RABx64\monok\pro_pic1.arx copy ARX\RABx64\monok\pro_pic1.arx ARX\RABx64
if exist ARX\R6Ax64\monok\pro_pic1.frx copy ARX\R6Ax64\monok\pro_pic1.frx ARX\R6Ax64
if exist ARX\R7Ax64\monok\pro_pic1.frx copy ARX\R7Ax64\monok\pro_pic1.frx ARX\R7Ax64
if exist ARX\R8Ax64\monok\pro_pic1.frx copy ARX\R8Ax64\monok\pro_pic1.frx ARX\R8Ax64
if exist ARX\R9Ax64\monok\pro_pic1.frx copy ARX\R9Ax64\monok\pro_pic1.frx ARX\R9Ax64
if %1a==a pause
