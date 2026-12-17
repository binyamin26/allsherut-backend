// Lecture seule : prestataires 7805xx + massage, avec leurs tarifs.
const { query, closePool } = require('../config/database');
(async () => {
  try {
    const p = await query(`SELECT sp.id, sp.service_type, sp.title, u.first_name, u.last_name FROM service_providers sp LEFT JOIN users u ON u.id = sp.user_id WHERE (sp.id BETWEEN 780490 AND 780509) OR sp.service_type LIKE '%massage%' ORDER BY sp.id`);
    console.log(JSON.stringify(p));
    const r = await query('SELECT provider_id, id, service_name, price, is_title, sort_order FROM provider_pricing WHERE provider_id BETWEEN 780490 AND 780509 ORDER BY provider_id, sort_order');
    console.log(JSON.stringify(r));
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
