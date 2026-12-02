$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$Candidates = @(
    "C:\HenryDev\1HenryDev\KecerdasanBuatan\App\TIF16_PythonEnv\Scripts\python.exe",
    (Join-Path $RepoRoot ".venv\Scripts\python.exe"),
    (Join-Path $RepoRoot "venv\Scripts\python.exe")
)
$Py = $Candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $Py) {
    throw "Could not find TIF16_PythonEnv or local .venv Python with project dependencies."
}
Set-Location $RepoRoot
Write-Host "[MetroGuard AI] Starting Workstation at http://127.0.0.1:8000" -ForegroundColor Cyan
if ($env:METROGUARD_NO_BROWSER -ne "1") {
    Start-Process "http://127.0.0.1:8000"
}
& $Py -m uvicorn src.api_server:app --host 127.0.0.1 --port 8000
