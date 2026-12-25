@echo off
title AI Pulse — Laptop + Phone (Same Wi-Fi)
cd /d "%~dp0"
echo Starting AI Pulse for your laptop and phone on the same private Wi-Fi...
echo Use the displayed http://192.168.x.x:4173 URL on your phone browser to add to Home Screen.
start "" "http://127.0.0.1:4173"
node scripts/start-phone.mjs
pause
