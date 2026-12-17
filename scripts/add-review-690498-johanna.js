/**
 * One-off: ajoute un VRAI avis (fourni par le client, sans e-mail) au prestataire 690498.
 * Criteres : tout 10 (note globale 10, moyenne des 4 criteres). Publie tout de suite, recalcule la note moyenne.
 * Aucun e-mail n'est envoye (ni au client, ni au prestataire).
 *   node scripts/add-review-690498-johanna.js --dry   # apercu
 *   node scripts/add-review-690498-johanna.js         # ecriture
 * Sur Fly : voir run-add-review-690498-on-fly.ps1
 */
const { query, closePool } = require('../config/database');

const PROVIDER_ID = 690498;
const isDryRun = process.argv.includes('--dry');
const REVIEWER_NAME = 'Johanna W';
const COMMENT = 'פניתי לנעמי נג\'אר כמה פעמים לאירועים משפחתיים, ואני ממליצה עליה במאה אחוז! הפיס מונטה שלה טעימות להפליא ותמיד עושות רושם גדול על האורחים. קרם הפטיסייר שלה מעודן במיוחד, ומרגישים את הטריות ואת האיכות של חומרי הגלם. נעמי גם מקצועית מאוד וממש קשובה ללקוחות שלה.';
const QUALITY = 10, PRICE = 10, AVAILABILITY = 10, PROFESSIONALISM = 10;
const RATING = Number(((QUALITY + PRICE + AVAILABILITY + PROFESSIONALISM) / 4).toFixed(2)); // = 10, meme calcul que le site

(async () => {
  try {
    const rows = await query(
      `SELECT sp.id, sp.title, sp.service_type, sp.verification_status, sp.average_rating, u.first_name, u.last_name
         FROM service_providers sp LEFT JOIN users u ON u.id = sp.user_id WHERE sp.id = ? LIMIT 1`,
      [PROVIDER_ID]
    );
    if (!rows.length) { console.error('Prestataire ' + PROVIDER_ID + ' introuvable'); process.exitCode = 1; return; }
    const p = rows[0];
    console.log('Cible :', JSON.stringify(p));

    const existing = await query(
      'SELECT id, reviewer_name, reviewer_email, rating, LEFT(comment, 60) AS c, created_at FROM reviews WHERE provider_id = ? ORDER BY created_at DESC',
      [PROVIDER_ID]
    );
    console.log('Avis existants (' + existing.length + ') :');
    existing.forEach(r => console.log('  #' + r.id + ' | ' + r.reviewer_name + ' | email="' + r.reviewer_email + '"' + ' | ' + r.rating + ' | ' + r.c));
    if (existing.some(r => r.reviewer_name === REVIEWER_NAME)) {
      console.log('Un avis de "' + REVIEWER_NAME + '" existe deja : rien a faire.'); return;
    }

    console.log('A ajouter : ' + REVIEWER_NAME + ' | ' + RATING + '/10 (qualite ' + QUALITY + ', prix ' + PRICE + ', disponibilite ' + AVAILABILITY + ', professionnalisme ' + PROFESSIONALISM + ') | service ' + p.service_type + '\n  "' + COMMENT + '"');
    if (isDryRun) { console.log('--dry : rien ecrit.'); return; }

    await query(
      `INSERT INTO reviews (provider_id, reviewer_email, reviewer_name, service_type,
         rating, quality_rating, price_rating, availability_rating, professionalism_rating,
         comment, is_verified, is_published, helpful_count, created_at)
       VALUES (?, '', ?, ?, ?, ?, ?, ?, ?, ?, TRUE, TRUE, 0, NOW())`,
      [PROVIDER_ID, REVIEWER_NAME, p.service_type, RATING, QUALITY, PRICE, AVAILABILITY, PROFESSIONALISM, COMMENT]
    );
    const [a] = await query(
      'SELECT AVG(rating) AS avg_rating, COUNT(*) AS n FROM reviews WHERE provider_id = ? AND is_verified = TRUE AND is_published = TRUE',
      [PROVIDER_ID]
    );
    const avg = Number(a.avg_rating).toFixed(1);
    await query('UPDATE service_providers SET average_rating = ? WHERE id = ?', [avg, PROVIDER_ID]);
    console.log('OK - avis publie. Note moyenne ' + avg + ' (' + a.n + ' avis).');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; }
  finally { await closePool(); }
})();
