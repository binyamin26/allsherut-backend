// Met users.no_whatsapp = 1 pour Indira Esther Melloul et Laura Benzimra (le bouton WhatsApp disparait de leurs fiches). --dry = apercu.
const { query, closePool } = require('../config/database');
const isDry = process.argv.includes('--dry');
const TARGETS = [
  { label: 'Indira Esther Melloul', first: /indira/i, last: /mel+ou?l/i },
  { label: 'Laura Benzimra', first: /laura/i, last: /benzimra/i },
];
(async () => {
  try {
    for (const t of TARGETS) {
      const users = await query('SELECT id, first_name, last_name, email, phone, whatsapp_phone, no_whatsapp FROM users');
      const m = users.filter(u => t.first.test(u.first_name || '') && t.last.test(u.last_name || ''));
      console.log(t.label + ' : ' + m.length + ' correspondance(s)');
      if (m.length !== 1) { console.log('  -> rien modifie'); continue; }
      const u = m[0];
      const provs = await query('SELECT id, service_type FROM service_providers WHERE user_id = ?', [u.id]);
      console.log('  user ' + u.id + ' | ' + u.email + ' | phone=' + u.phone + ' | whatsapp_phone=' + u.whatsapp_phone + ' | no_whatsapp=' + u.no_whatsapp + ' | fiches ' + provs.map(p => p.id + ':' + p.service_type).join(','));
      if (isDry) continue;
      await query('UPDATE users SET no_whatsapp = 1, updated_at = NOW() WHERE id = ?', [u.id]);
      const [a] = await query('SELECT no_whatsapp FROM users WHERE id = ?', [u.id]);
      console.log('  OK no_whatsapp = ' + a.no_whatsapp);
    }
    if (isDry) console.log('--dry : rien ecrit.');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
