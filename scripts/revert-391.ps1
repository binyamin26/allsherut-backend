# Prestataire 391 : retour au nom d origine (Abigail & Shira) + suppression des 4 prix ajoutes par erreur.
# Met a jour users.first_name/last_name ET service_details.
# Met a jour users.first_name/last_name ET service_details.service_first_name/service_last_name.
# Hebreu construit via String.fromCharCode : ce fichier est 100% ASCII (evite le mojibake).
#
# Lancer :  powershell -ExecutionPolicy Bypass -File .\set-name-391.ps1
#
$ErrorActionPreference = 'Stop'

$PROVIDER_ID = 391
$app = 'homesherut-backend'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path

$flyctl = Join-Path $env:USERPROFILE '.fly\bin\flyctl.exe'
if (-not (Test-Path $flyctl)) {
  $old = Join-Path $env:USERPROFILE '.fly\bin\flyctl.exe.old'
  if (Test-Path $old) { Copy-Item $old $flyctl -Force }
}
if (-not (Test-Path $flyctl)) { $c = Get-Command flyctl -ErrorAction SilentlyContinue; if ($c) { $flyctl = $c.Source } else { throw "flyctl introuvable." } }
$env:FLY_NO_UPDATE_CHECK = '1'

function Invoke-FlyNode([string]$jsText) {
  $tmp = Join-Path $dir '_fly-tmpname391.js'
  [IO.File]::WriteAllText($tmp, $jsText, (New-Object Text.ASCIIEncoding))
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($tmp))
  Remove-Item $tmp -ErrorAction SilentlyContinue
  $remote = "echo $b64 | base64 -d > /app/scripts/_fly-tmpname391.js && node /app/scripts/_fly-tmpname391.js"
  return (& $flyctl ssh console -a $app -C "sh -c '$remote'")
}

$rep = Read-Host "Ecrire en base pour le prestataire $PROVIDER_ID ? Tape OUI, ou Entree pour un apercu"
$DRY = ($rep -ne 'OUI')
if ($DRY) { Write-Host ">>> APERCU (rien ne sera modifie)" } else { Write-Host ">>> ECRITURE" }

$js = @"
const { query, closePool } = require('../config/database');
const PROVIDER_ID = $PROVIDER_ID;
const DRY = $($DRY.ToString().ToLower());

const cc = arr => arr.map(c => String.fromCharCode(c)).join('');
const FIRST = cc([0x05D0,0x05D1,0x05D2,0x05D9,0x05DC,0x26,0x05E9,0x05D9,0x05E8,0x05D4]);
const LAST  = '';

(async () => {
  try {
    const rows = await query('SELECT sp.id, sp.user_id, sp.service_details, u.first_name, u.last_name FROM service_providers sp JOIN users u ON u.id = sp.user_id WHERE sp.id = ? LIMIT 1', [PROVIDER_ID]);
    if (!rows[0]) { console.error('Prestataire ' + PROVIDER_ID + ' introuvable'); process.exitCode = 1; return; }
    const p = rows[0];
    let details = {};
    if (p.service_details) {
      try { details = typeof p.service_details === 'string' ? JSON.parse(p.service_details) : p.service_details; }
      catch (e) { details = {}; }
    }
    console.log('AVANT users =', JSON.stringify([p.first_name, p.last_name]), '| service_details =', JSON.stringify([details.service_first_name, details.service_last_name]));
    details.service_first_name = FIRST;
    details.service_last_name = LAST;
    console.log('APRES users =', JSON.stringify([FIRST, LAST]), '| service_details =', JSON.stringify([FIRST, LAST]));
    if (DRY) { console.log('--dry : rien ecrit.'); return; }
    await query('UPDATE users SET first_name = ?, last_name = ?, updated_at = NOW() WHERE id = ?', [FIRST, LAST, p.user_id]);
    await query('UPDATE service_providers SET service_details = ?, updated_at = NOW() WHERE id = ?', [JSON.stringify(details), PROVIDER_ID]);
    const pr = await query('SELECT id FROM provider_pricing WHERE provider_id = ?', [PROVIDER_ID]);
    console.log('Prix a supprimer : ' + pr.length);
    if (pr.length === 4) { await query('DELETE FROM provider_pricing WHERE provider_id = ?', [PROVIDER_ID]); console.log('Prix supprimes.'); } else { console.log('Attendu 4 prix : non supprimes.'); }
    console.log('OK - nom ecrit.');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; }
  finally { await closePool(); }
})();
"@

$out = Invoke-FlyNode $js
Write-Host ($out -join "`n")
