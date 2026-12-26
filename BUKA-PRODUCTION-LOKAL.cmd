@echo off
title ZISWAF Digital Office - Production Lokal
cd /d "%~dp0"
if not exist .env.production-local.local (
  echo Konfigurasi .env.production-local.local belum tersedia.
  pause
  exit /b 1
)
node scripts\local-production.mjs --open
pause
