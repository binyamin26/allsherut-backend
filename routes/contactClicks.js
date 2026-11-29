const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const jwt = require('jsonwebtoken');

const authenticateToken = (req, res, next) => {
  const token = (req.headers['authorization'] || '').split(' ')[1];
  if (!token) return res.status(401).json({ success: false, message: 'נדרש אימות' });
  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ success: false, message: 'טוקן לא תקין' });
    req.user = user;
    next();
  });
};

// ── Compte rendu par lead (outcome) ─────────────────────────────────────────────
// Le prestataire indique ce qui s'est passé avec chaque demande :
//   closed (conclu) | not_closed (pas conclu) | no_contact (on ne s'est pas parlé)
// Colonnes ajoutées automatiquement au premier appel (idempotent, pas de migration manuelle).
const OUTCOMES = ['closed', 'not_closed', 'no_contact'];
const OVERDUE_HOURS = 48; // un lead sans compte rendu après 48 h est « en retard »
// Remise à zéro : les leads reçus AVANT cette date (heure d'Israël) ne sont pas à renseigner
// (ils restent visibles dans l'historique, sans question, et ne comptent ni en attente ni en retard).
const REPORT_START = '2026-11-29 00:00:00';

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
      if (!have.has('outcome_at')) await query('ALTER TABLE contact_clicks ADD COLUMN outcome_at TIMESTAMP NULL');
    })().catch(err => { outcomeColumnsReady = null; throw err; });
  }
  return outcomeColumnsReady;
};

// Tous les providers du même utilisateur (même logique que my-clicks : même téléphone = même personne)
const getMyProviderIds = async (userId) => {
  const userRows = await query('SELECT phone FROM users WHERE id = ?', [userId]);
  const myPhone = userRows[0]?.phone;
  const spRows = myPhone
    ? await query(
        `SELECT sp.id FROM service_providers sp
         JOIN users u ON sp.user_id = u.id
         WHERE u.phone = ? OR sp.user_id = ?`,
        [myPhone, userId]
      )
    : await query('SELECT id FROM service_providers WHERE user_id = ?', [userId]);
  return [...new Set(spRows.map(r => r.id))];
};

// Résumé des comptes rendus (tous leads confondus)
const getReportSummary = async (providerIds) => {
  const inClause = providerIds.map(() => '?').join(',');
  const rows = await query(
    `SELECT
       COUNT(*) AS total,
       SUM(outcome IS NULL) AS pending,
       SUM(outcome IS NULL AND clicked_at < NOW() - INTERVAL ${OVERDUE_HOURS} HOUR) AS overdue,
       SUM(outcome = 'closed') AS closed,
       SUM(outcome = 'not_closed') AS not_closed,
       SUM(outcome = 'no_contact') AS no_contact
     FROM contact_clicks WHERE provider_id IN (${inClause}) AND clicked_at >= '${REPORT_START}'`,
    providerIds
  );
  const r = rows[0] || {};
  const n = v => Number(v) || 0;
  const total = n(r.total);
  const reported = total - n(r.pending);
  return {
    total, reported,
    pending: n(r.pending), overdue: n(r.overdue),
    closed: n(r.closed), notClosed: n(r.not_closed), noContact: n(r.no_contact),
    reportRate: total ? Math.round((reported / total) * 100) : 100,
    overdueHours: OVERDUE_HOURS
  };
};

// POST /api/contact-clicks — public, log a click
router.post('/', async (req, res) => {
  try {
    const { provider_id, click_type, source, client_phone } = req.body;
    if (!provider_id || !['call', 'whatsapp'].includes(click_type)) {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }
    const clickSource = source === 'recruitment' ? 'recruitment' : 'service';
    const clientPhone = (client_phone || '').trim().slice(0, 30) || null;
    await query(
      'INSERT INTO contact_clicks (provider_id, click_type, source, client_phone) VALUES (?, ?, ?, ?)',
      [provider_id, click_type, clickSource, clientPhone]
    );
    const lastId = await query('SELECT LAST_INSERT_ID() as newId');
    const newId = lastId[0]?.newId;
    console.log(`📞 contact-click: provider=${provider_id} type=${click_type} source=${clickSource} newId=${newId}`);
    res.json({ success: true, newId, insertedProviderId: provider_id });
  } catch (error) {
    console.error('❌ contact-clicks POST:', error.message);
    res.status(500).json({ success: false });
  }
});

