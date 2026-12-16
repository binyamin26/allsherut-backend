// LECTURE SEULE : affiche, pour toutes les fiches d'un compte, ce qui est réellement en base
// (expérience, langues, description, photos, tarifs) et le % de complétude selon les critères du dashboard.
// Aucune écriture. Usage (depuis la racine du projet), l'id du compte est le user_id :
//   powershell -ExecutionPolicy Bypass -File marketing/outils/run-on-fly.ps1 -Script backend/scripts/check-user-fiches.js
// Le user_id est fixé ci-dessous (190 = בלונעים).
const { query, closePool } = require('/app/config/database');

const USER_ID = 190;
const GALLERY_OPTIONAL = ['babysitting', 'property_management', 'doula', 'tutoring', 'art_therapy', 'eldercare', 'kinesiology', 'accountant', 'osteopath', 'acupuncture', 'massage'];
const PRICING_NOT_REQUIRED = ['contractor', 'waterproofing', 'aluminum', 'glass_works', 'metalwork', 'carpentry', 'gardening', 'doula'];
const arr = (v) => { if (!v) return []; if (Array.isArray(v)) return v; try { const p = JSON.parse(v); return Array.isArray(p) ? p : []; } catch { return []; } };
const obj = (v) => { if (!v) return {}; if (typeof v === 'object') return v; try { const p = JSON.parse(v); return p && typeof p === 'object' ? p : {}; } catch { return {}; } };

(async () => {
  try {
    const rows = await query(
      `SELECT sp.id, sp.service_type, sp.is_active, sp.verification_status, sp.profile_image, sp.profile_images,
              sp.service_details, sp.experience_years,
              (SELECT COUNT(*) FROM provider_pricing pp WHERE pp.provider_id = sp.id AND pp.is_title = 0) AS n_prices,
              (SELECT COUNT(*) FROM provider_pricing pp WHERE pp.provider_id = sp.id AND pp.is_title = 1) AS n_price_titles
         FROM service_providers sp WHERE sp.user_id = ? ORDER BY sp.id`, [USER_ID]);
    const out = rows.map((p) => {
      const d = obj(p.service_details);
      const flags = {
        photo: !!p.profile_image,
        gallery: GALLERY_OPTIONAL.includes(p.service_type) || arr(p.profile_images).length > 0,
        experience_dashboard: Number(d.experience_years) > 0, // ce que le dashboard lit (service_details.experience_years)
        experience_any_source: Number(d.experience_years) > 0 || Number(d.experience) > 0 || Number(p.experience_years) > 0,
        description: !!(d.description || '').trim(),
        languages: arr(d.languages).length > 0,
        pricing: Number(p.n_prices) > 0,
      };
      const crit = ['photo', 'gallery', 'experience_dashboard', 'description', 'languages'].concat(PRICING_NOT_REQUIRED.includes(p.service_type) ? [] : ['pricing']);
      const pct = Math.round((crit.filter((k) => flags[k]).length / crit.length) * 100);
      return {
        fiche_id: p.id, service: p.service_type, actif: p.is_active, statut: p.verification_status,
        colonne_experience_years: p.experience_years,
        details_experience_years: d.experience_years ?? null,
        details_experience: d.experience ?? null,
        details_languages: arr(d.languages),
        details_description_len: (d.description || '').trim().length,
        n_photos_galerie: arr(p.profile_images).length,
        n_tarifs: Number(p.n_prices), n_titres_tarifs: Number(p.n_price_titles),
        criteres: flags, pourcentage_dashboard_theorique: pct,
      };
    });
    // Détail des lignes de tarifs (contenu + dates), pour savoir quand elles ont été saisies.
    const prices = await query(
      `SELECT pp.provider_id, pp.service_name, pp.price, pp.is_title, pp.created_at, pp.updated_at
         FROM provider_pricing pp JOIN service_providers sp ON sp.id = pp.provider_id
        WHERE sp.user_id = ? ORDER BY pp.provider_id, pp.sort_order, pp.id`, [USER_ID]);
    out.push({ lignes_tarifs: prices });
    console.log('===JSON_START===');
    console.log(JSON.stringify(out, null, 1));
    console.log('===JSON_END===');
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; }
  finally { await closePool(); }
})();
