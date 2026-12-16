# Remplace dans la galerie du prestataire 780507 les 6 photos montrant le telephone par leur version floutee,
# puis supprime les originaux de Cloudinary (le numero n'y reste pas).
#   1. signature Cloudinary generee dans le conteneur Fly (flyctl ssh)
#   2. upload des images floutees (_blur-780507\o*.png) vers Cloudinary (curl, retries)
#   3. dans la base : remplace chaque ancienne URL par la nouvelle (meme position) + detruit l'original
# Re-executable : cache local _gallery-uploaded-780507-blur.json.
$ErrorActionPreference = 'Stop'
$app = 'homesherut-backend'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$cacheFile = Join-Path $dir '_gallery-uploaded-780507-blur.json'
$base = 'https://res.cloudinary.com/ddzskq7hd/image/upload/'
$MAP = [ordered]@{
  'o1.png' = $base + 'v1797397517/homesherut/gallery/kkascya7nafatrot4qij.png'
  'o2.png' = $base + 'v1797397518/homesherut/gallery/tmskbgfnyuvozwix84p9.png'
  'o5.png' = $base + 'v1797397522/homesherut/gallery/g8dbyteo3akzcd6n1opy.png'
  'o6.png' = $base + 'v1797397524/homesherut/gallery/kbtu2k9sju7taq2sstap.png'
  'o7.png' = $base + 'v1797397525/homesherut/gallery/kectrpl3sqdj1wjcdvdq.png'
  'o8.png' = $base + 'v1797397527/homesherut/gallery/gocchqzhf7kv1r3khib3.png'
}
$curl = "$env:SystemRoot\System32\curl.exe"
$flyctl = Join-Path $env:USERPROFILE '.fly\bin\flyctl.exe'
if (-not (Test-Path $flyctl)) { $old = Join-Path $env:USERPROFILE '.fly\bin\flyctl.exe.old'; if (Test-Path $old) { Copy-Item $old $flyctl -Force } }
if (-not (Test-Path $flyctl)) { $c = Get-Command flyctl -ErrorAction SilentlyContinue; if ($c) { $flyctl = $c.Source } else { throw 'flyctl introuvable.' } }
$env:FLY_NO_UPDATE_CHECK = '1'
function Invoke-FlyNode([string]$jsText) {
  $tmp = Join-Path $dir '_fly-tmp.js'
  [IO.File]::WriteAllText($tmp, $jsText, (New-Object Text.UTF8Encoding($false)))
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($tmp)); Remove-Item $tmp -ErrorAction SilentlyContinue
  $remote = "echo $b64 | base64 -d > /app/scripts/_fly-tmp.js && node /app/scripts/_fly-tmp.js"
  return (& $flyctl ssh console -a $app -C "sh -c '$remote'")
}
$cache = @{}
if (Test-Path $cacheFile) { try { (Get-Content $cacheFile -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $cache[$_.Name] = $_.Value } } catch { $cache = @{} } }
function Save-Cache { ($cache | ConvertTo-Json) | Set-Content -Path $cacheFile -Encoding UTF8 }

Write-Host 'Signature Cloudinary via flyctl ssh...'
$signJs = @'
const c = require('cloudinary').v2;
const t = Math.round(Date.now() / 1000);
const folder = 'homesherut/gallery';
const sig = c.utils.api_sign_request({ timestamp: t, folder }, process.env.CLOUDINARY_API_SECRET);
console.log('SIGJSON=' + JSON.stringify({ signature: sig, timestamp: t, folder, apiKey: process.env.CLOUDINARY_API_KEY, cloudName: process.env.CLOUDINARY_CLOUD_NAME }));
'@
$out = Invoke-FlyNode $signJs
$line = $out | Where-Object { $_ -match '^SIGJSON=' } | Select-Object -First 1
if (-not $line) { Write-Host ($out -join "`n"); throw 'Signature non recue.' }
$sig = ($line -replace '^SIGJSON=', '') | ConvertFrom-Json

foreach ($name in $MAP.Keys) {
  if ($cache.ContainsKey($name)) { Write-Host "OK (cache) $name"; continue }
  $path = Join-Path (Join-Path $dir '_blur-780507') $name
  Write-Host "Upload $name ..."
  $ok = $false
  for ($try = 1; $try -le 5 -and -not $ok; $try++) {
    if ($try -gt 1) { Write-Host "  tentative $try..."; Start-Sleep -Seconds ($try * 3) }
    $raw = & $curl -sS --ssl-no-revoke --connect-timeout 20 --max-time 240 --retry 2 --retry-all-errors -X POST "https://api.cloudinary.com/v1_1/$($sig.cloudName)/image/upload" -F "file=@`"$path`"" -F "api_key=$($sig.apiKey)" -F "timestamp=$($sig.timestamp)" -F "folder=$($sig.folder)" -F "signature=$($sig.signature)" 2>$null
    $res = $null; try { $res = $raw | ConvertFrom-Json } catch { }
    if ($res.secure_url) { Write-Host "  -> $($res.secure_url)"; $cache[$name] = $res.secure_url; Save-Cache; $ok = $true } else { Write-Host "  echec ($raw)" }
  }
  if (-not $ok) { throw "Echec upload $name : relance le script." }
}
Write-Host ''
$pairs = ($MAP.Keys | ForEach-Object { "  ['" + $MAP[$_] + "', '" + $cache[$_] + "']" }) -join ",`n"
$rep = Read-Host 'Remplacer les 6 photos dans la galerie 780507 et supprimer les originaux de Cloudinary ? Tape OUI'
if ($rep -ne 'OUI') { Write-Host 'Annule (images floutees uploadees mais non rattachees).'; return }
$dbJs = @"
const { query, closePool } = require('../config/database');
const cloudinary = require('cloudinary').v2;
cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
const PAIRS = [
$pairs
];
(async () => {
  try {
    const rows = await query('SELECT profile_images FROM service_providers WHERE id = 780507 LIMIT 1');
    let g = []; const raw = rows[0] && rows[0].profile_images;
    if (raw) { try { g = Array.isArray(raw) ? raw : JSON.parse(raw); } catch (e) { g = []; } }
    console.log('Avant : ' + g.length + ' photo(s)');
    for (const [oldU, newU] of PAIRS) {
      const i = g.indexOf(oldU);
      if (i < 0) { console.log('absente (deja remplacee ?) : ' + oldU); continue; }
      g[i] = newU;
      const pid = oldU.split('/upload/')[1].replace(/^v\d+\//, '').replace(/\.[a-z]+$/i, '');
      const r = await cloudinary.uploader.destroy(pid, { invalidate: true });
      console.log('remplacee #' + (i + 1) + ' ; destroy ' + pid + ' -> ' + (r && r.result));
    }
    await query('UPDATE service_providers SET profile_images = ? WHERE id = 780507', [JSON.stringify(g)]);
    console.log('Apres : ' + g.length + ' photo(s)');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
"@
Write-Host ((Invoke-FlyNode $dbJs) -join "`n")
