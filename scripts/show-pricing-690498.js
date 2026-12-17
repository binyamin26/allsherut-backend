// Lecture seule : titre, description et tarifs du prestataire 690498.
const { query, closePool } = require('../config/database');
(async () => {
  try {
    const p = await query('SELECT id, title, description FROM service_providers WHERE id = ?', [690498]);
    console.log(JSON.stringify(p, null, 1));
    const r = await query('SELECT id, service_name, price, is_title, sort_order FROM provider_pricing WHERE provider_id = ? ORDER BY sort_order, id', [690498]);
    console.log(JSON.stringify(r, null, 1));
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
