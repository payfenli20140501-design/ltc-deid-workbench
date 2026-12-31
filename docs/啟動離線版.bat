@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  set "PY=py"
) else (
  where python >nul 2>nul
  if %errorlevel%==0 (
    set "PY=python"
  ) else (
    echo 找不到 Python。請先安裝 Python 3，並勾選 Add Python to PATH。
    pause
    exit /b 1
  )
)
start "" http://127.0.0.1:8765/offline.html
%PY% -m http.server 8765 --bind 127.0.0.1
