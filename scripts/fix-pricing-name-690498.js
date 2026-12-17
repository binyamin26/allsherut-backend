// Prestataire 690498 : ligne 360060 "Pièce montée / פיס מונטה" -> "Pièce montée / קרוקמבוש". --dry = apercu.
const { query, closePool } = require('../config/database');
const isDry = process.argv.includes('--dry');
(async () => {
  try {
    const [cur] = await query('SELECT service_name FROM provider_pricing WHERE id = 360060 AND provider_id = 690498');
    if (!cur) throw new Error('ligne introuvable');
    const next = cur.service_name.replace('פיס מונטה', 'קרוקמבוש');
    console.log(cur.service_name + ' -> ' + next);
    if (isDry || next === cur.service_name) { console.log('rien ecrit.'); return; }
    await query('UPDATE provider_pricing SET service_name = ? WHERE id = 360060 AND provider_id = 690498', [next]);
    console.log('OK ecrit.');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