// GET /api/contact-clicks/my-clicks?period=month&page=1&limit=20
// period: today | week | month | year | all  (default: month)
router.get('/my-clicks', authenticateToken, async (req, res) => {
  try {
    console.log(`📊 my-clicks: userId=${req.user.userId} period=${req.query.period}`);
    // Find all provider records for the same phone number (handles multi-account/migration cases)
    // 1. Get current user's phone
    const userRows = await query('SELECT phone FROM users WHERE id = ?', [req.user.userId]);
    const myPhone = userRows[0]?.phone;

    // 2. Find providers whose user has the same phone (= same person, different account)
    let spRows;
    if (myPhone) {
      spRows = await query(
        `SELECT sp.id FROM service_providers sp
         JOIN users u ON sp.user_id = u.id
         WHERE u.phone = ? OR sp.user_id = ?`,
        [myPhone, req.user.userId]
      );
    } else {
      spRows = await query('SELECT id FROM service_providers WHERE user_id = ?', [req.user.userId]);
    }

    if (!spRows.length) {
      return res.json({ success: true, clicks: [], monthly: { call: 0, whatsapp: 0, total: 0 }, pagination: { page: 1, totalPages: 1, total: 0 } });
    }

    const providerIds = [...new Set(spRows.map(r => r.id))];
    const inClause = providerIds.map(() => '?').join(',');
    console.log(`📊 my-clicks: userId=${req.user.userId} phone=${myPhone} providerIds=${providerIds}`);

    await ensureOutcomeColumns();
    const period = req.query.period || 'month';
    const outcomeFilter = req.query.outcome;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = 20;
    const offset = (page - 1) * limit;

    // Monthly totals (always current calendar month)
    const monthlyRows = await query(
      `SELECT click_type, COUNT(*) as cnt
       FROM contact_clicks
       WHERE provider_id IN (${inClause})
         AND YEAR(clicked_at) = YEAR(NOW())
         AND MONTH(clicked_at) = MONTH(NOW())
       GROUP BY click_type`,
      providerIds
    );
    const monthly = { call: 0, whatsapp: 0, total: 0 };
    monthlyRows.forEach(r => { monthly[r.click_type] = Number(r.cnt); });
    monthly.total = monthly.call + monthly.whatsapp;

    // Period WHERE clause
    const periodWhere = {
      today: `AND DATE(clicked_at) = CURDATE()`,
      week:  `AND clicked_at >= NOW() - INTERVAL 7 DAY`,
      month: `AND YEAR(clicked_at) = YEAR(NOW()) AND MONTH(clicked_at) = MONTH(NOW())`,
      year:  `AND YEAR(clicked_at) = YEAR(NOW())`,
      all:   ``
    }[period] || `AND YEAR(clicked_at) = YEAR(NOW()) AND MONTH(clicked_at) = MONTH(NOW())`;

    // Filtre « compte rendu » : pending = sans compte rendu, sinon la valeur exacte
    const outcomeWhere = outcomeFilter === 'pending' ? `AND outcome IS NULL AND clicked_at >= '${REPORT_START}'`
      : OUTCOMES.includes(outcomeFilter) ? `AND outcome = '${outcomeFilter}'` : '';

    // Count for pagination
    const countRows = await query(
      `SELECT COUNT(*) as total FROM contact_clicks WHERE provider_id IN (${inClause}) ${periodWhere} ${outcomeWhere}`,
      providerIds
    );
    const total = Number(countRows[0].total);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    // Paginated clicks
    const clicks = await query(
      `SELECT id, click_type, source, client_phone, clicked_at, outcome, outcome_note, outcome_at,
              (clicked_at < '${REPORT_START}') AS legacy
       FROM contact_clicks
       WHERE provider_id IN (${inClause}) ${periodWhere} ${outcomeWhere}
       ORDER BY clicked_at DESC
       LIMIT ? OFFSET ?`,
      [...providerIds, limit, offset]
    );

    const report = await getReportSummary(providerIds);
    res.json({ success: true, clicks, monthly, report, pagination: { page, totalPages, total, limit }, _providerIds: providerIds });
  } catch (error) {
    console.error('❌ contact-clicks GET:', error.message);
    res.status(500).json({ success: false, clicks: [], monthly: { call: 0, whatsapp: 0, total: 0 }, pagination: { page: 1, totalPages: 1, total: 0 } });
  }
});

// GET /api/contact-clicks/report-summary — compteurs de comptes rendus (pastille de l'onglet)
router.get('/report-summary', authenticateToken, async (req, res) => {
  try {
    await ensureOutcomeColumns();
    const providerIds = await getMyProviderIds(req.user.userId);
    if (!providerIds.length) {
      return res.json({ success: true, report: { total: 0, reported: 0, pending: 0, overdue: 0, closed: 0, notClosed: 0, noContact: 0, reportRate: 100, overdueHours: OVERDUE_HOURS } });
    }
    res.json({ success: true, report: await getReportSummary(providerIds) });
  } catch (error) {
    console.error('❌ report-summary:', error.message);
    res.status(500).json({ success: false });
  }
});

