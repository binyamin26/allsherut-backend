// Règle « un numéro = un compte » à l'inscription prestataire.
// Un numéro déjà connu + le mot de passe de ce compte => le service s'ajoute à ce compte.

// Les 9 derniers chiffres : 0541234567, 054-123-4567 et +972541234567 sont le même numéro
const phoneKey = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : '';
};

const samePhone = (a, b) => !!phoneKey(a) && phoneKey(a) === phoneKey(b);

// david@gmail.com -> da•••@gmail.com
const maskEmail = (email) => {
  const [local = '', domain = ''] = String(email || '').split('@');
  return `${local.slice(0, 2)}•••@${domain}`;
};

/**
 * Cherche le compte prestataire auquel rattacher une inscription faite avec un e-mail inconnu.
 * Retourne :
 *   { status: 'none' }                      numéro inconnu : inscription normale
 *   { status: 'wrong_password', emailHint } numéro connu, mot de passe différent
 *   { status: 'match', user }               numéro connu et bon mot de passe
 */
const findAccountByPhone = async ({ query, compare }, phone, password) => {
  const key = phoneKey(phone);
  if (!key) return { status: 'none' };

  const accounts = await query(
    `SELECT id, email, password, first_name, last_name FROM users
     WHERE role = 'provider' AND is_active = TRUE
       AND RIGHT(REPLACE(REPLACE(REPLACE(phone, '-', ''), ' ', ''), '+', ''), 9) = ?
     ORDER BY id`,
    [key]
  );
  if (!accounts.length) return { status: 'none' };

  // Les doublons créés avant cette règle : on prend le premier compte dont le mot de passe correspond
  for (const account of accounts) {
    if (await compare(password, account.password)) return { status: 'match', user: account };
  }
  return { status: 'wrong_password', emailHint: maskEmail(accounts[0].email) };
};

module.exports = { findAccountByPhone, samePhone, phoneKey, maskEmail };
