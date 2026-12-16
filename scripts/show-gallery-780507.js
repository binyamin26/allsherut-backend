// Lecture seule : nom du compte + URLs de la galerie du prestataire 780507.
const { query, closePool } = require('../config/database');
(async () => {
  try {
    const r = await query('SELECT sp.id, sp.profile_image, sp.profile_images, u.first_name, u.last_name, u.phone FROM service_providers sp JOIN users u ON u.id = sp.user_id WHERE sp.id = ?', [780507]);
    const p = r[0]; if (!p) return console.log('Introuvable');
    console.log(p.first_name, p.last_name, p.phone);
    console.log('PROFIL', p.profile_image);
    let g = p.profile_images; try { g = typeof g === 'string' ? JSON.parse(g) : g; } catch {}
    (g || []).forEach((u, i) => console.log(i + 1, typeof u === 'string' ? u : JSON.stringify(u)));
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
