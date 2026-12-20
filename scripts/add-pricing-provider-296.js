/**
 * One-off: ajoute 4 lignes de tarif (provider_pricing) au prestataire 296,
 * sans toucher aux lignes existantes.
 *   node scripts/add-pricing-provider-296.js --dry   # apercu
 *   node scripts/add-pricing-provider-296.js         # ecriture
 * Sur Fly : voir run-add-pricing-296-on-fly.ps1
 */
const { query, closePool } = require('../config/database');

const PROVIDER_ID = 296;
const isDryRun = process.argv.includes('--dry');
const NEW_LINES = [
  { name: 'עיצובים', price: '1200 ₪' },
  { name: 'רכבי כלה', price: '250 ₪' },
  { name: 'חדרי בלונים', price: '450 ₪' },
  { name: 'זרי כלה', price: '300 ₪' },
];

(async () => {
  try {
    const rows = await query(
      `SELECT sp.id, sp.title, sp.service_type, sp.verification_status, u.first_name, u.last_name
         FROM service_providers sp LEFT JOIN users u ON u.id = sp.user_id WHERE sp.id = ? LIMIT 1`,
      [PROVIDER_ID]
    );
    if (!rows.length) { console.error('Prestataire ' + PROVIDER_ID + ' introuvable'); process.exitCode = 1; return; }
    console.log('Cible :', JSON.stringify(rows[0]));

    const existing = await query(
      'SELECT service_name, price, is_title, sort_order FROM provider_pricing WHERE provider_id = ? ORDER BY sort_order',
      [PROVIDER_ID]
    );
    console.log('Lignes existantes (' + existing.length + ') :');
    existing.forEach(r => console.log(r.is_title ? '  -- ' + r.service_name + ' --' : '   ' + r.service_name + ' = ' + r.price));

    const next = existing.length ? Math.max(...existing.map(r => r.sort_order)) + 1 : 0;
    NEW_LINES.forEach((l, i) => console.log('A ajouter : ' + l.name + ' = ' + l.price + ' (sort_order ' + (next + i) + ')'));
    if (isDryRun) { console.log('--dry : rien ecrit.'); return; }

    for (let i = 0; i < NEW_LINES.length; i++) {
      await query(
        'INSERT INTO provider_pricing (provider_id, service_name, price, is_title, sort_order) VALUES (?, ?, ?, 0, ?)',
        [PROVIDER_ID, NEW_LINES[i].name, NEW_LINES[i].price, next + i]
      );
    }
    const [n] = await query('SELECT COUNT(*) AS n FROM provider_pricing WHERE provider_id = ?', [PROVIDER_ID]);
    console.log('OK - ' + n.n + ' ligne(s) au total.');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; }
  finally { await closePool(); }
})();
