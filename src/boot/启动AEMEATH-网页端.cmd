@echo off
cd /d "%~dp0"
where pwsh >nul 2>&1
if %errorlevel% equ 0 (
    pwsh -NoProfile -ExecutionPolicy Bypass -File "%~dp0launcher-web.ps1"
) else (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0launcher-web.ps1"
)
if errorlevel 1 pause
