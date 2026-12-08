@echo off
setlocal enabledelayedexpansion
set "REPO_ROOT=%~dp0.."
set "MG_PYTHON="

if defined METROGUARD_PYTHON (
    if exist "%METROGUARD_PYTHON%" set "MG_PYTHON=%METROGUARD_PYTHON%"
)
if not defined MG_PYTHON if exist "%REPO_ROOT%\.venv\Scripts\python.exe" (
    set "MG_PYTHON=%REPO_ROOT%\.venv\Scripts\python.exe"
)
if not defined MG_PYTHON if exist "%REPO_ROOT%\venv\Scripts\python.exe" (
    set "MG_PYTHON=%REPO_ROOT%\venv\Scripts\python.exe"
)
if not defined MG_PYTHON (
    for /f "delims=" %%P in ('where python 2^>nul') do (
        if not defined MG_PYTHON (
            "%%P" -c "import pandas, fastapi, uvicorn" >nul 2>&1
            if !errorlevel! equ 0 set "MG_PYTHON=%%P"
        )
    )
)

if not defined MG_PYTHON (
    echo [ERROR] Could not find a Python 3.12+ interpreter with pandas, fastapi, and uvicorn.
    echo Activate your environment or set METROGUARD_PYTHON, then run scripts\start_workstation.bat again.
    exit /b 1
)

endlocal & set "MG_PYTHON=%MG_PYTHON%"
exit /b 0
