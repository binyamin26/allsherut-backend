// Prestataire 780503 (massage) : tarifs bilingues, au cabinet + en deplacement. --dry = apercu.
const { query, closePool } = require('../config/database');
const PROVIDER_ID = 780503;
const isDry = process.argv.includes('--dry');
const ROWS = [
  { name: 'Au cabinet / בקליניקה', price: '', title: 1 },
  { name: 'Massage thérapeutique, 50 min / עיסוי טיפולי, 50 דקות', price: '200 ₪' },
  { name: 'Massage aux pierres chaudes / עיסוי אבנים חמות', price: '230 ₪' },
  { name: 'Massage ayurvédique / עיסוי איורוודי', price: '250 ₪' },
  { name: 'En déplacement / בהגעה לבית הלקוח', price: '', title: 1 },
  { name: 'Supplément déplacement, en plus du tarif du massage / תוספת הגעה לבית הלקוח, בנוסף למחיר העיסוי', price: '+ 20 ₪' },
];
(async () => {
  try {
    const [p] = await query('SELECT id, service_type FROM service_providers WHERE id = ?', [PROVIDER_ID]);
    if (!p) throw new Error('prestataire introuvable');
    const ex = await query('SELECT id FROM provider_pricing WHERE provider_id = ?', [PROVIDER_ID]);
    if (ex.length) { console.log('Tarifs deja presents (' + ex.length + '), rien a faire.'); return; }
    ROWS.forEach((r, i) => console.log(`${i} ${r.title ? '[TITRE] ' : ''}${r.name} | ${r.price}`));
    if (isDry) { console.log('--dry : rien ecrit.'); return; }
    for (let i = 0; i < ROWS.length; i++) {
      const r = ROWS[i];
      await query('INSERT INTO provider_pricing (provider_id, service_name, price, is_title, sort_order) VALUES (?, ?, ?, ?, ?)', [PROVIDER_ID, r.name, r.price, r.title ? 1 : 0, i]);
    }
    console.log('OK ecrit (' + ROWS.length + ' lignes).');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
