// Prestataire 690498 : tarifs bilingues "francais / hebreu". --dry = apercu.
const { query, closePool } = require('../config/database');
const PROVIDER_ID = 690498;
const isDry = process.argv.includes('--dry');
const ROWS = [
  { id: 360059, name: 'croquembouche / קרוקמבוש' },
  { id: 360060, name: 'Pièce montée / פיס מונטה', price: 'A partir de 210 Sh / החל מ-210 ₪' },
  { id: 450135, name: 'Livraison dans tout Jérusalem / משלוח בכל ירושלים' },
];
(async () => {
  try {
    for (const r of ROWS) {
      const [cur] = await query('SELECT service_name, price FROM provider_pricing WHERE id = ? AND provider_id = ?', [r.id, PROVIDER_ID]);
      if (!cur) { console.log(`#${r.id} introuvable, ignore`); continue; }
      if (cur.service_name.includes(' / ')) { console.log(`#${r.id} deja bilingue, ignore`); continue; }
      const price = r.price || cur.price;
      console.log(`#${r.id}\n  nom  : ${cur.service_name} -> ${r.name}\n  prix : ${cur.price} -> ${price}`);
      if (!isDry) await query('UPDATE provider_pricing SET service_name = ?, price = ? WHERE id = ? AND provider_id = ?', [r.name, price, r.id, PROVIDER_ID]);
    }
    console.log(isDry ? '--dry : rien ecrit.' : 'OK ecrit.');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
