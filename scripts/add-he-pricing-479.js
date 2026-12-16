// Prestataire 479 : ajoute l'hebreu a cote du francais (nom + prix) pour les 4 lignes de tarif. --dry = apercu.
const { query, closePool } = require('../config/database');
const PROVIDER_ID = 479;
const isDry = process.argv.includes('--dry');
const ROWS = [
  { id: 450137, nameHe: 'בת מצווה (4 שעות + ציוד הגברה + אביזרים + כניסה)', priceHe: 'החל מ-2600 ₪' },
  { id: 450138, nameHe: 'אירוע ללא ציוד', priceHe: 'החל מ-1800 ₪' },
  { id: 450139, nameHe: 'חינה / ברית מילה / אירוסין (3 שעות)', priceHe: 'החל מ-2400 ₪' },
  { id: 450140, nameHe: 'יום הולדת / קומזיץ', priceHe: 'החל מ-2300 ₪' },
];
(async () => {
  try {
    const ex = await query('SELECT id, service_name, price FROM provider_pricing WHERE provider_id = ? ORDER BY sort_order, id', [PROVIDER_ID]);
    for (const r of ROWS) {
      const cur = ex.find(x => x.id === r.id);
      if (!cur) { console.log(`#${r.id} introuvable, ignore`); continue; }
      if (cur.service_name.includes(r.nameHe)) { console.log(`#${r.id} deja en hebreu, ignore`); continue; }
      const name = `${cur.service_name} / ${r.nameHe}`;
      const price = `${cur.price} / ${r.priceHe}`;
      console.log(`#${r.id}\n  nom  : ${name}\n  prix : ${price}`);
      if (!isDry) await query('UPDATE provider_pricing SET service_name = ?, price = ? WHERE id = ? AND provider_id = ?', [name, price, r.id, PROVIDER_ID]);
    }
    if (isDry) console.log('--dry : rien ecrit.');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
