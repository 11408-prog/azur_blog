@echo off
REM ------------------------------------------------------------------
REM  Double-click launcher for delete-post.mjs (delete one post + images).
REM
REM  Keep this file pure ASCII. cmd decodes a .bat with the console code
REM  page in effect when it starts reading, so non-ASCII text here turns
REM  into mojibake. All Chinese prompts come from the Node script, which
REM  runs after "chcp 65001".
REM
REM  Never put a bare > or < inside an echoed message: cmd treats those
REM  as redirection operators.
REM ------------------------------------------------------------------

setlocal
chcp 65001 >nul 2>&1

REM Work from the project root (this file lives in <project>\scripts dir).
cd /d "%~dp0.."

echo.
echo   Mizuki Blog - Delete a post and its images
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

if not exist "%~dp0delete-post.mjs" (
    echo   [ERROR] delete-post.mjs is missing next to this launcher.
    echo.
    pause
    exit /b 1
)

REM With no arguments, force the interactive prompt mode. Passing arguments
REM (for example when testing) keeps the non-interactive behaviour.
set "INTERACTIVE="
if "%~1"=="" set "INTERACTIVE=--interactive"

node "%~dp0delete-post.mjs" %INTERACTIVE% %*

set "CODE=%errorlevel%"

echo.
echo   ------------------------------------------------
echo   Finished with exit code %CODE%
echo   Press any key to close this window.
echo   ------------------------------------------------
pause

exit /b %CODE%
