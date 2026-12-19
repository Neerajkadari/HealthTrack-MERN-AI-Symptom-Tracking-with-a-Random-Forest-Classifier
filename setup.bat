@echo off
REM ===========================================================================
REM  HealthTrack - setup.bat
REM
REM  Run this ONCE (double-click it). It:
REM    1. checks Node.js and npm, and offers to install Node if it is missing
REM    2. checks every project file the app needs and says which are missing
REM    3. creates the settings file (server\.env) from .env.example
REM    4. installs the app's dependencies (asks first)
REM    5. makes sure the trained model exists and builds the React app
REM    6. prepares the built-in database if no MongoDB is configured (asks first)
REM
REM  Nothing is downloaded or installed without asking. When it finishes, the
REM  project is ready: double-click start.bat.
REM ===========================================================================

REM Keep variables local to this window.
setlocal EnableExtensions

REM Show a friendly title in the window bar.
title HealthTrack setup

REM Work from the folder this file sits in, whatever folder it was started from.
cd /d "%~dp0"

echo ===============================================================
echo  HealthTrack setup
echo  This checks the tools and files the app needs, then prepares them.
echo ===============================================================
echo.

REM ---------------------------------------------------------------------------
REM 1. Node.js
REM ---------------------------------------------------------------------------
echo [1/6] Checking Node.js
where node >nul 2>nul
if errorlevel 1 goto NODE_MISSING

REM Read the version string so we can show it.
for /f "delims=" %%v in ('node -v') do set NODE_VERSION=%%v
echo       Node.js found: %NODE_VERSION%

REM Fail the check unless the major version is 20 or higher.
node -e "process.exit(parseInt(process.versions.node.split('.')[0],10) >= 20 ? 0 : 1)"
if errorlevel 1 goto NODE_OLD
echo       Version 20 or newer: OK
goto NPM_CHECK

:NODE_MISSING
echo       Node.js is NOT installed. The app needs Node.js 20 or newer.
echo.
set /p INSTALL_NODE=      Install Node.js now with winget? [Y/N]:
if /i "%INSTALL_NODE%"=="Y" goto NODE_INSTALL
echo       Opening the Node.js download page instead.
start "" https://nodejs.org/en/download
echo       Install the LTS version, then run setup.bat again.
pause
exit /b 1

:NODE_INSTALL
REM winget ships with Windows 10/11; if it is missing we fall back to the website.
where winget >nul 2>nul
if errorlevel 1 goto NODE_NO_WINGET
echo       Installing Node.js LTS with winget. This can take a few minutes.
winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
echo.
echo       Node.js is installed. Close this window, open a new one, and run
echo       setup.bat again so the new PATH is picked up.
pause
exit /b 0

:NODE_NO_WINGET
echo       winget is not available on this PC. Opening the download page.
start "" https://nodejs.org/en/download
echo       Install the LTS version, then run setup.bat again.
pause
exit /b 1

:NODE_OLD
echo       Node.js %NODE_VERSION% is too old. The app needs 20 or newer.
start "" https://nodejs.org/en/download
echo       Install the LTS version, then run setup.bat again.
pause
exit /b 1

REM ---------------------------------------------------------------------------
REM 2. npm
REM ---------------------------------------------------------------------------
:NPM_CHECK
echo.
echo [2/6] Checking npm
where npm >nul 2>nul
if errorlevel 1 goto NPM_MISSING
for /f "delims=" %%v in ('call npm -v') do set NPM_VERSION=%%v
echo       npm found: %NPM_VERSION%
goto FILE_CHECK

:NPM_MISSING
echo       npm was NOT found. It normally comes with Node.js.
echo       Reinstall Node.js from https://nodejs.org and run setup.bat again.
pause
exit /b 1

REM ---------------------------------------------------------------------------
REM 3. Project files
REM    Every file the app cannot start without is listed here. If one is
REM    missing the script says which, because the usual cause is an incomplete
REM    unzip or a folder copied without all of its contents.
REM ---------------------------------------------------------------------------
:FILE_CHECK
echo.
echo [3/6] Checking the project files
set MISSING_COUNT=0

call :CHECK_FILE "package.json"                   "root package.json"
call :CHECK_FILE ".env.example"                   "settings template"
call :CHECK_FILE "server\package.json"            "server package.json"
call :CHECK_FILE "server\src\index.js"            "server entry point"
call :CHECK_FILE "server\src\app.js"              "server app"
call :CHECK_FILE "server\src\ml\model.json"       "trained model"
call :CHECK_FILE "server\src\ml\data\Training.csv" "model training data"
call :CHECK_FILE "client\package.json"            "client package.json"
call :CHECK_FILE "client\index.html"              "client page"
call :CHECK_FILE "client\vite.config.js"          "client build config"
call :CHECK_FILE "client\src\main.jsx"            "client entry point"

if not "%MISSING_COUNT%"=="0" goto FILES_MISSING
echo       All project files are present.
goto ENV_STEP

