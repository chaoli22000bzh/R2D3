# R2D3 V30 M06 - local G6 prevalidation, PowerShell 5.1 / 7, no CI or Codex.
[CmdletBinding()]
param([string]$AuditReport = "")
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    Write-Host (" > " + $Program + " " + ($Arguments -join " "))
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed (exit $LASTEXITCODE)." }
}
$repo = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $repo
try {
    $null = Get-Command git -ErrorAction Stop
    $null = Get-Command node -ErrorAction Stop
    $nodeVersion = & node --version
    if ($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^v22\.') { throw "Node.js 22 required." }
    Invoke-Checked git @('rev-parse','--verify','HEAD')
    $spec = Get-Content -Raw -LiteralPath 'scripts/portals-distribution-v30.json' | ConvertFrom-Json
    Invoke-Checked git @('cat-file','-t', [string]$spec.sourceSha)
    if (-not $AuditReport) { $AuditReport = Join-Path $repo 'g6-audit-v30.json' }
    foreach ($file in @(
        'scripts/build-portals-distribution.mjs',
        'scripts/audit-portals-distribution-v30.mjs',
        'adapters/portals-cabling-adapter.js',
        'tests/recette-v30/portals-distribution-v30.test.mjs',
        'tests/recette-v30/distribution-integrity-v30.test.mjs',
        'tests/recette-v30/browser-portals-distribution-v30.mjs'
    )) { Invoke-Checked node @('--check', $file) }
    Invoke-Checked node @('scripts/audit-portals-distribution-v30.mjs','--output',$AuditReport)
    Invoke-Checked node @('scripts/build-portals-distribution.mjs')
    Invoke-Checked node @('scripts/build-portals-distribution.mjs','--check')
    # Integrity suite independently builds a second copy, checks byte equality
    # and exercises the negative cases on a temporary copy only.
    Invoke-Checked node @('--test','tests/recette-v30/portals-distribution-v30.test.mjs','tests/recette-v30/distribution-integrity-v30.test.mjs')
    Write-Host "G6 local Node prevalidation passed. Browser/runtime and human review remain pending."
} catch {
    [Console]::Error.WriteLine($_.ToString())
    exit 1
} finally {
    Pop-Location
}
exit 0
