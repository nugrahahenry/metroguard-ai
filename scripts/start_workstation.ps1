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
        & $py -c "import pandas, fastapi, uvicorn" *> $null
        if ($LASTEXITCODE -eq 0) {
            return $py
        }
    }
    throw "Could not find a Python interpreter with pandas, fastapi, and uvicorn. Activate your venv or set METROGUARD_PYTHON."
}

$Py = Resolve-MetroGuardPython -Root $RepoRoot
$Port = if ($env:METROGUARD_PORT) { [int]$env:METROGUARD_PORT } else { 8000 }
Set-Location $RepoRoot
Write-Host "[MetroGuard AI] Starting Workstation at http://127.0.0.1:$Port" -ForegroundColor Cyan
Write-Host "[MetroGuard AI] Python: $Py" -ForegroundColor DarkCyan
if ($env:METROGUARD_NO_BROWSER -ne "1") {
    Start-Process "http://127.0.0.1:$Port"
}
& $Py -m uvicorn src.api_server:app --host 127.0.0.1 --port $Port
