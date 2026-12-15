@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set "NODE_EXE=node"
where node >nul 2>nul
if errorlevel 1 (
  if exist "C:\Program Files\nodejs\node.exe" (
    set "NODE_EXE=C:\Program Files\nodejs\node.exe"
  ) else (
    echo [ERROR] Node.js not found. Install Node.js and add it to PATH.
    pause
    exit /b 1
  )
)

echo Starting MiniGame test bench...
echo Browser will open automatically. Close this window to stop all games.
echo.
"%NODE_EXE%" "tools\launcher\server.mjs"

if errorlevel 1 (
  echo.
  echo [ERROR] Test bench exited unexpectedly. Press any key to close.
  pause
)
endlocal
