$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")

function Resolve-MetroGuardPython {
    param([string]$Root)
    $candidates = New-Object System.Collections.Generic.List[string]
    if ($env:METROGUARD_PYTHON -and (Test-Path $env:METROGUARD_PYTHON)) {
        $candidates.Add($env:METROGUARD_PYTHON)
    }
    foreach ($rel in @(".venv\Scripts\python.exe", "venv\Scripts\python.exe")) {
        $full = Join-Path $Root $rel
        if (Test-Path $full) { $candidates.Add($full) }
    }
    foreach ($cmd in (Get-Command python -All -ErrorAction SilentlyContinue)) {
        if ($cmd.Source) { $candidates.Add($cmd.Source) }
    }
    foreach ($py in ($candidates | Select-Object -Unique)) {
        & $py -c "import pandas, fastapi, uvicorn, yaml" *> $null
        if ($LASTEXITCODE -eq 0) {
            return $py
        }
    }
    throw "Could not find a Python interpreter with project dependencies. Activate your venv or set METROGUARD_PYTHON."
}

$Py = Resolve-MetroGuardPython -Root $RepoRoot
Set-Location $RepoRoot
Write-Host "[MetroGuard AI] Python: $Py" -ForegroundColor Cyan
& $Py -m unittest discover -s tests -v
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& $Py -m src.phase2_4
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host "[OK] Validation complete." -ForegroundColor Green
