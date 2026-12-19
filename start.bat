@echo off
REM ===========================================================================
REM  HealthTrack - start.bat
REM
REM  Double-click this to run the whole app. It:
REM    1. checks setup.bat has been run (dependencies and web build present)
REM    2. picks a free port (8080, or 8081 if 8080 is taken)
REM    3. starts a database: the built-in one if server\.env has no MONGODB_URI,
REM       otherwise the MongoDB configured there (for example Atlas)
REM    4. starts the web server, waits until it answers, and opens the browser
REM
REM  Two windows open: "HealthTrack database" and "HealthTrack app".
REM  Close both to stop everything.
REM ===========================================================================

setlocal EnableExtensions

REM Show a friendly title in the window bar.
title HealthTrack

REM Work from the folder this file sits in.
cd /d "%~dp0"

echo ===============================================================
echo  HealthTrack
echo ===============================================================
echo.

REM ---------------------------------------------------------------------------
REM 1. Has setup.bat been run?
REM ---------------------------------------------------------------------------
if not exist "server\node_modules" goto NEED_SETUP
if not exist "server\.env" goto NEED_SETUP
if not exist "client\dist\index.html" goto NEED_SETUP
goto PORT_STEP

:NEED_SETUP
echo The app is not ready to start yet.
echo Missing: dependencies, server\.env, or the web build.
echo.
echo setup.bat prepares all of these. It only needs to run once.
set /p RUN_SETUP=      Run setup.bat now? [Y/N]:
if /i "%RUN_SETUP%"=="Y" start "" setup.bat
echo.
echo When setup finishes, double-click start.bat again.
pause
exit /b 1

REM ---------------------------------------------------------------------------
REM 2. Choose a port: 8080, or 8081 when something already uses 8080
REM ---------------------------------------------------------------------------
:PORT_STEP
set APP_PORT=8080
netstat -ano | findstr /c:":8080 " | findstr /i "LISTENING" >nul
if not errorlevel 1 set APP_PORT=8081
if "%APP_PORT%"=="8081" echo Port 8080 is busy, so HealthTrack will use 8081 instead.
echo App port: %APP_PORT%

REM ---------------------------------------------------------------------------
REM 3. Which database?
REM    Read MONGODB_URI from server\.env. Empty or absent means: use the
REM    built-in database, which needs no MongoDB installation.
REM ---------------------------------------------------------------------------
set ENV_URI=
for /f "tokens=1,* delims==" %%A in ('findstr /b /c:"MONGODB_URI=" "server\.env"') do set ENV_URI=%%B
if defined ENV_URI goto EXTERNAL_DB

REM --- Mode A: built-in database ---------------------------------------------
REM Reuse a database that is already running, so starting twice does not fail.
if not exist "server\.data\mongo-uri.txt" goto START_LOCAL_DB
netstat -ano | findstr /c:":27018 " | findstr /i "LISTENING" >nul
if not errorlevel 1 goto REUSE_LOCAL_DB

:START_LOCAL_DB
echo Database: built-in MongoDB (no MongoDB install needed)
if exist "server\.data\mongo-uri.txt" del "server\.data\mongo-uri.txt"
start "HealthTrack database" cmd /k "node server\src\dev\local-db.js"
echo Waiting for the database to be ready. The first run may take a minute.
set DB_TRIES=0

:WAIT_DB
if exist "server\.data\mongo-uri.txt" goto DB_READY
set /a DB_TRIES+=1
if %DB_TRIES% GEQ 120 goto DB_TIMEOUT
timeout /t 1 /nobreak >nul
goto WAIT_DB

:DB_TIMEOUT
echo.
echo The database did not start within two minutes.
echo Open the "HealthTrack database" window to see the reason, then run start.bat again.
pause
exit /b 1

:DB_READY
set /p MONGODB_URI=<"server\.data\mongo-uri.txt"
echo Database ready: %MONGODB_URI%
echo Your entries are kept in server\.data\mongo and survive a restart.
goto START_APP

:REUSE_LOCAL_DB
set /p MONGODB_URI=<"server\.data\mongo-uri.txt"
echo Database: reusing the built-in MongoDB already running on port 27018
goto START_APP

REM --- Mode B: a MongoDB configured in server\.env ---------------------------
:EXTERNAL_DB
echo Database: the MongoDB configured in server\.env
echo           %ENV_URI%
set MONGODB_URI=%ENV_URI%

REM ---------------------------------------------------------------------------
REM 4. Start the web server
REM    The environment variables set above are inherited by the new window.
REM ---------------------------------------------------------------------------
:START_APP
set MONGODB_DB=healthtrack
set NODE_ENV=production
set PORT=%APP_PORT%
echo.
echo Starting the web server...
start "HealthTrack app" cmd /k "node server\src\index.js"

REM ---------------------------------------------------------------------------
REM 5. Wait until the app answers, then open the browser
REM ---------------------------------------------------------------------------
echo Waiting for the app to answer on port %APP_PORT%...
where curl >nul 2>nul
if errorlevel 1 goto WAIT_NO_CURL

set APP_TRIES=0
:WAIT_APP
REM Ask the health endpoint for its HTTP status code. 200 means the API is up
REM AND the database is connected; 503 means it is running but the database is not.
curl -s -o nul -w "%%{http_code}" http://127.0.0.1:%APP_PORT%/api/health > "%TEMP%\healthtrack-health.txt" 2>nul
set HEALTH_CODE=
set /p HEALTH_CODE=<"%TEMP%\healthtrack-health.txt"
if "%HEALTH_CODE%"=="200" goto APP_UP
set /a APP_TRIES+=1
if %APP_TRIES% GEQ 90 goto APP_SLOW
timeout /t 1 /nobreak >nul
goto WAIT_APP

REM Windows without curl: wait a few seconds and open the browser anyway.
:WAIT_NO_CURL
echo curl is not available on this PC, waiting 10 seconds instead.
timeout /t 10 /nobreak >nul
goto OPEN_BROWSER

:APP_SLOW
echo.
echo The app did not answer within 90 seconds.
echo Open the "HealthTrack app" window to see the reason.
echo The page may still come up: try http://localhost:%APP_PORT% in a minute.
goto OPEN_BROWSER

:APP_UP
echo The app is answering.

:OPEN_BROWSER
start "" http://localhost:%APP_PORT%
echo.
echo ===============================================================
echo  HealthTrack is running
echo.
echo  Open in your browser:  http://localhost:%APP_PORT%
echo.
echo  Demo logins:
echo    doctor@healthtrack.demo  /  Doctor1234
echo    patient@healthtrack.demo /  Patient1234
echo.
echo  Two windows are now open:
echo    "HealthTrack database"  - the database (built-in mode only)
echo    "HealthTrack app"       - the web server
echo  Close both windows to stop everything.
echo ===============================================================
pause
exit /b 0
