# Ajoute l'avis de Johanna W au prestataire 690498 en prod. Param -Apply pour ecrire, sinon apercu.
param([switch]$Apply)
$ErrorActionPreference = 'Stop'
$app = 'homesherut-backend'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$flyctl = Join-Path $env:USERPROFILE '.fly\bin\flyctl.exe'
if (-not (Test-Path $flyctl)) { $c = Get-Command flyctl -ErrorAction SilentlyContinue; if ($c) { $flyctl = $c.Source } else { throw "flyctl introuvable." } }
$env:FLY_NO_UPDATE_CHECK = '1'
$flag = if ($Apply) { '' } else { '--dry' }
$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $dir 'add-review-690498-johanna.js')))
$remote = "echo $b64 | base64 -d > /app/scripts/add-review-690498-johanna.js && node /app/scripts/add-review-690498-johanna.js $flag"
$out = & $flyctl ssh console -a $app -C "sh -c '$remote'"
Write-Host ($out -join "`n")
