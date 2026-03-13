@echo off
REM Batch script to initialize environment and run backend + frontend

REM change to project root (directory containing this batch file)
cd /d "%~dp0"

REM --- backend setup ---
echo Starting backend setup...
cd /d "%~dp0backend"
if not exist venv (
    python -m venv venv
)
call venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt

REM launch backend in new window
start "ConstruData Backend" cmd /k "cd /d %~dp0backend && call venv\Scripts\activate && python main.py"

REM --- frontend setup ---
echo Starting frontend setup...
cd /d "%~dp0frontend"
if not exist node_modules (
    npm install
) else (
    echo frontend dependencies already installed
)

REM launch frontend in new window
start "ConstruData Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo All processes started.  
pause
