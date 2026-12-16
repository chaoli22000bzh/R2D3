param([switch]$Chromium)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
function Run-Node {
  & node @args
  if ($LASTEXITCODE -ne 0) { throw "Echec Node : $args" }
}
$previous = $env:R2D3_DISTRIBUTION_SPEC
try {
  Run-Node --check src/functional-host-v26.js
  Run-Node --check src/general-app-v28.js
  Run-Node --check src/pedagogical-bridge-v30-1.js
  Run-Node --test tests/pedagogical-submission-c2.test.mjs tests/pedagogical-launch-v30-1.test.mjs tests/autonomous-v28.test.mjs tests/pedagogical-trace-product-v29.test.mjs
  $env:R2D3_DISTRIBUTION_SPEC = 'scripts/portals-distribution-v30-1.json'
  $audit = Join-Path ([System.IO.Path]::GetTempPath()) 'r2d3-v30-1-audit.json'
  Run-Node scripts/audit-portals-distribution-v30.mjs --output $audit
  Run-Node scripts/build-portals-distribution.mjs
  Run-Node scripts/build-portals-distribution.mjs --check
  Run-Node --test tests/recette-v30/distribution-integrity-v30.test.mjs
  if ($Chromium) { Run-Node tests/recette-v30-1/browser-pedagogical-v30-1.mjs }
  if ($Chromium) { Write-Host 'PASS prevalidation V30.1 : Node, distribution et Chromium' }
  else { Write-Host 'PASS prevalidation V30.1 : Node et distribution uniquement' }
} finally { $env:R2D3_DISTRIBUTION_SPEC = $previous }
