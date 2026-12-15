// LECTURE SEULE : exporte, pour chaque fiche prestataire active (verifiee ou en attente),
// toutes les donnees utiles au CRM d'appels (agent/crm). Aucune ecriture en base.
// Sortie : JSON encode en base64 entre ===B64_START=== / ===B64_END===.
const { query, closePool } = require('/app/config/database');
const { PRICING_NOT_REQUIRED_SERVICES, realDescriptionLength } = require('/app/utils/profileCompleteness');

// Aligne sur utils/profileCompleteness.js (GALLERY_OPTIONAL_SERVICES)
const GALLERY_OPTIONAL = ['babysitting', 'property_management', 'doula', 'tutoring', 'art_therapy', 'eldercare', 'kinesiology', 'accountant', 'osteopath', 'acupuncture', 'massage'];
const arr = (v) => { if (!v) return []; if (Array.isArray(v)) return v; try { const p = JSON.parse(v); return Array.isArray(p) ? p : []; } catch { return []; } };
const obj = (v) => { if (!v) return {}; if (typeof v === 'object') return v; try { const p = JSON.parse(v); return p && typeof p === 'object' ? p : {}; } catch { return {}; } };

(async () => {
  try {
    const rows = await query(
      `SELECT sp.id, sp.user_id, sp.service_type, sp.profile_image, sp.profile_images, sp.service_details,
              sp.experience_years, sp.verification_status, sp.location_city, sp.created_at,
              u.first_name, u.last_name, u.phone, u.whatsapp_phone, u.email,
              (SELECT COUNT(*) FROM provider_pricing pp WHERE pp.provider_id = sp.id AND pp.is_title = 0) AS n_prices,
              (SELECT COUNT(*) FROM reviews r WHERE r.provider_id = sp.id AND r.is_published = 1) AS n_reviews
         FROM service_providers sp JOIN users u ON u.id = sp.user_id
        WHERE sp.verification_status IN ('verified','pending') AND sp.is_active = 1 AND u.is_active = 1
        ORDER BY sp.id`);
    const out = rows.map((p) => {
      const d = obj(p.service_details);
      const exp = Math.max(Number(d.experience_years) || 0, Number(d.experience) || 0, Number(p.experience_years) || 0);
      return {
        id: p.id, user_id: p.user_id,
        nom: `${p.first_name || ''} ${p.last_name || ''}`.trim(),
        tel: p.phone || '', whatsapp: p.whatsapp_phone || '', email: p.email || '',
        ville: p.location_city || d.city || '',
        service: p.service_type, statut: p.verification_status,
        cree: p.created_at ? new Date(p.created_at).toISOString().slice(0, 10) : '',
        photo: p.profile_image || '',
        n_galerie: arr(p.profile_images).length,
        experience: exp,
        description: realDescriptionLength(d.description), // 0 si vide ou placeholder auto "ספק <cle> מקצועי"
        n_langues: arr(d.languages).length,
        n_prix: Number(p.n_prices) || 0,
        n_avis: Number(p.n_reviews) || 0,
        galerie_requise: !GALLERY_OPTIONAL.includes(p.service_type),
        prix_requis: !PRICING_NOT_REQUIRED_SERVICES.includes(p.service_type),
      };
    });
    const b64 = Buffer.from(JSON.stringify({ date: new Date().toISOString(), rows: out }), 'utf8').toString('base64');
    console.log('===B64_START===');
    for (let i = 0; i < b64.length; i += 200) console.log(b64.slice(i, i + 200));
    console.log('===B64_END===');
    console.log('NB=' + out.length);
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; }
  finally { await closePool(); }
})();
