// Indira Esther Melloul : description bilingue (francais puis hebreu) sur ses 2 fiches (630499, 630500). --dry = apercu.
const { query, closePool } = require('../config/database');
const isDry = process.argv.includes('--dry');
const IDS = [630499, 630500];
const FR = `Je suis une nanny dynamique, mère de 2 grands enfants adultes et grand-mère.
Ancienne éducatrice spécialisée, j'ai été formatrice dans des écoles d'éducateurs spécialisés pendant 15 ans.
Psychothérapeute depuis 30 ans et danse-thérapeute depuis 40 ans.
J'ai été madrera en mouvement de jeunesse (DEJJ) très tôt !
Également coiffeuse.
Plusieurs casquettes, plusieurs compétences, toutes avec diplômes et expérience.`;
const HE = `אני בייביסיטר דינמית, אמא לשני ילדים בוגרים וסבתא.
בעברי מחנכת מיוחדת, ובמשך 15 שנה הדרכתי והכשרתי בבתי ספר להכשרת מחנכים מיוחדים.
פסיכותרפיסטית כבר 30 שנה ומטפלת בריקוד כבר 40 שנה.
הייתי מדריכה בתנועת נוער (DEJJ) כבר בגיל צעיר מאוד!
וגם מספרת.
כמה כובעים, כמה כישורים, וכולם עם תעודות וניסיון.`;
const TEXT = `${FR}\n\n${HE}`;
(async () => {
  try {
    for (const id of IDS) {
      const [cur] = await query('SELECT description FROM service_providers WHERE id = ?', [id]);
      if (!cur) { console.log('#' + id + ' introuvable'); continue; }
      console.log('#' + id + ' ancien texte : ' + JSON.stringify(cur.description));
      if (isDry) continue;
      await query('UPDATE service_providers SET description = ? WHERE id = ?', [TEXT, id]);
      console.log('#' + id + ' OK ecrit.');
    }
    console.log(isDry ? '--dry : rien ecrit.' : 'Nouveau texte :\n' + TEXT);
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
