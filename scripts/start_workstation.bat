@echo off
setlocal
call "%~dp0resolve_python.bat"
if errorlevel 1 exit /b 1

cd /d "%~dp0.."
echo [MetroGuard AI] Starting Workstation on http://127.0.0.1:8000
echo [MetroGuard AI] Python: "%MG_PYTHON%"
echo Press CTRL+C to stop the server.
echo.
if not "%METROGUARD_NO_BROWSER%"=="1" start "" "http://127.0.0.1:8000"
"%MG_PYTHON%" -m uvicorn src.api_server:app --host 127.0.0.1 --port 8000
endlocal
