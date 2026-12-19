@echo off
REM ===========================================================================
REM  HealthTrack - run_tests.bat
REM
REM  Run this to check the project. It runs the three test suites in order:
REM    1. API tests        (server/test, Node's own test runner)
REM    2. component tests  (client/src, Vitest with a simulated browser)
REM    3. browser tests    (e2e/specs, Playwright driving a real Chromium)
REM
REM  The browser tests build the React app and start their own copy of the
REM  server on port 4100 with a throwaway in-memory database, so they never
REM  touch your own data or the deployed site.
REM
REM  The first browser run downloads Chromium (about 130 MB) once. This file
REM  asks before doing that.
REM
REM  Nothing here changes the project. It only reports pass or fail.
REM ===========================================================================

setlocal EnableExtensions

REM Show a friendly title in the window bar.
title HealthTrack tests

REM Work from the folder this file sits in.
cd /d "%~dp0"

echo ===============================================================
echo  HealthTrack tests
echo  API tests, component tests, then browser tests.
echo ===============================================================
echo.

REM ---------------------------------------------------------------------------
REM 1. Is the project ready to be tested?
REM ---------------------------------------------------------------------------
echo [1/4] Checking the project
where node >nul 2>nul
if errorlevel 1 goto NO_NODE
for /f "delims=" %%v in ('node -v') do set NODE_VERSION=%%v
echo       Node.js found: %NODE_VERSION%

if not exist "server\node_modules" goto NEED_SETUP
if not exist "client\node_modules" goto NEED_SETUP
echo       Dependencies: OK
goto BROWSER_CHECK

:NO_NODE
echo       Node.js was NOT found. Install Node.js 20 or newer, then run
echo       setup.bat, then run this file again.
pause
exit /b 1

:NEED_SETUP
echo       The dependencies are not installed yet.
echo       Run setup.bat once, then run this file again.
pause
exit /b 1

REM ---------------------------------------------------------------------------
REM 2. The browser the tests drive
REM ---------------------------------------------------------------------------
:BROWSER_CHECK
echo.
echo [2/4] Checking the test browser
REM Playwright keeps its browsers in %USERPROFILE%\AppData\Local\ms-playwright.
if exist "%USERPROFILE%\AppData\Local\ms-playwright" goto BROWSER_OK
echo       The test browser is not installed yet (a one-time 130 MB download).
set /p DL_BROWSER=      Download it now? [Y/N]:
if /i not "%DL_BROWSER%"=="Y" goto BROWSER_SKIP
call npx playwright install chromium
if errorlevel 1 (
  echo       The download did not finish. Check the connection and run this file again.
  pause
  exit /b 1
)
echo       Test browser installed.
goto BROWSER_OK

:BROWSER_SKIP
echo       Skipped, so the browser tests will fail. The API and component tests
echo       still run.

:BROWSER_OK
echo       Test browser: ready

REM ---------------------------------------------------------------------------
REM 3. Run the suites
REM    Each suite is run on its own so one failure does not hide the others.
REM ---------------------------------------------------------------------------
set FAILED=0

echo.
echo [3/4] Running the tests
echo.
echo       --- API tests (server/test) ---
call npm --prefix server test
if errorlevel 1 set FAILED=1

echo.
echo       --- Component tests (client/src) ---
call npm --prefix client test
if errorlevel 1 set FAILED=1

echo.
echo       --- Browser tests (e2e/specs) ---
call npm run test:e2e
if errorlevel 1 set FAILED=1

REM ---------------------------------------------------------------------------
REM 4. Summary
REM ---------------------------------------------------------------------------
echo.
echo ===============================================================
if "%FAILED%"=="0" (
  echo  All three suites passed.
) else (
  echo  At least one suite failed. The failing test is named above.
  echo  docs\TEST-REPORT.md explains what each suite covers.
)
echo.
echo  Run the app with start.bat.
echo ===============================================================
pause
exit /b %FAILED%
