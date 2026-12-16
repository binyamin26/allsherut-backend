// Lecture seule : description du prestataire 479.
const { query, closePool } = require('../config/database');
(async () => {
  try {
    const r = await query('SELECT id, description FROM service_providers WHERE id = ?', [479]);
    console.log(JSON.stringify(r, null, 1));
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
