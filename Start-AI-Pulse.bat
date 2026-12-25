@echo off
title AI Pulse — Private Dashboard
cd /d "%~dp0"
echo Starting AI Pulse (private laptop mode, auto-updating every 15 min)...
start "" "http://127.0.0.1:4173"
node scripts/serve.mjs
pause
