@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0" || exit /b 1
if defined YL_NO_BROWSER (echo yl-leasing\index.html& exit /b 0)
start "" "yl-leasing\index.html"
