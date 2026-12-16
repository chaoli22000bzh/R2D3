# Windows PowerShell 5.1 / 7. G5 targeted only; first failed command stops the runner.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$repo = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $repo
try {
    $null = Get-Command git -ErrorAction Stop
    $null = Get-Command node -ErrorAction Stop
    & node scripts/prevalidate-g5-v30.mjs
    if ($LASTEXITCODE -ne 0) { throw "G5 failed (exit $LASTEXITCODE)." }
} catch {
    [Console]::Error.WriteLine($_.ToString())
    exit 1
} finally {
    Pop-Location
}
exit 0
