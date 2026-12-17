/**
 * One-off: fully delete listing (service_providers.id) 91 and everything attached
 * (reviews, pricing, gallery + Cloudinary images, ...). If it is the owner's LAST
 * listing the user account is deleted too, and trial_history is purged as well
 * (so the person can register again later in another category).
 *
 * Uses utils/purgeProvider.js (same code as the admin "reject" link).
 *
 * Usage (inside the Fly container, from /app):
 *   node scripts/purge-provider-91.js         # preview only
 *   node scripts/purge-provider-91.js --yes   # apply
 */
const { query, closePool } = require('../config/database');
const { purgeProviderService } = require('../utils/purgeProvider');

const PROVIDER_ID = 91;
const apply = process.argv.includes('--yes');

(async () => {
  try {
    const rows = await query(
      `SELECT sp.id, sp.title, sp.service_type, sp.verification_status, sp.is_active, sp.user_id,
              u.first_name, u.last_name, u.email, u.phone
         FROM service_providers sp LEFT JOIN users u ON u.id = sp.user_id
        WHERE sp.id = ? LIMIT 1`, [PROVIDER_ID]);
    if (!rows[0]) { console.log('Prestataire ' + PROVIDER_ID + ' introuvable (deja supprime ?).'); return; }
    const p = rows[0];
    const others = await query('SELECT id, service_type FROM service_providers WHERE user_id = ? AND id <> ?', [p.user_id, PROVIDER_ID]);
    const reviews = await query('SELECT COUNT(*) c FROM reviews WHERE provider_id = ?', [PROVIDER_ID]).catch(() => [{ c: '?' }]);

    console.log('Prestataire cible :');
    console.log('  id = ' + p.id + '   service_type = ' + p.service_type + '   statut = ' + p.verification_status);
    console.log('  titre  = ' + p.title);
    console.log('  compte = user ' + p.user_id + '  ' + p.first_name + ' ' + p.last_name + ' <' + p.email + '>  ' + p.phone);
    console.log('  avis   = ' + reviews[0].c);
    console.log('  autres fiches du meme compte : ' + (others.length ? others.map(o => '#' + o.id + ' (' + o.service_type + ')').join(', ') : 'aucune'));
    console.log(others.length
      ? '  => seule cette fiche sera supprimee, le compte est conserve.'
      : '  => derniere fiche : le COMPTE utilisateur sera supprime aussi (+ trial_history).');
    console.log('');

    if (!apply) { console.log('Apercu uniquement - rien n\'a ete supprime (relancer avec --yes).'); return; }

    const r = await purgeProviderService(PROVIDER_ID, { deleteAccountIfLast: true, keepTrial: false });
    console.log('SUPPRIME :', JSON.stringify({ found: r.found, accountDeleted: r.accountDeleted, serviceType: r.serviceType }));
    console.log(r.log.join('\n'));
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; }
  finally { await closePool(); }
})();
