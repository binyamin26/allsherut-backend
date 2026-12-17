# Lecture seule : affiche les tarifs actuels du prestataire 690498 en prod.
$ErrorActionPreference = 'Stop'
$app = 'homesherut-backend'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $dir 'show-pricing-690498.js'
$flyctl = Join-Path $env:USERPROFILE '.fly\bin\flyctl.exe'
if (-not (Test-Path $flyctl)) { $cmd = Get-Command flyctl -ErrorAction SilentlyContinue; if ($cmd) { $flyctl = $cmd.Source } else { throw "flyctl introuvable." } }
$env:FLY_NO_UPDATE_CHECK = '1'
$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($src))
$remote = "echo $b64 | base64 -d > /app/scripts/show-pricing-690498.js && node /app/scripts/show-pricing-690498.js"
& $flyctl ssh console -a $app -C "sh -c '$remote'"
