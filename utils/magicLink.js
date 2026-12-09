// Lien magique : lien personnel qui connecte un prestataire directement à son dashboard
// (rappels « profil incomplet » par mail / WhatsApp). JWT signé, valable MAGIC_LINK_DAYS jours.
const jwt = require('jsonwebtoken');
const config = require('../config/config');

const MAGIC_LINK_DAYS = 7;
const PURPOSE = 'magic-link';

const createMagicToken = (userId) =>
  jwt.sign({ userId, purpose: PURPOSE }, config.jwt.secret, { expiresIn: `${MAGIC_LINK_DAYS}d` });

// Retourne l'id utilisateur, ou lève une erreur (expiré / invalide / mauvais type de token)
const verifyMagicToken = (token) => {
  const decoded = jwt.verify(token, config.jwt.secret);
  if (decoded.purpose !== PURPOSE || !decoded.userId) throw new Error('not a magic link token');
  return decoded.userId;
};

const buildMagicUrl = (userId, base = 'https://allsherut.com') => `${base}/m/${createMagicToken(userId)}`;

module.exports = { MAGIC_LINK_DAYS, createMagicToken, verifyMagicToken, buildMagicUrl };
