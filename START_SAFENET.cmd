@echo off
cd /d "%~dp0"
echo Open the SafeNet address below. Keep this window open while playing.
node scripts\serve.mjs
if errorlevel 1 pause
