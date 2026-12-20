@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "E:\<assets>\DSH\launcher\restart-dsh-web.ps1" -Port 52672 -WaitSeconds 200
