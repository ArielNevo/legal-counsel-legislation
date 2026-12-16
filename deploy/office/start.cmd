@echo off
rem Double click: opens the site on this computer only. Nothing is installed.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server\start-windows.ps1"
pause
