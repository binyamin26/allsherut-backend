const { query } = require('../config/database');

// Compte rendu par lead : constantes et préparation de la table, partagées entre
// routes/contactClicks.js (prestataire) et routes/adminStats.js (vue admin).

const OUTCOMES = ['closed', 'not_closed', 'no_contact'];
const OVERDUE_HOURS = 48; // un lead sans compte rendu après 48 h est « en retard »
// Remise à zéro : les leads reçus AVANT cette date (heure d'Israël) ne sont pas à renseigner
// (ils restent visibles dans l'historique, sans question, et ne comptent ni en attente ni en retard).
const REPORT_START = '2026-11-29 00:00:00';

// Colonnes ajoutées automatiquement au premier appel (idempotent, pas de migration manuelle).
let outcomeColumnsReady = null;
const ensureOutcomeColumns = () => {
  if (!outcomeColumnsReady) {
    outcomeColumnsReady = (async () => {
      const cols = await query(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contact_clicks'"
      );
      const have = new Set(cols.map(c => c.COLUMN_NAME || c.column_name));
      if (!have.has('outcome')) await query('ALTER TABLE contact_clicks ADD COLUMN outcome VARCHAR(20) NULL');
      if (!have.has('outcome_note')) await query('ALTER TABLE contact_clicks ADD COLUMN outcome_note VARCHAR(500) NULL');
      // Montant de la prestation (₪), renseigné par le prestataire quand l'affaire est conclue
      if (!have.has('deal_amount')) await query('ALTER TABLE contact_clicks ADD COLUMN deal_amount DECIMAL(10,2) NULL');
      if (!have.has('outcome_at')) await query('ALTER TABLE contact_clicks ADD COLUMN outcome_at TIMESTAMP NULL');
      // Raison notée par l'admin après avoir rappelé le client (leads non conclus / sans échange)
      if (!have.has('admin_reason')) await query('ALTER TABLE contact_clicks ADD COLUMN admin_reason VARCHAR(500) NULL');
      if (!have.has('admin_reason_at')) await query('ALTER TABLE contact_clicks ADD COLUMN admin_reason_at TIMESTAMP NULL');
    })().catch(err => { outcomeColumnsReady = null; throw err; });
  }
  return outcomeColumnsReady;
};

module.exports = { OUTCOMES, OVERDUE_HOURS, REPORT_START, ensureOutcomeColumns };
