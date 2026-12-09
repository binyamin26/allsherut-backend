// LECTURE SEULE : exporte un lien magique (valable 7 jours) pour chaque fiche prestataire.
// Sert aux relances « profil incomplet » (agent/relance). Rien n'est écrit en base ni envoyé.
// Usage (dans la VM Fly) via marketing\outils\run-on-fly.ps1 :
//   powershell -ExecutionPolicy Bypass -File marketing\outils\run-on-fly.ps1 -Script backend\scripts\export-magic-links.js > agent\relance\magic-links.json
const pool = require('/app/config/database');
const db = pool.pool || pool;
const { buildMagicUrl, MAGIC_LINK_DAYS } = require('/app/utils/magicLink');

(async () => {
  const [rows] = await db.query(
    "SELECT sp.id, sp.user_id FROM service_providers sp JOIN users u ON u.id = sp.user_id WHERE u.role = 'provider' AND u.is_active = TRUE");
  const links = {};
  for (const r of rows) links[r.id] = buildMagicUrl(r.user_id);
  console.log(JSON.stringify({ generated: new Date().toISOString(), days: MAGIC_LINK_DAYS, links }));
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
