@echo off
title Tamago Kingdom Online — Launcher
cd /d "%~dp0"

echo ==================================================
echo    Tamago Kingdom Online — Cute Ragnarok MMORPG
echo ==================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed!
    echo Please install Node.js from https://nodejs.org/ and try again.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo Installing root dependencies...
    call npm.cmd install
)
if not exist "shared\node_modules" (
    echo Installing shared dependencies...
    call npm.cmd --prefix shared install
)
if not exist "server\node_modules" (
    echo Installing server dependencies...
    call npm.cmd --prefix server install
)
if not exist "client\node_modules" (
    echo Installing client dependencies...
    call npm.cmd --prefix client install
)

echo.
echo Starting Multiplayer Server (port 3001) and Game Client (port 5173)...
echo Your browser will open automatically in 3 seconds!
echo Press Ctrl+C in this window anytime to stop the game.
echo.

start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:5173"
call npm.cmd run dev
pause
