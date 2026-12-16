// Lecture seule : pourquoi le lien magique de l'utilisateur 450302 est refuse ? (role, statut)
const { query, closePool } = require('../config/database');
(async () => {
  try {
    const u = await query('SELECT id, email, role, is_active, phone FROM users WHERE id = ?', [450302]);
    console.log('user :', JSON.stringify(u));
    const p = await query('SELECT id, service_type, is_active, verification_status FROM service_providers WHERE user_id = ?', [450302]);
    console.log('fiches :', JSON.stringify(p));
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
