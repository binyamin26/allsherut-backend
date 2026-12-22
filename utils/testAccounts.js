// Comptes de TEST : toute adresse e-mail contenant « binou » ou « test » (ex. binou.ben26+test1@gmail.com).
// Ces comptes sont exclus des statistiques admin et ne déclenchent aucun e-mail d'alerte à l'admin.
// Rien n'est supprimé : les données restent en base, elles ne sont simplement pas comptées.
const TEST_EMAIL_RE = /binou|test/i;

const isTestEmail = (email) => TEST_EMAIL_RE.test(String(email || ''));

// Fragments SQL (alias = alias de la table users dans la requête)
const testUserSql = (a = 'u') => `(${a}.email LIKE '%binou%' OR ${a}.email LIKE '%test%')`;
const notTestUserSql = (a = 'u') => `(${a}.email IS NULL OR NOT ${testUserSql(a)})`;
// Pour contact_clicks (alias cc) : exclut les clics reçus par un prestataire dont le compte est un test
const notTestClickSql = (a = 'cc') =>
  `(${a}.provider_id IS NULL OR ${a}.provider_id NOT IN (SELECT tsp.id FROM service_providers tsp JOIN users tu ON tu.id = tsp.user_id WHERE ${testUserSql('tu')}))`;

module.exports = { isTestEmail, testUserSql, notTestUserSql, notTestClickSql };
