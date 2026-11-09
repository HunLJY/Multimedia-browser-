@echo off
setlocal
cd /d "%~dp0.."
echo LumiShelf automated smoke test
echo.
python tests\smoke_test.py
set "code=%ERRORLEVEL%"
echo.
if "%code%"=="0" (echo TEST OK) else (echo TEST FAILED - code %code%)
pause
exit /b %code%
