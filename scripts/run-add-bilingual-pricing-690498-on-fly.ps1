# Usage : run-add-bilingual-pricing-690498-on-fly.ps1            -> apercu seul
#         run-add-bilingual-pricing-690498-on-fly.ps1 -Apply     -> applique les changements
param([switch]$Apply)
$ErrorActionPreference = 'Stop'
$app = 'homesherut-backend'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $dir 'add-bilingual-pricing-690498.js'
$flybin = Join-Path $env:USERPROFILE '.fly\bin'
$flyctl = Join-Path $flybin 'flyctl.exe'
if (-not (Test-Path $flyctl)) {
  $old = Join-Path $flybin 'flyctl.exe.old'
  if (Test-Path $old) { Copy-Item $old $flyctl -Force }
}
if (-not (Test-Path $flyctl)) { $c = Get-Command flyctl -ErrorAction SilentlyContinue; if ($c) { $flyctl = $c.Source } else { throw "flyctl introuvable." } }
$env:FLY_NO_UPDATE_CHECK = '1'
$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($src))
$flag = if ($Apply) { '' } else { '--dry' }
$remote = "echo $b64 | base64 -d > /app/scripts/add-bilingual-pricing-690498.js && cd /app && node scripts/add-bilingual-pricing-690498.js $flag"
& $flyctl ssh console -a $app -C "sh -c '$remote'"
