@echo off
setlocal enabledelayedexpansion
set "REPO_ROOT=%~dp0.."
set "MG_PYTHON="

if exist "C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe" (
    set "MG_PYTHON=C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe"
) else if exist "%REPO_ROOT%\.venv\Scripts\python.exe" (
    set "MG_PYTHON=%REPO_ROOT%\.venv\Scripts\python.exe"
) else if exist "%REPO_ROOT%\venv\Scripts\python.exe" (
    set "MG_PYTHON=%REPO_ROOT%\venv\Scripts\python.exe"
) else (
    for /f "delims=" %%P in ('where python 2^>nul') do (
        if not defined MG_PYTHON (
            "%%P" -c "import pandas, fastapi, uvicorn" >nul 2>&1
            if !errorlevel! equ 0 set "MG_PYTHON=%%P"
        )
    )
)

if not defined MG_PYTHON (
    echo [ERROR] Could not find a Python interpreter with pandas, fastapi, and uvicorn.
    echo Expected: C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe
    exit /b 1
)

endlocal & set "MG_PYTHON=%MG_PYTHON%"
exit /b 0
