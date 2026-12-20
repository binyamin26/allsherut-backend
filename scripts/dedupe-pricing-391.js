/** Supprime les doublons de provider_pricing du prestataire 391 (lignes sort_order >= 4, ajoutees 2 fois par erreur). */
const { query, closePool } = require('../config/database');
const PROVIDER_ID = 391;
const isDryRun = process.argv.includes('--dry');
(async () => {
  try {
    const rows = await query('SELECT id, service_name, price, sort_order FROM provider_pricing WHERE provider_id = ? ORDER BY sort_order', [PROVIDER_ID]);
    console.log('Avant : ' + rows.length + ' lignes');
    const dup = rows.filter(r => r.sort_order >= 4);
    dup.forEach(r => console.log('  a supprimer : id ' + r.id + ' sort_order ' + r.sort_order));
    if (rows.length !== 8) { console.log('Attendu 8 lignes : abandon.'); return; }
    if (isDryRun) { console.log('--dry : rien ecrit.'); return; }
    for (const r of dup) await query('DELETE FROM provider_pricing WHERE id = ? AND provider_id = ?', [r.id, PROVIDER_ID]);
    const [n] = await query('SELECT COUNT(*) AS n FROM provider_pricing WHERE provider_id = ?', [PROVIDER_ID]);
    console.log('OK - ' + n.n + ' ligne(s) restantes.');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; }
  finally { await closePool(); }
})();
