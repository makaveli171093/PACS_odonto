@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-watcher.ps1"
if errorlevel 1 (
  echo.
  echo Ocurrio un error durante la instalacion.
  pause
  exit /b 1
)
echo.
pause
