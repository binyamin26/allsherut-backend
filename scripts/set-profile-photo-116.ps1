# Remplace la photo de profil du prestataire 116 :
#   1. upload de la nouvelle image vers Cloudinary (signature generee dans le conteneur Fly)
#   2. met a jour service_providers.profile_image (id 116) ET users.profile_image (user du prestataire)
#   3. (l'ancienne image est conservee sur Cloudinary)
#
# Lancer :  powershell -ExecutionPolicy Bypass -File .\set-profile-photo-116.ps1
#
$ErrorActionPreference = 'Stop'

$PROVIDER_ID = 116
$NEW_PHOTO = 'C:\Users\binyamin\Downloads\WhatsApp Image 2026-12-17 at 16.49.42.jpeg'
$app = 'homesherut-backend'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not (Test-Path $NEW_PHOTO)) { throw "Fichier introuvable : $NEW_PHOTO" }

$curl = "$env:SystemRoot\System32\curl.exe"
if (-not (Test-Path $curl)) { throw "curl.exe introuvable ($curl)" }

# --- flyctl ---
$flyctl = Join-Path $env:USERPROFILE '.fly\bin\flyctl.exe'
if (-not (Test-Path $flyctl)) {
  $old = Join-Path $env:USERPROFILE '.fly\bin\flyctl.exe.old'
  if (Test-Path $old) { Copy-Item $old $flyctl -Force }
}
if (-not (Test-Path $flyctl)) { $c = Get-Command flyctl -ErrorAction SilentlyContinue; if ($c) { $flyctl = $c.Source } else { throw "flyctl introuvable." } }
$env:FLY_NO_UPDATE_CHECK = '1'

function Invoke-FlyNode([string]$jsText) {
  $tmp = Join-Path $dir '_fly-tmp.js'
  [IO.File]::WriteAllText($tmp, $jsText, (New-Object Text.UTF8Encoding($false)))
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($tmp))
  Remove-Item $tmp -ErrorAction SilentlyContinue
  $remote = "echo $b64 | base64 -d > /app/scripts/_fly-tmp.js && node /app/scripts/_fly-tmp.js"
  return (& $flyctl ssh console -a $app -C "sh -c '$remote'")
}

# --- 0. lire l'ancienne URL (pour la supprimer de Cloudinary apres coup) ---
Write-Host "Lecture de l'ancienne photo..."
$readJs = @"
const { query, closePool } = require('../config/database');
(async () => {
  const rows = await query('SELECT profile_image FROM service_providers WHERE id = ? LIMIT 1', [$PROVIDER_ID]);
  console.log('OLDURL=' + (rows[0] ? (rows[0].profile_image || '') : ''));
  await closePool();
})();
"@
$outOld = Invoke-FlyNode $readJs
$oldLine = $outOld | Where-Object { $_ -match '^OLDURL=' } | Select-Object -First 1
$oldUrl = if ($oldLine) { $oldLine -replace '^OLDURL=', '' } else { '' }
Write-Host "  ancienne URL : $oldUrl"
Write-Host ""

# --- 1. signature Cloudinary ---
Write-Host "Signature Cloudinary via flyctl ssh..."
$signJs = @'
const c = require('cloudinary').v2;
const t = Math.round(Date.now() / 1000);
const folder = 'homesherut/profiles';
const sig = c.utils.api_sign_request({ timestamp: t, folder }, process.env.CLOUDINARY_API_SECRET);
console.log('SIGJSON=' + JSON.stringify({
  signature: sig, timestamp: t, folder,
  apiKey: process.env.CLOUDINARY_API_KEY,
  cloudName: process.env.CLOUDINARY_CLOUD_NAME
}));
'@
$out = Invoke-FlyNode $signJs
$line = $out | Where-Object { $_ -match '^SIGJSON=' } | Select-Object -First 1
if (-not $line) { Write-Host ($out -join "`n"); throw "Signature non recue." }
$sig = ($line -replace '^SIGJSON=', '') | ConvertFrom-Json
$cloud = $sig.cloudName; $apiKey = $sig.apiKey; $ts = $sig.timestamp; $folder = $sig.folder
Write-Host "  cloud=$cloud  folder=$folder  timestamp=$ts"
Write-Host ""

# --- 2. upload vers Cloudinary (retries) ---
Write-Host "Upload de la nouvelle photo..."
$newUrl = $null
for ($try = 1; $try -le 4 -and -not $newUrl; $try++) {
  if ($try -gt 1) { Write-Host "  tentative $try..."; Start-Sleep -Seconds ($try * 3) }
  $resRaw = & $curl -sS --ssl-no-revoke --connect-timeout 20 --max-time 240 --retry 2 --retry-all-errors `
    -X POST "https://api.cloudinary.com/v1_1/$cloud/image/upload" `
    -F "file=@`"$NEW_PHOTO`"" `
    -F "api_key=$apiKey" -F "timestamp=$ts" -F "folder=$folder" -F "signature=$($sig.signature)" 2>$null
  $res = $null; try { $res = $resRaw | ConvertFrom-Json } catch { }
  if ($res.secure_url) { $newUrl = $res.secure_url; Write-Host "  -> $newUrl" }
  else { Write-Host "  echec ($resRaw)" }
}
if (-not $newUrl) { throw "Upload Cloudinary echoue apres plusieurs tentatives." }
Write-Host ""

# --- 3. ecriture en base ---
$escNew = $newUrl -replace "'", "\'"
$dbJs = @"
const { query, closePool } = require('../config/database');
const cloudinary = require('cloudinary').v2;
const PROVIDER_ID = $PROVIDER_ID;
const NEW_URL = '$escNew';
const OLD_URL = '$oldUrl';
(async () => {
  try {
    await query('UPDATE service_providers SET profile_image = ? WHERE id = ?', [NEW_URL, PROVIDER_ID]);
    await query('UPDATE users SET profile_image = ? WHERE id = (SELECT user_id FROM service_providers WHERE id = ?)', [NEW_URL, PROVIDER_ID]);
    console.log('service_providers.profile_image et users.profile_image mis a jour.');

    console.log('Ancienne image conservee sur Cloudinary : ' + OLD_URL);
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; }
  finally { await closePool(); }
})();
"@
$out2 = Invoke-FlyNode $dbJs
Write-Host ($out2 -join "`n")
