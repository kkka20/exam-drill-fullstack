@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0desktop\install-windows.ps1"
set "TIKU_INSTALL_RESULT=%ERRORLEVEL%"
pause
exit /b %TIKU_INSTALL_RESULT%
