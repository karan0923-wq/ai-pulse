@echo off
title AI Pulse — Laptop Always-Live Setup
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup-laptop-always-live.ps1"
echo.
pause
