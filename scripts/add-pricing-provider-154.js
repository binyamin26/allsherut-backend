/**
 * One-off: ajoute 2 lignes de prix (nettoyage apres renovation 4 et 6 pieces) au prestataire 154,
 * sans toucher aux lignes existantes. Saute toute ligne dont le nom existe deja.
 *   node scripts/add-pricing-provider-154.js --dry   # apercu
 *   node scripts/add-pricing-provider-154.js         # ecriture
 * Sur Fly : voir run-add-pricing-154-on-fly.ps1
 */
const { query, closePool } = require('../config/database');

const PROVIDER_ID = 154;
const isDryRun = process.argv.includes('--dry');
const NEW_LINES = [
  { name: 'ניקיון דירת 4 חדרים לאחר שיפוץ לא כולל פוליש', price: '3000-3500 ₪', isTitle: 0 },
  { name: 'ניקיון דירת 6 חדרים לאחר שיפוץ לא כולל פוליש', price: '4000-5500 ₪', isTitle: 0 },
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

    const norm = s => String(s).trim().toLowerCase();
    const byName = new Map(existing.map(r => [norm(r.service_name), r]));
    let next = existing.length ? Math.max(...existing.map(r => r.sort_order)) + 1 : 0;
    const toAdd = [];
    for (const l of NEW_LINES) {
      const ex = byName.get(norm(l.name));
      if (ex) {
        if (!l.isTitle && ex.price !== l.price) {
          console.log((isDryRun ? 'A mettre a jour : ' : 'Mise a jour : ') + l.name + ' : "' + ex.price + '" -> "' + l.price + '"');
          if (!isDryRun) await query('UPDATE provider_pricing SET price = ? WHERE provider_id = ? AND service_name = ?', [l.price, PROVIDER_ID, ex.service_name]);
        } else console.log('Deja present, saute : ' + l.name);
        continue;
      }
      toAdd.push({ ...l, sort: next++ });
    }
    toAdd.forEach(l => console.log('A ajouter : ' + (l.isTitle ? '-- ' + l.name + ' --' : l.name + ' = ' + l.price) + ' (sort_order ' + l.sort + ')'));
    if (!toAdd.length) { console.log('Rien a ajouter.'); return; }
    if (isDryRun) { console.log('--dry : rien ecrit.'); return; }

    for (const l of toAdd) {
      await query(
        'INSERT INTO provider_pricing (provider_id, service_name, price, is_title, sort_order) VALUES (?, ?, ?, ?, ?)',
        [PROVIDER_ID, l.name, l.price, l.isTitle, l.sort]
      );
    }
    const [n] = await query('SELECT COUNT(*) AS n FROM provider_pricing WHERE provider_id = ?', [PROVIDER_ID]);
    console.log('OK - ' + n.n + ' ligne(s) au total.');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; }
  finally { await closePool(); }
})();
