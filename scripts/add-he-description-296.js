// Prestataire 296 : ajoute la version hebreu apres la description francaise. --dry = apercu.
const { query, closePool } = require('../config/database');
const isDry = process.argv.includes('--dry');
const HE = `מאוהבת בבלונים, ומשקיעה את כל הלב והיצירתיות בכל עיצוב.
קשובה לרצונות שלכם, ויוצרת עיצובים בהתאמה אישית שיפארו את האירועים שלכם ויגרמו לעיניים של קטנים וגדולים לנצנץ!`;
(async () => {
  try {
    const r = await query('SELECT description FROM service_providers WHERE id = ?', [296]);
    if (!r.length) throw new Error('prestataire 296 introuvable');
    const cur = r[0].description || '';
    if (cur.includes('מאוהבת בבלונים')) { console.log('Deja en hebreu, rien a faire.'); return; }
    const next = `${cur.trim()}\n\n${HE}`;
    console.log('Nouvelle description :\n' + next);
    if (isDry) { console.log('--dry : rien ecrit.'); return; }
    await query('UPDATE service_providers SET description = ? WHERE id = ?', [next, 296]);
    console.log('OK ecrit.');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
