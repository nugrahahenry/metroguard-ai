@echo off
setlocal
call "%~dp0resolve_python.bat"
if errorlevel 1 exit /b 1

cd /d "%~dp0.."
echo [MetroGuard AI] Using Python: "%MG_PYTHON%"
echo.
"%MG_PYTHON%" -m unittest discover -s tests -v
if errorlevel 1 (
    echo [ERROR] Unit tests failed.
    exit /b 1
)
echo.
"%MG_PYTHON%" -m src.phase2_4
if errorlevel 1 (
    echo [ERROR] Phase 2.4 scientific validation failed.
    exit /b 1
)
echo.
echo [OK] All unit tests and Phase 2.4 validation passed.
endlocal
