@echo off
chcp 65001 >nul
title ORBITAL INVADERS
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0launch.ps1" %*
if errorlevel 1 (
  echo.
  pause
)
