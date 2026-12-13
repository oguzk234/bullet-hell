@echo off
chcp 65001 >nul
cd /d "%~dp0"
title BULLET HELL (oyun bitene kadar kapatma)

rem Sunucu ve internet linki (tünel) bu tek pencerede çalışır.
rem Pencereyi kapatınca ikisi de kapanır.
node server.js --tunel
pause
