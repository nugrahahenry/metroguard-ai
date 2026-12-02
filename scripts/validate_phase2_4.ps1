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
Write-Host "[MetroGuard AI] Python: $Py" -ForegroundColor Cyan
& $Py -m unittest discover -s tests -v
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $Py -m src.phase2_4
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "[OK] Validation complete." -ForegroundColor Green
