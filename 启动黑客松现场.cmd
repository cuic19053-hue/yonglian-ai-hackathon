@echo off
setlocal
pushd "%~dp0"
node guide\arena.mjs --open
if errorlevel 1 pause
popd
endlocal
