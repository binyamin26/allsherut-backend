# Ajoute des photos a la galerie du prestataire 296.
#
#   1. signature Cloudinary generee DANS le conteneur Fly (flyctl ssh -> tunnel WireGuard)
#   2. envoie chaque .jpeg vers Cloudinary (curl -> api.cloudinary.com), avec retries + reprise
#   3. ajoute les URLs obtenues a service_providers.profile_images (flyctl ssh)
#
# Re-executable sans risque : un cache local (_gallery-uploaded-296.json) evite
# de re-uploader une photo deja passee.
#
# Lancer :  .\add-gallery-296.ps1
#
$ErrorActionPreference = 'Stop'

$PROVIDER_ID = 296
$PHOTO_DIR = 'C:\Users\binyamin\Downloads'
$app = 'homesherut-backend'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$cacheFile = Join-Path $dir '_gallery-uploaded-296.json'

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

# --- cache de reprise ---
$cache = @{}
if (Test-Path $cacheFile) {
  try {
    (Get-Content $cacheFile -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $cache[$_.Name] = $_.Value }
  } catch { $cache = @{} }
}
function Save-Cache { ($cache | ConvertTo-Json) | Set-Content -Path $cacheFile -Encoding UTF8 }

# --- fichiers ---
$names = @('WhatsApp Image 2026-12-17 at 00.14.33 (1).jpeg','WhatsApp Image 2026-12-17 at 00.14.33.jpeg','WhatsApp Image 2026-12-17 at 00.14.34 (1).jpeg','WhatsApp Image 2026-12-17 at 00.14.34 (2).jpeg','WhatsApp Image 2026-12-17 at 00.14.35 (1).jpeg','WhatsApp Image 2026-12-17 at 00.14.35 (2).jpeg','WhatsApp Image 2026-12-17 at 00.14.35 (3).jpeg','WhatsApp Image 2026-12-17 at 00.14.35 (4).jpeg','WhatsApp Image 2026-12-17 at 00.14.35.jpeg','WhatsApp Image 2026-12-17 at 00.14.36.jpeg')
$files = $names | ForEach-Object { Get-Item -LiteralPath (Join-Path $PHOTO_DIR $_) }
Write-Host "$($files.Count) photo(s) :"
$files | ForEach-Object {
  $mark = if ($cache.ContainsKey($_.Name)) { '[deja uploadee]' } else { '' }
  Write-Host "  $($_.Name)  ($([math]::Round($_.Length/1KB)) Ko) $mark"
}
Write-Host ""

# --- 1. signature Cloudinary (dans le conteneur) ---
Write-Host "Signature Cloudinary via flyctl ssh..."
$signJs = @'
const c = require('cloudinary').v2;
const t = Math.round(Date.now() / 1000);
const folder = 'homesherut/gallery';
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

# --- 2. upload de chaque fichier vers Cloudinary (retries + reprise) ---
$failed = @()
foreach ($f in $files) {
  if ($cache.ContainsKey($f.Name)) { Write-Host "OK (cache) $($f.Name)"; continue }
  Write-Host "Upload $($f.Name) ..."
  $ok = $false
  for ($try = 1; $try -le 4 -and -not $ok; $try++) {
    if ($try -gt 1) { Write-Host "  tentative $try..."; Start-Sleep -Seconds ($try * 3) }
    $resRaw = & $curl -sS --ssl-no-revoke --connect-timeout 20 --max-time 240 --retry 2 --retry-all-errors `
      -X POST "https://api.cloudinary.com/v1_1/$cloud/image/upload" `
      -F "file=@`"$($f.FullName)`"" `
      -F "api_key=$apiKey" -F "timestamp=$ts" -F "folder=$folder" -F "signature=$($sig.signature)" 2>$null
    $res = $null; try { $res = $resRaw | ConvertFrom-Json } catch { }
    if ($res.secure_url) {
      Write-Host "  -> $($res.secure_url)"
      $cache[$f.Name] = $res.secure_url
      Save-Cache
      $ok = $true
    } else {
      Write-Host "  echec ($resRaw)"
    }
  }
  if (-not $ok) { $failed += $f.Name }
}
Write-Host ""

$urls = @()
foreach ($f in $files) { if ($cache.ContainsKey($f.Name)) { $urls += $cache[$f.Name] } }
Write-Host "$($urls.Count)/$($files.Count) photo(s) uploadees."
if ($failed.Count -gt 0) { Write-Host "Echec (relance le script pour reessayer) : $($failed -join ', ')" }
Write-Host ""
if ($urls.Count -eq 0) { throw "Rien a rattacher." }

# --- 3. ecriture en base ---
$jsUrls = ($urls | ForEach-Object { "'" + ($_ -replace "'","\'") + "'" }) -join ",`n  "
$dbJs = @"
const { query, closePool } = require('../config/database');
const PROVIDER_ID = $PROVIDER_ID;
const NEW = [
  $jsUrls
];
(async () => {
  try {
    const rows = await query('SELECT profile_images FROM service_providers WHERE id = ? LIMIT 1', [PROVIDER_ID]);
    if (!rows[0]) { console.error('Prestataire introuvable'); process.exitCode = 1; return; }
    let gallery = [];
    const raw = rows[0].profile_images;
    if (raw) { try { gallery = Array.isArray(raw) ? raw : JSON.parse(raw); } catch (e) { gallery = []; } }
    console.log('Avant : ' + gallery.length + ' photo(s)');
    for (const u of NEW) { if (!gallery.includes(u)) gallery.push(u); }
    if (gallery.length > 15) { console.log('Plafond 15 : ' + (gallery.length - 15) + ' ignoree(s)'); gallery = gallery.slice(0, 15); }
    await query('UPDATE service_providers SET profile_images = ? WHERE id = ?', [JSON.stringify(gallery), PROVIDER_ID]);
    console.log('Apres : ' + gallery.length + ' photo(s)');
    gallery.forEach(u => console.log('  ' + u));
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; }
  finally { await closePool(); }
})();
"@
$out2 = Invoke-FlyNode $dbJs
Write-Host ($out2 -join "`n")