:FILES_MISSING
echo.
echo       %MISSING_COUNT% project file(s) are missing, listed above.
echo       These come with the project itself, so setup cannot download them
echo       one by one. Re-extract the HealthTrack zip into this folder, or pull
echo       the latest version from GitHub, then run setup.bat again.
echo.
set /p CONTINUE_ANYWAY=      Continue setup anyway? [Y/N]:
if /i not "%CONTINUE_ANYWAY%"=="Y" (
  pause
  exit /b 1
)
goto ENV_STEP

REM ---------------------------------------------------------------------------
REM 4. Settings file
REM ---------------------------------------------------------------------------
:ENV_STEP
echo.
echo [4/6] Preparing the settings file
if exist "server\.env" goto ENV_EXISTS
copy /y ".env.example" "server\.env" >nul
echo       Created server\.env from .env.example
echo       Leave MONGODB_URI empty to use the built-in database (no install).
goto INSTALL_STEP

:ENV_EXISTS
echo       server\.env already exists: keeping your settings.

REM ---------------------------------------------------------------------------
REM 5. Dependencies
REM ---------------------------------------------------------------------------
:INSTALL_STEP
echo.
echo [5/6] Installing the app's dependencies
echo       This needs internet and takes about one to two minutes.
set /p DO_INSTALL=      Install them now? [Y/N]:
if /i not "%DO_INSTALL%"=="Y" goto SKIP_INSTALL

echo.
echo       Installing server dependencies...
pushd server
call npm install --no-audit --no-fund
if errorlevel 1 goto INSTALL_FAILED
popd

echo.
echo       Installing client dependencies...
pushd client
call npm install --no-audit --no-fund
if errorlevel 1 goto INSTALL_FAILED
popd
echo       Dependencies installed.
goto MODEL_STEP

:INSTALL_FAILED
echo.
echo       Installation failed. Common causes: no internet, a proxy, or an
echo       antivirus blocking npm. Fix that and run setup.bat again.
pause
exit /b 1

:SKIP_INSTALL
set SKIP_BUILD=1
echo       Skipped. start.bat will not work until the dependencies are installed.

REM ---------------------------------------------------------------------------
REM 6. Model and build, then the database
REM ---------------------------------------------------------------------------
:MODEL_STEP
echo.
echo [6/6] Preparing the model and the web build

REM The trained model ships with the project. If it is gone, train it again
REM (about one second, from the bundled data, no download).
if exist "server\src\ml\model.json" goto MODEL_OK
echo       The trained model is missing, training it now...
node server\src\ml\train.js
if errorlevel 1 (
  echo       Training failed. Run setup.bat again after fixing the message above.
  pause
  exit /b 1
)
goto MODEL_OK

:MODEL_OK
echo       Model: ready

REM Build the React app so one server can serve everything on one URL.
if "%SKIP_BUILD%"=="1" goto DB_QUESTION
if exist "client\dist\index.html" goto BUILD_OK
echo       Building the web app...
pushd client
call npm run build
if errorlevel 1 goto BUILD_FAILED
popd
goto BUILD_OK

:BUILD_FAILED
echo       The web build failed. Run setup.bat again after installing dependencies.
pause
exit /b 1

:BUILD_OK
echo       Web build: ready

REM Which database will start.bat use?
:DB_QUESTION
set ENV_URI=
for /f "tokens=1,* delims==" %%A in ('findstr /b /c:"MONGODB_URI=" "server\.env"') do set ENV_URI=%%B
if defined ENV_URI goto HAVE_DB_URI

echo.
echo       No MongoDB is configured, so start.bat will run the built-in one.
echo       That needs a one-time download of about 80 MB.
set /p DL_DB=      Download the built-in MongoDB now? [Y/N]:
if /i "%DL_DB%"=="Y" call :ENSURE_LOCAL_DB
goto SUMMARY

:HAVE_DB_URI
echo.
echo       A MongoDB connection is configured in server\.env:
echo       %ENV_URI%
echo       start.bat will use it and will not start the built-in database.
goto SUMMARY

REM ---------------------------------------------------------------------------
REM Summary
REM ---------------------------------------------------------------------------
:SUMMARY
echo.
echo ===============================================================
echo  Setup is complete.
echo.
echo  Next: double-click start.bat
echo  The app opens at: http://localhost:8080
echo.
echo  Demo logins:
echo    doctor@healthtrack.demo  /  Doctor1234
echo    patient@healthtrack.demo /  Patient1234
echo ===============================================================
pause
exit /b 0

REM ===========================================================================
REM Subroutines
REM ===========================================================================

REM Check one file. %1 is the path, %2 is a plain-English name for it.
:CHECK_FILE
if exist "%~1" (
  echo       OK      %~1
) else (
  echo       MISSING %~1  (%~2)
  set /a MISSING_COUNT+=1
)
exit /b 0

REM Download the MongoDB binary the built-in database needs, once.
:ENSURE_LOCAL_DB
pushd server
call node src\dev\ensure-local-db.js
set ENSURE_RC=%ERRORLEVEL%
popd
if not "%ENSURE_RC%"=="0" echo       The download did not finish. start.bat will try again when it runs.
exit /b 0
