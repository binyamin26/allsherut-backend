// Genere un lien magique FRAIS (7 jours) pour l'utilisateur 450302 avec le secret de la prod, et le verifie.
const { closePool } = require('../config/database');
const User = require('../models/User');
const { buildMagicUrl, verifyMagicToken } = require('../utils/magicLink');
(async () => {
  try {
    const url = buildMagicUrl(450302);
    const id = verifyMagicToken(url.split('/m/')[1]);
    const u = await User.findById(id);
    console.log('verif OK, user', id, u && u.role);
    console.log(url);
  } catch (e) { console.error('Erreur :', e.message); process.exitCode = 1; } finally { await closePool(); }
})();
