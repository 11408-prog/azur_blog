@echo off
REM ------------------------------------------------------------------
REM  Double-click launcher for music sync (Kugou playlist -> local mp3).
REM
REM  Keep this file pure ASCII. cmd decodes a .bat with the console code
REM  page in effect when it starts reading, so non-ASCII text here turns
REM  into mojibake. All Chinese prompts come from the Node script.
REM
REM  Never put a bare > or < inside an echoed message: cmd treats those
REM  as redirection operators.
REM ------------------------------------------------------------------

setlocal
chcp 65001 >nul 2>&1

REM Work from the project root (this file lives in <project>\scripts dir).
cd /d "%~dp0.."

echo.
echo   Mizuki Blog - Sync music
echo   ------------------------------------------------
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo   [ERROR] "node" was not found on PATH.
    echo   Install Node.js, or open a terminal where "node -v" works
    echo   and run this file from there.
    echo.
    pause
    exit /b 1
)

if not exist "scripts\sync-music.mjs" (
    echo   [ERROR] scripts\sync-music.mjs is missing next to the scripts folder.
    echo.
    pause
    exit /b 1
)

REM Arguments are passed straight through: calling this launcher with --dry
REM runs a preview without asking. With no arguments, offer a simple choice.
if not "%~1"=="" goto RUN

echo   [1] Sync now   - download new songs, remove songs dropped from the playlist
echo   [2] Dry run    - preview changes only, write nothing
echo   [3] Cancel
echo.
choice /c 123 /n /m "Select [1/2/3]: "

REM if errorlevel N means "N or higher", so test from high to low with goto.
if errorlevel 3 goto CANCEL
if errorlevel 2 goto DRY
goto SYNC

:CANCEL
exit /b 0

:DRY
set "ARGS=--dry"
goto RUN

:SYNC
set "ARGS="
goto RUN

:RUN
echo.
echo   Running: node scripts\sync-music.mjs %ARGS% %*
echo.

node "scripts\sync-music.mjs" %ARGS% %*

set "CODE=%errorlevel%"

echo.
echo   ------------------------------------------------
echo   Finished with exit code %CODE%
echo   Press any key to close this window.
echo   ------------------------------------------------
pause

exit /b %CODE%
