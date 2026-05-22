@echo off
title War Zone FPS - Setup
echo ========================================
echo    WAR ZONE: SURVIVAL - First Time Setup
echo ========================================
echo.
echo Installing dependencies...
echo This may take a few minutes...
echo.
call npm install
echo.
echo Building the game...
call npm run build
echo.
echo ========================================
echo    Setup Complete!
echo    Run START_GAME.bat to play!
echo ========================================
echo.
pause
