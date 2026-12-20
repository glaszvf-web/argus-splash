@echo off
chcp 65001 >nul
title AEMEATH 开屏 · 桌面端
"C:\Program Files\nodejs\node.exe" "E:\<workspace>\projects\jarvis-splash\tools\open-jarvis.mjs" --desktop
timeout /t 3 >nul
