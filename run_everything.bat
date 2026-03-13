@echo off
REM Run everything: backend venv, install deps, start backend + frontend, open browser
SET ROOT=%~dp0
cd /d "%ROOT%backend"

REM create virtualenv if missing
if not exist ".venv\Scripts\python.exe" (
    echo Creating virtual environment...
    python -m venv .venv
)

REM activate and install requirements
call ".venv\Scripts\activate"
python -m pip install --upgrade pip setuptools wheel
python -m pip install -r requirements.txt

REM start backend in new window
start "Backend" cmd /k "cd /d "%ROOT%backend" && call ".venv\Scripts\activate" && python construdata_backend.py"

REM start frontend in new window
start "Frontend" cmd /k "cd /d "%ROOT%frontend" && npm install && npm run dev"

REM give servers a moment then open browser
timeout /t 3 /nobreak >nul
start http://localhost:5173

echo All processes started. You may close this window if you like.
pause