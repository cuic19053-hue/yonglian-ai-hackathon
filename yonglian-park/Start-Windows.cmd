@echo off
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0])>=18?0:1)" >nul 2>&1
if errorlevel 1 (
  start "" "dist\index.html"
  exit /b
)
node launch.mjs
