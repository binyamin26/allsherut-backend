// Génère le lien magique + le message de rappel « profil incomplet » d'un prestataire.
// LECTURE SEULE (rien n'est écrit en base, rien n'est envoyé). À lancer dans la VM Fly :
//   node scripts/magic-link.js <id_fiche_prestataire>
const pool = require('/app/config/database');
const db = pool.pool || pool;
const { buildMagicUrl, MAGIC_LINK_DAYS } = require('/app/utils/magicLink');

(async () => {
  const id = parseInt(process.argv[2], 10);
  if (!id) { console.error('Usage: node scripts/magic-link.js <id_fiche>'); process.exit(1); }
  const [[p]] = await db.query(
    `SELECT sp.id, sp.user_id, u.first_name, u.last_name, u.phone, u.email, u.role, u.is_active
     FROM service_providers sp JOIN users u ON u.id = sp.user_id WHERE sp.id = ?`, [id]);
  if (!p) { console.error('Fiche introuvable'); process.exit(1); }
  const url = buildMagicUrl(p.user_id);
  const name = p.first_name || '';
  console.log(`PRESTATAIRE: ${p.first_name} ${p.last_name} | tel ${p.phone} | ${p.email} | actif=${p.is_active} role=${p.role}`);
  console.log('\n----- HEBREU -----');
  console.log(`שלום ${name},\nהפרופיל שלך ב-AllSherut עדיין לא הושלם, ולכן הוא עדיין לא מוצג ללקוחות.\nלחיצה על הקישור תחבר אותך ישירות לאזור האישי שלך, בלי סיסמה, ושם תוכל להשלים את הפרטים החסרים:\n${url}\n\n⚠️ הקישור אישי, בתוקף ל-${MAGIC_LINK_DAYS} ימים בלבד. נא לא להעביר אותו לאחרים.\nתודה, צוות AllSherut`);
  console.log('\n----- FRANCAIS -----');
  console.log(`Bonjour ${name},\nVotre profil AllSherut n'est pas encore complet, il n'est donc pas encore visible des clients.\nEn cliquant sur ce lien, vous accédez directement à votre espace personnel, sans mot de passe, pour compléter les informations manquantes :\n${url}\n\n⚠️ Ce lien est personnel et valable ${MAGIC_LINK_DAYS} jours seulement. Merci de ne pas le transmettre.\nL'équipe AllSherut`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
