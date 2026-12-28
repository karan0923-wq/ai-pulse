@echo off
title AI Pulse Desktop Agent Launcher
cd /d "%~dp0"

REM Pick virtual environment Python if available, otherwise system Python
if exist ".venv\Scripts\pythonw.exe" (
    start "" ".venv\Scripts\pythonw.exe" "main.py"
    exit /b 0
)

if exist ".venv\Scripts\python.exe" (
    start "" ".venv\Scripts\python.exe" "main.py"
    exit /b 0
)

where python >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo Python is not installed or not in PATH.
    echo Download Python from https://www.python.org/downloads/ and try again.
    pause
    exit /b 1
)

REM Install dependencies silently if first run
python -c "import mss, pyautogui, speech_recognition, PIL, dotenv, google.genai" >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo Installing required packages for first-time setup...
    pip install -r requirements.txt
)

start "" pythonw "main.py" 2>nul || start "" python "main.py"
exit /b 0
