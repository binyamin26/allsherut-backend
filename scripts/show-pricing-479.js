// Lecture seule : affiche les lignes provider_pricing du prestataire 479.
const { query, closePool } = require('../config/database');
(async () => {
  try {
    const rows = await query('SELECT id, service_name, price, is_title, sort_order, created_at FROM provider_pricing WHERE provider_id = ? ORDER BY sort_order, id', [479]);
    if (rows.length === 0) console.log('Aucune ligne.');
    rows.forEach(r => console.log(`#${r.id} [${r.is_title ? 'TITRE' : 'ligne'}] ${r.service_name} = ${r.price}  (ordre ${r.sort_order}, cree ${new Date(r.created_at).toISOString()})`));
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
