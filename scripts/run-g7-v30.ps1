[CmdletBinding()]
param(
    [ValidateSet('Prevalidation','Run','Resume')]
    [string]$Mode = 'Prevalidation',
    [Parameter(Mandatory=$true)]
    [ValidatePattern('^[0-9a-f]{40}$')]
    [string]$ExpectedSha,
    [string]$ReportDir
)
$ErrorActionPreference = 'Stop'
try {
    $root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
    if ([string]::IsNullOrWhiteSpace($ReportDir)) {
        if ($Mode -eq 'Resume') { throw 'Resume exige le dossier de la recette initiale (-ReportDir).' }
        $stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
        $ReportDir = Join-Path (Join-Path $env:LOCALAPPDATA 'R2D3\Recettes') ("G7-" + $stamp)
    }
    $ReportDir = [IO.Path]::GetFullPath($ReportDir)
    if ($ReportDir.Equals($root,[StringComparison]::OrdinalIgnoreCase) -or $ReportDir.StartsWith($root + [IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) {
        throw 'Le dossier des preuves doit etre hors du clone.'
    }
    New-Item -ItemType Directory -Force -Path $ReportDir | Out-Null
    $log = Join-Path $ReportDir ("lanceur-" + (Get-Date -Format 'yyyyMMdd-HHmmss-fff') + ".log")
    $node = (Get-Command node.exe -ErrorAction Stop).Source
    Write-Host "Recette R2D3 G7 : $Mode"
    Write-Host "Dossier de preuves : $ReportDir"
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & $node (Join-Path $root 'scripts\recette-g7\run.mjs') $Mode $ExpectedSha $ReportDir 2>&1 | Tee-Object -FilePath $log
        $code = $LASTEXITCODE
    } finally { $ErrorActionPreference = $previous }
    Write-Host "Journal du lanceur : $log"
    if ($code -ne 0) { Write-Host "ECHEC (code $code). Consulter les fichiers, pas de rejeu automatique."; exit 1 }
    Write-Host "Commande terminee (code 0)."
    exit 0
} catch {
    Write-Error $_
    exit 1
}