// PATCH /api/contact-clicks/:id/outcome — le prestataire fait son compte rendu pour un lead
// Body: { outcome: 'closed' | 'not_closed' | 'no_contact', note?: string }
router.patch('/:id/outcome', authenticateToken, async (req, res) => {
  try {
    const clickId = parseInt(req.params.id, 10);
    const { outcome } = req.body;
    if (!clickId || !OUTCOMES.includes(outcome)) {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }
    const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 500) : '';

    await ensureOutcomeColumns();
    const providerIds = await getMyProviderIds(req.user.userId);
    if (!providerIds.length) return res.status(403).json({ success: false, message: 'Forbidden' });

    const inClause = providerIds.map(() => '?').join(',');
    // La clause provider_id garantit qu'on ne peut modifier que SES propres leads
    const result = await query(
      `UPDATE contact_clicks SET outcome = ?, outcome_note = ?, outcome_at = NOW()
       WHERE id = ? AND provider_id IN (${inClause})`,
      [outcome, note || null, clickId, ...providerIds]
    );
    if (!(result.affectedRows > 0)) {
      return res.status(404).json({ success: false, message: 'Lead not found' });
    }
    const report = await getReportSummary(providerIds);
    res.json({ success: true, outcome, note: note || null, report });
  } catch (error) {
    console.error('❌ contact-clicks outcome:', error.message);
    res.status(500).json({ success: false });
  }
});

// POST /api/contact-clicks/claim-provider — link an orphan provider record to the logged-in user
// Body: { provider_id: 213 }
// Allowed if provider's current user_id no longer exists in users table (truly orphaned)
router.post('/claim-provider', authenticateToken, async (req, res) => {
  try {
    const { provider_id } = req.body;
    if (!provider_id) return res.status(400).json({ success: false, message: 'provider_id requis' });

    const rows = await query(
      `SELECT sp.id, sp.user_id,
              (SELECT COUNT(*) FROM users u WHERE u.id = sp.user_id) AS owner_exists
       FROM service_providers sp WHERE sp.id = ?`,
      [provider_id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Provider introuvable' });

    const { user_id: currentOwner, owner_exists } = rows[0];

    // Allow claim if: no owner, or owner account no longer exists, or already same user
    if (owner_exists > 0 && currentOwner !== req.user.userId) {
      return res.status(403).json({ success: false, message: `Ce provider appartient à un compte actif (userId=${currentOwner})` });
    }

    await query('UPDATE service_providers SET user_id = ? WHERE id = ?', [req.user.userId, provider_id]);
    console.log(`🔗 claim-provider: userId=${req.user.userId} claimed providerId=${provider_id} (was userId=${currentOwner})`);
    res.json({ success: true, message: `Provider ${provider_id} lié à userId ${req.user.userId}` });
  } catch (error) {
    console.error('❌ claim-provider:', error.message);
    res.status(500).json({ success: false });
  }
});

// GET /api/contact-clicks/claim/:providerId
router.get('/claim/:providerId', authenticateToken, async (req, res) => {
  try {
    const provider_id = parseInt(req.params.providerId);
    if (!provider_id) return res.status(400).json({ success: false, message: 'provider_id invalide' });

    // Get target provider
    const rows = await query('SELECT id, user_id FROM service_providers WHERE id = ?', [provider_id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Provider introuvable' });
    const { user_id: currentOwner } = rows[0];

    // Already mine
    if (Number(currentOwner) === Number(req.user.userId)) {
      return res.json({ success: true, message: `Provider ${provider_id} déjà lié à ton compte` });
    }

    // Check if owner's account still exists + get their phone
    const userCheck = currentOwner ? await query('SELECT id, phone FROM users WHERE id = ?', [currentOwner]) : [];
    const isOrphaned = userCheck.length === 0;
    const targetPhone = userCheck[0]?.phone;

    // Check same phone via users table
    const myUserRows = await query('SELECT phone FROM users WHERE id = ?', [req.user.userId]);
    const myPhone = myUserRows[0]?.phone;
    const normalize = p => (p || '').replace(/\s/g, '');
    const samePhone = normalize(targetPhone) && normalize(myPhone) && normalize(targetPhone) === normalize(myPhone);

    console.log(`🔗 claim debug: provider=${provider_id} currentOwner=${currentOwner} isOrphaned=${isOrphaned} targetPhone=${targetPhone} myPhone=${myPhone} samePhone=${samePhone}`);

    if (!isOrphaned && !samePhone) {
      return res.status(403).json({ success: false, message: `Bloqué: compte actif userId=${currentOwner}, téléphone de ce compte=${targetPhone}, ton téléphone=${myPhone}` });
    }

    await query('UPDATE service_providers SET user_id = ? WHERE id = ?', [req.user.userId, provider_id]);
    res.json({ success: true, message: `Provider ${provider_id} lié à ton compte !` });
  } catch (error) {
    console.error('❌ claim GET:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
