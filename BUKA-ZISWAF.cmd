@echo off
title ZISWAF Digital Office - Preview Lokal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto python
node scripts\serve-local.mjs --open
pause
exit /b
:python
where py >nul 2>nul
if errorlevel 1 goto missing
start "" http://127.0.0.1:5173
py -3 -m http.server 5173 --bind 127.0.0.1 --directory dist
pause
exit /b
:missing
echo Dibutuhkan Node.js atau Python 3. Instal salah satunya, lalu buka kembali.
pause
