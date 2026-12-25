@echo off
title Stop AI Pulse Background Server
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\stop-ai-pulse.ps1"
echo.
pause
