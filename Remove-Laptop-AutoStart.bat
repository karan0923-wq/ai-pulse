@echo off
title Remove AI Pulse Auto-Start
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\remove-laptop-autostart.ps1"
echo.
pause
