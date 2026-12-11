@echo off
title Odyssee Stellaire
cd /d "%~dp0"

rem Sert le build local (dist) sans internet, puis ouvre le navigateur.
start "" /min cmd /c "node node_modules\vite\bin\vite.js preview --host 127.0.0.1 --port 4173 --strictPort"
timeout /t 3 /nobreak >nul
start "" "http://127.0.0.1:4173/"
exit
