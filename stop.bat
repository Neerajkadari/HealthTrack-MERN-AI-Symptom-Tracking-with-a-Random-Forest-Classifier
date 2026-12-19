@echo off
REM ===========================================================================
REM  HealthTrack - stop.bat
REM
REM  Run this to stop what start.bat left running:
REM    1. finds the web server on port 8080, or on 8081 when 8080 was taken
REM    2. finds the built-in database on port 27018, if it is running
REM    3. stops those processes and says what it stopped
REM
REM  Closing the "HealthTrack app" and "HealthTrack database" windows does the
REM  same thing by hand. This file is for when those windows were closed with the
REM  X button, or the app was started in a way you no longer have a window for.
REM
REM  It only stops processes called node.exe, so another program that happens to
REM  use the same port is left alone. Nothing is deleted: your entries stay in
REM  server\.data\mongo, or in the MongoDB configured in server\.env.
REM ===========================================================================

setlocal EnableExtensions

REM Show a friendly title in the window bar.
title HealthTrack stop

REM Work from the folder this file sits in.
cd /d "%~dp0"

echo ===============================================================
echo  HealthTrack stop
echo  This stops the web server and the built-in database.
echo  Your data is kept.
echo ===============================================================
echo.

set STOPPED_COUNT=0

REM ---------------------------------------------------------------------------
REM 1. The web server: 8080 first, then 8081, because start.bat moves to 8081
REM    when something else is already using 8080.
REM ---------------------------------------------------------------------------
echo [1/2] Looking for the web server
call :STOP_PORT 8080 "web server"
call :STOP_PORT 8081 "web server"
if "%STOPPED_COUNT%"=="0" echo       Nothing of ours was listening on 8080 or 8081.

REM ---------------------------------------------------------------------------
REM 2. The built-in database on port 27018. It is only used when server\.env has
REM    no MONGODB_URI. A MongoDB you configured, such as Atlas, runs on another
REM    machine and is not this PC's process to stop.
REM ---------------------------------------------------------------------------
echo.
echo [2/2] Looking for the built-in database
call :STOP_PORT 27018 "built-in database"

REM ---------------------------------------------------------------------------
REM Summary
REM ---------------------------------------------------------------------------
echo.
echo ===============================================================
if "%STOPPED_COUNT%"=="0" (
  echo  HealthTrack did not appear to be running.
  echo  If the app still answers in your browser, another program is using
  echo  the port. Run netstat -ano in a Command Prompt to see which.
) else (
  echo  Stopped %STOPPED_COUNT% HealthTrack process or processes.
  echo  Start it again with start.bat.
)
echo ===============================================================
pause
exit /b 0

REM ===========================================================================
REM Subroutines
REM ===========================================================================

REM Stop whatever HealthTrack started on one port. %1 is the port, %2 is a name.
REM netstat prints one line per connection and the process ID is the last column.
REM The process name is checked first, so an unrelated program on the same port
REM is reported and left running.
:STOP_PORT
set PORT_PID=
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /c:":%~1 " ^| findstr /i "LISTENING"') do set PORT_PID=%%p
if not defined PORT_PID exit /b 0

set PROC_NAME=
for /f "tokens=1 delims=," %%n in ('tasklist /FI "PID eq %PORT_PID%" /NH /FO CSV 2^>nul') do set PROC_NAME=%%~n
if /i not "%PROC_NAME%"=="node.exe" (
  echo       Port %~1 belongs to %PROC_NAME% with process ID %PORT_PID%, not to HealthTrack. Left alone.
  exit /b 0
)

echo       Stopping the %~2 on port %~1, process ID %PORT_PID%
taskkill /PID %PORT_PID% /F >nul 2>nul
if errorlevel 1 (
  echo       Could not stop it. Run this file as administrator.
) else (
  set /a STOPPED_COUNT+=1
)
exit /b 0
