@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"

echo ============================================================
echo   LumiShelf - local image ^& video library
echo ============================================================
echo.

where python >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Python was not found in PATH.
  echo Install Python 3.10+ from https://www.python.org/downloads/
  echo and make sure "Add python.exe to PATH" is checked.
  echo.
  pause
  exit /b 1
)

python -c "import PIL, cv2" >nul 2>nul
if errorlevel 1 (
  echo [SETUP] Installing required Python packages...
  python -m pip install --disable-pip-version-check -r requirements.txt
  if errorlevel 1 (
    echo.
    echo [ERROR] Dependency installation failed.
    echo Run this manually in the folder:
    echo   python -m pip install -r requirements.txt
    echo.
    pause
    exit /b 1
  )
)

echo [START] Opening LumiShelf in your browser...
echo [HINT] Keep this window open. Press Ctrl+C to stop the app.
echo.
python app.py
if errorlevel 1 (
  echo.
  echo [ERROR] LumiShelf exited unexpectedly. See the messages above.
  pause
)
endlocal
