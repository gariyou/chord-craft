@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy-github.ps1"
if errorlevel 1 pause
