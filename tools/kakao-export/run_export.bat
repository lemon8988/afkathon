@echo off
rem Task Scheduler entry point. Logs go to outxport.log (room names are not logged).
cd /d "%~dp0"
if not exist out mkdir out
python export.py >> outxport.log 2>&1
exit /b %ERRORLEVEL%
