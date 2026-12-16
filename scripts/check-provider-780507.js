// Lecture seule : que manque-t-il au prestataire 780507 ?
const { query, closePool } = require('../config/database');
const pc = require('../utils/profileCompleteness');
const ID = 780507;
const arr = v => { try { const a = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(a) ? a : []; } catch { return []; } };
const obj = v => { try { return typeof v === 'string' ? JSON.parse(v) : (v || {}); } catch { return {}; } };
(async () => {
  try {
    const [p] = await query('SELECT * FROM service_providers WHERE id = ?', [ID]);
    if (!p) { console.log('Introuvable'); return; }
    const d = obj(p.service_details);
    const [pr] = await query('SELECT COUNT(*) n FROM provider_pricing WHERE provider_id = ? AND is_title = 0', [ID]);
    const [rv] = await query('SELECT COUNT(*) n FROM reviews WHERE provider_id = ?', [ID]).catch(() => [{ n: '?' }]);
    console.log({
      service_type: p.service_type, verification_status: p.verification_status, is_active: p.is_active,
      photo: !!p.profile_image, galerie: arr(p.profile_images).length,
      experience: d.experience_years || d.experience || p.experience_years || 0,
      description_reelle: pc.realDescriptionLength(d.description) + ' car.',
      langues: arr(d.languages).length, tarifs: pr.n, tarifs_requis: pc.isPricingRequired(p.service_type), avis: rv.n,
    });
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
