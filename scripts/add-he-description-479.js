// Prestataire 479 : retire le telephone de la description et ajoute la version hebreu apres le francais. --dry = apercu.
const { query, closePool } = require('../config/database');
const isDry = process.argv.includes('--dry');
const HE = `השירות שלי כולל ציוד באיכות גבוהה 🎤🎧📢
הרבה אביזרים שהופכים את האירוע שלכם למיוחד כל כך 🥳
פלייליסט שאני מכין במיוחד בשבילכם 🎶🎵
הכול נעשה בהרבה לב ❤️ כדי שהאירוע שלכם יתנהל בדיוק כמו שחלמתם!`;
(async () => {
  try {
    const r = await query('SELECT description FROM service_providers WHERE id = ?', [479]);
    if (!r.length) throw new Error('prestataire 479 introuvable');
    const cur = r[0].description || '';
    if (cur.includes('השירות שלי כולל')) { console.log('Deja en hebreu, rien a faire.'); return; }
    const fr = cur.replace(/\s*0585211932\s*☎️?\s*/g, '').replace(/[ \t]+$/gm, '').trim();
    const next = `${fr}\n\n${HE}`;
    console.log('Nouvelle description :\n' + next);
    if (isDry) { console.log('--dry : rien ecrit.'); return; }
    await query('UPDATE service_providers SET description = ? WHERE id = ?', [next, 479]);
    console.log('OK ecrit.');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
