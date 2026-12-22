const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const requireAdmin = require('../middleware/requireAdmin');
const { OUTCOMES, OVERDUE_HOURS, REPORT_START, ensureOutcomeColumns } = require('../utils/leadReport');
const { notTestUserSql, notTestClickSql } = require('../utils/testAccounts');
const NOT_TEST_CLICK = notTestClickSql('cc');        // clics (alias cc)
const NOT_TEST_CLICK_BARE = notTestClickSql('contact_clicks'); // clics sans alias

// Nom affiché d'un prestataire : celui de la fiche (service_first_name / service_last_name, comme la carte publique),
// sinon le nom du compte. Les requêtes fournissent firstName, lastName et serviceDetails.
function displayName(r) {
  let d = r.serviceDetails;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }
  const first = d?.service_first_name || r.firstName || '';
  const last = d?.service_last_name ?? r.lastName ?? '';
  return `${first} ${last}`.trim();
}

// Liste continue de jours YYYY-MM-DD (les jours sans donnée valent 0)
function fillDays(rows, days, fields) {
  const map = new Map(rows.map(r => [r.d, r]));
  const out = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(now.getTime() - i * 86400000);
    const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(dt);
    const r = map.get(d);
    const item = { date: d };
    fields.forEach(f => { item[f] = r ? Number(r[f]) : 0; });
    out.push(item);
  }
  return out;
}

// GET /api/admin-stats?days=30
router.get('/', requireAdmin, async (req, res) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 7), 365);

    // Les colonnes de compte rendu (outcome) sont créées au besoin ; si ça échoue, les stats restent affichées (conclusions à 0)
    await ensureOutcomeColumns().catch(() => {});

    const [
      totalsRows, dailyRows, byService, topProviders, recent,
      signupRows, providerStatus, userTotals, prevLeads, prevSignups, uniq,
      closings, prevClosings
    ] = await Promise.all([
      query(`SELECT
          SUM(clicked_at >= CURDATE()) AS today,
          SUM(clicked_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)) AS last7,
          SUM(clicked_at >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)) AS last30,
          COUNT(*) AS allTime,
          SUM(click_type = 'call') AS calls,
          SUM(click_type = 'whatsapp') AS whatsapp,
          SUM(client_phone IS NOT NULL) AS withPhone
        FROM contact_clicks WHERE ${NOT_TEST_CLICK_BARE}`),
      query(`SELECT DATE_FORMAT(clicked_at, '%Y-%m-%d') AS d,
          COUNT(*) AS total,
          SUM(click_type = 'call') AS calls,
          SUM(click_type = 'whatsapp') AS whatsapp
        FROM contact_clicks
        WHERE clicked_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND ${NOT_TEST_CLICK_BARE}
        GROUP BY d`, [days - 1]),
      query(`SELECT sp.service_type AS service, COUNT(*) AS clicks
        FROM contact_clicks cc JOIN service_providers sp ON sp.id = cc.provider_id
        WHERE cc.clicked_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND ${NOT_TEST_CLICK}
        GROUP BY sp.service_type ORDER BY clicks DESC LIMIT 15`, [days - 1]),
      query(`SELECT sp.id, sp.service_type AS service,
          CONCAT(u.first_name, ' ', u.last_name) AS name, COUNT(*) AS clicks
        FROM contact_clicks cc
        JOIN service_providers sp ON sp.id = cc.provider_id
        JOIN users u ON u.id = sp.user_id
        WHERE cc.clicked_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND ${NOT_TEST_CLICK}
        GROUP BY sp.id, sp.service_type, u.first_name, u.last_name
        ORDER BY clicks DESC LIMIT 10`, [days - 1]),
      query(`SELECT cc.id, cc.click_type AS type, cc.source, cc.client_phone AS clientPhone,
          cc.clicked_at AS at, sp.service_type AS service,
          CONCAT(u.first_name, ' ', u.last_name) AS provider
        FROM contact_clicks cc
        LEFT JOIN service_providers sp ON sp.id = cc.provider_id
        LEFT JOIN users u ON u.id = sp.user_id
        WHERE ${NOT_TEST_CLICK}
        ORDER BY cc.id DESC LIMIT 200`),
      query(`SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS d,
          SUM(role = 'provider') AS providers,
          SUM(role <> 'provider') AS clients
        FROM users u
        WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND ${notTestUserSql('u')}
        GROUP BY d`, [days - 1]),
      query(`SELECT verification_status AS status, COUNT(*) AS n
        FROM service_providers sp JOIN users u ON u.id = sp.user_id WHERE ${notTestUserSql('u')} GROUP BY verification_status`),
      query(`SELECT COUNT(*) AS users, SUM(role = 'provider') AS providers FROM users u WHERE ${notTestUserSql('u')}`),
      // période précédente (même durée, juste avant) pour calculer l'évolution
      query(`SELECT COUNT(*) AS n FROM contact_clicks
        WHERE clicked_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
          AND clicked_at < DATE_SUB(CURDATE(), INTERVAL ? DAY) AND ${NOT_TEST_CLICK_BARE}`, [days * 2 - 1, days - 1]),
      query(`SELECT SUM(role = 'provider') AS providers, SUM(role <> 'provider') AS clients
        FROM users u
        WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
          AND created_at < DATE_SUB(CURDATE(), INTERVAL ? DAY) AND ${notTestUserSql('u')}`, [days * 2 - 1, days - 1]),
      query(`SELECT COUNT(DISTINCT client_phone) AS n FROM contact_clicks
        WHERE clicked_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND ${NOT_TEST_CLICK_BARE}`, [days - 1]),
      // conclusions (סגירות) : leads de la période que le prestataire a déclarés « conclu » + nb de comptes rendus reçus
      query(`SELECT SUM(outcome = 'closed') AS closed, SUM(outcome IS NOT NULL) AS reported
        FROM contact_clicks
        WHERE clicked_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND ${NOT_TEST_CLICK_BARE}`, [days - 1]).catch(() => [{}]),
      query(`SELECT SUM(outcome = 'closed') AS closed
        FROM contact_clicks
        WHERE clicked_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
          AND clicked_at < DATE_SUB(CURDATE(), INTERVAL ? DAY) AND ${NOT_TEST_CLICK_BARE}`, [days * 2 - 1, days - 1]).catch(() => [{}])
    ]);

    const t = totalsRows[0] || {};
    res.json({
      success: true,
      days,
      totals: {
        today: Number(t.today || 0),
        last7: Number(t.last7 || 0),
        last30: Number(t.last30 || 0),
        allTime: Number(t.allTime || 0),
        calls: Number(t.calls || 0),
        whatsapp: Number(t.whatsapp || 0),
        withPhone: Number(t.withPhone || 0)
      },
      daily: fillDays(dailyRows, days, ['total', 'calls', 'whatsapp']),
      signups: fillDays(signupRows, days, ['providers', 'clients']),
      previous: {
        leads: Number(prevLeads[0]?.n || 0),
        providers: Number(prevSignups[0]?.providers || 0),
        clients: Number(prevSignups[0]?.clients || 0),
        closed: Number(prevClosings[0]?.closed || 0)
      },
      uniqueClients: Number(uniq[0]?.n || 0),
      closings: {
        closed: Number(closings[0]?.closed || 0),
        reported: Number(closings[0]?.reported || 0)
      },
      byService: byService.map(r => ({ service: r.service, clicks: Number(r.clicks) })),
      topProviders: topProviders.map(r => ({ id: r.id, name: r.name, service: r.service, clicks: Number(r.clicks) })),
      recent,
      providerStatus: providerStatus.map(r => ({ status: r.status, n: Number(r.n) })),
      users: {
        total: Number(userTotals[0]?.users || 0),
        providers: Number(userTotals[0]?.providers || 0)
      }
    });
  } catch (error) {
    console.error('❌ admin-stats:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/admin-stats/kpi-details?kind=leads|unique|closings|providers&days=30
// Détail derrière chaque carte du dashboard (mêmes périodes que /api/admin-stats).
router.get('/kpi-details', requireAdmin, async (req, res) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 7), 365);
    const kind = String(req.query.kind || '');
    const since = days - 1;
    const LIMIT = 1000;
    await ensureOutcomeColumns().catch(() => {});

    const leadCols = `cc.id, cc.click_type AS type, cc.source, cc.client_phone AS clientPhone, cc.clicked_at AS at,
        cc.outcome, cc.outcome_at AS outcomeAt, sp.id AS providerId, sp.service_type AS service,
        u.first_name AS firstName, u.last_name AS lastName, sp.service_details AS serviceDetails`;
    const leadFrom = `FROM contact_clicks cc
        LEFT JOIN service_providers sp ON sp.id = cc.provider_id
        LEFT JOIN users u ON u.id = sp.user_id`;
    const mapLead = ({ firstName, lastName, serviceDetails, ...r }) => ({
      ...r, provider: displayName({ firstName, lastName, serviceDetails })
    });

    if (kind === 'leads' || kind === 'closings') {
      const rows = await query(
        `SELECT ${leadCols} ${leadFrom}
         WHERE cc.clicked_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND ${NOT_TEST_CLICK} ${kind === 'closings' ? "AND cc.outcome = 'closed'" : ''}
         ORDER BY cc.clicked_at DESC LIMIT ${LIMIT}`, [since]);
      return res.json({ success: true, kind, rows: rows.map(mapLead) });
    }

    if (kind === 'unique') {
      const rows = await query(
        `SELECT ${leadCols} ${leadFrom}
         WHERE cc.clicked_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
           AND cc.client_phone IS NOT NULL AND TRIM(cc.client_phone) <> '' AND ${NOT_TEST_CLICK}
         ORDER BY cc.clicked_at DESC LIMIT 5000`, [since]);
      const byPhone = new Map();
      for (const r of rows.map(mapLead)) {
        let c = byPhone.get(r.clientPhone);
        if (!c) { c = { phone: r.clientPhone, leads: 0, lastAt: r.at, closed: 0, providers: [] }; byPhone.set(r.clientPhone, c); }
        c.leads += 1;
        if (r.outcome === 'closed') c.closed += 1;
        if (r.provider && !c.providers.some(p => p.id === r.providerId)) {
          c.providers.push({ id: r.providerId, name: r.provider, service: r.service });
        }
      }
      return res.json({ success: true, kind, rows: [...byPhone.values()].slice(0, LIMIT) });
    }

    if (kind === 'providers') {
      const rows = await query(
        `SELECT u.id AS userId, u.first_name AS firstName, u.last_name AS lastName, u.phone, u.created_at AS at,
           sp.id AS providerId, sp.service_type AS service, sp.verification_status AS status, sp.service_details AS serviceDetails
         FROM users u
         LEFT JOIN service_providers sp ON sp.user_id = u.id
         WHERE u.role = 'provider' AND u.created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) AND ${notTestUserSql('u')}
         ORDER BY u.created_at DESC LIMIT ${LIMIT}`, [since]);
      return res.json({
        success: true, kind,
        rows: rows.map(({ firstName, lastName, serviceDetails, ...r }) => ({ ...r, name: displayName({ firstName, lastName, serviceDetails }) }))
      });
    }

    res.status(400).json({ success: false, message: 'Invalid kind' });
  } catch (error) {
    console.error('❌ admin kpi-details:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/admin-stats/lead-reports — comptes rendus des leads, prestataire par prestataire
// (uniquement les leads reçus depuis REPORT_START : remise à zéro)
router.get('/lead-reports', requireAdmin, async (req, res) => {
  try {
    await ensureOutcomeColumns();
    const rows = await query(`
      SELECT sp.id, sp.service_type AS service,
        u.first_name AS firstName, u.last_name AS lastName, sp.service_details AS serviceDetails, u.phone, u.email,
        COUNT(cc.id) AS total,
        SUM(cc.outcome IS NOT NULL) AS reported,
        SUM(cc.outcome IS NULL) AS pending,
        SUM(cc.outcome IS NULL AND cc.clicked_at < NOW() - INTERVAL ${OVERDUE_HOURS} HOUR) AS overdue,
        SUM(cc.outcome = 'closed') AS closed,
        SUM(cc.outcome = 'not_closed') AS not_closed,
        SUM(cc.outcome = 'no_contact') AS no_contact,
        MAX(cc.clicked_at) AS last_lead,
        MIN(CASE WHEN cc.outcome IS NULL THEN cc.clicked_at END) AS oldest_pending
      FROM contact_clicks cc
      JOIN service_providers sp ON sp.id = cc.provider_id
      JOIN users u ON u.id = sp.user_id
      WHERE cc.clicked_at >= '${REPORT_START}' AND ${notTestUserSql('u')}
      GROUP BY sp.id, sp.service_type, sp.service_details, u.first_name, u.last_name, u.phone, u.email
      ORDER BY overdue DESC, pending DESC, total DESC
      LIMIT 300`);

    const n = v => Number(v) || 0;
    const providers = rows.map(r => {
      const total = n(r.total), reported = n(r.reported);
      return {
        id: r.id, service: r.service, name: displayName(r), phone: r.phone, email: r.email,
        total, reported, pending: n(r.pending), overdue: n(r.overdue),
        closed: n(r.closed), notClosed: n(r.not_closed), noContact: n(r.no_contact),
        reportRate: total ? Math.round((reported / total) * 100) : 100,
        closeRate: reported ? Math.round((n(r.closed) / reported) * 100) : null,
        lastLead: r.last_lead, oldestPending: r.oldest_pending
      };
    });
    const sum = k => providers.reduce((a, p) => a + p[k], 0);
    const total = sum('total'), reported = sum('reported');
    res.json({
      success: true,
      since: REPORT_START,
      overdueHours: OVERDUE_HOURS,
      summary: {
        providers: providers.length,
        total, reported,
        pending: sum('pending'), overdue: sum('overdue'),
        closed: sum('closed'), notClosed: sum('notClosed'), noContact: sum('noContact'),
        reportRate: total ? Math.round((reported / total) * 100) : 100,
        closeRate: reported ? Math.round((sum('closed') / reported) * 100) : null
      },
      providers
    });
  } catch (error) {
    console.error('❌ admin lead-reports:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/admin-stats/review-links — lien « laisser un avis » de chaque prestataire.
// L'admin appelle le client et saisit l'avis lui-même (le lien n'est plus affiché côté prestataire).
router.get('/review-links', requireAdmin, async (req, res) => {
  try {
    const rows = await query(`
      SELECT sp.id, sp.service_type AS service, sp.verification_status AS status, sp.is_active AS isActive,
        u.first_name AS firstName, u.last_name AS lastName, sp.service_details AS serviceDetails, u.phone,
        (SELECT COUNT(*) FROM reviews r WHERE r.provider_id = sp.id) AS reviewsCount
      FROM service_providers sp
      JOIN users u ON u.id = sp.user_id
      ORDER BY sp.id DESC
      LIMIT 5000`);
    res.json({
      success: true,
      providers: rows.map(r => ({
        id: r.id, name: displayName(r), service: r.service, status: r.status, active: !!r.isActive,
        phone: r.phone, reviewsCount: Number(r.reviewsCount) || 0,
        link: `https://allsherut.com/review/${r.id}`
      }))
    });
  } catch (error) {
    console.error('❌ admin review-links:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/admin-stats/failed-leads — leads « pas conclu » / « sans échange » (depuis REPORT_START),
// avec la raison que l'admin a notée après avoir rappelé le client. À renseigner d'abord, puis les plus récents.
router.get('/failed-leads', requireAdmin, async (req, res) => {
  try {
    await ensureOutcomeColumns();
    const rows = await query(`
      SELECT cc.id, cc.click_type AS type, cc.client_phone AS clientPhone, cc.clicked_at AS clickedAt,
        cc.outcome, cc.outcome_note AS providerNote, cc.outcome_at AS outcomeAt,
        cc.admin_reason AS adminReason, cc.admin_reason_at AS adminReasonAt,
        sp.id AS providerId, sp.service_type AS service,
        u.first_name AS firstName, u.last_name AS lastName, sp.service_details AS serviceDetails
      FROM contact_clicks cc
      JOIN service_providers sp ON sp.id = cc.provider_id
      JOIN users u ON u.id = sp.user_id
      WHERE cc.outcome IN ('not_closed', 'no_contact') AND cc.clicked_at >= '${REPORT_START}' AND ${notTestUserSql('u')}
      ORDER BY (cc.admin_reason IS NULL) DESC, COALESCE(cc.outcome_at, cc.clicked_at) DESC
      LIMIT 300`);
    res.json({
      success: true,
      leads: rows.map(({ firstName, lastName, serviceDetails, ...r }) => ({ ...r, providerName: displayName({ firstName, lastName, serviceDetails }) })),
      todo: rows.filter(r => !r.adminReason).length
    });
  } catch (error) {
    console.error('❌ admin failed-leads:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// PATCH /api/admin-stats/leads/:id/reason — l'admin note (ou efface) la raison d'un lead non abouti
// Body: { reason: string } — vide = efface la raison
router.patch('/leads/:id/reason', requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || typeof req.body.reason !== 'string') {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }
    const reason = req.body.reason.trim().slice(0, 500);
    await ensureOutcomeColumns();
    // Seuls les leads « pas conclu » / « sans échange » peuvent recevoir une raison
    const found = await query(
      "SELECT id FROM contact_clicks WHERE id = ? AND outcome IN ('not_closed', 'no_contact')", [id]
    );
    if (!found.length) return res.status(404).json({ success: false, message: 'Lead not found' });
    await query(
      `UPDATE contact_clicks SET admin_reason = ?, admin_reason_at = ${reason ? 'NOW()' : 'NULL'} WHERE id = ?`,
      [reason || null, id]
    );
    const [row] = await query('SELECT admin_reason AS adminReason, admin_reason_at AS adminReasonAt FROM contact_clicks WHERE id = ?', [id]);
    res.json({ success: true, adminReason: row?.adminReason || null, adminReasonAt: row?.adminReasonAt || null });
  } catch (error) {
    console.error('❌ admin lead reason:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/admin-stats/providers-with-leads — tous les prestataires ayant reçu au moins un lead AVEC numéro client (les anciens leads sans numéro sont masqués),
// avec le détail des statuts. Le plus récemment contacté d'abord.
router.get('/providers-with-leads', requireAdmin, async (req, res) => {
  try {
    await ensureOutcomeColumns();
    const rows = await query(`
      SELECT sp.id, sp.service_type AS service, sp.is_active AS isActive, sp.verification_status AS status,
        u.first_name AS firstName, u.last_name AS lastName, sp.service_details AS serviceDetails, u.phone,
        COUNT(*) AS total,
        SUM(cc.outcome = 'closed') AS closed,
        SUM(cc.outcome = 'no_contact') AS noContact,
        SUM(cc.outcome = 'not_closed') AS notClosed,
        SUM(cc.outcome IS NULL) AS pending,
        SUM(CASE WHEN cc.outcome = 'closed' THEN cc.deal_amount END) AS closedAmount,
        MAX(cc.clicked_at) AS lastAt
      FROM contact_clicks cc
      JOIN service_providers sp ON sp.id = cc.provider_id
      JOIN users u ON u.id = sp.user_id
      WHERE cc.client_phone IS NOT NULL AND TRIM(cc.client_phone) <> '' AND ${notTestUserSql('u')}
      GROUP BY sp.id, sp.service_type, sp.is_active, sp.verification_status, sp.service_details, u.first_name, u.last_name, u.phone
      ORDER BY lastAt DESC
      LIMIT 2000`);
    res.json({
      success: true,
      providers: rows.map(r => ({
        id: r.id, name: displayName(r), service: r.service, phone: r.phone, active: !!r.isActive, status: r.status,
        total: Number(r.total) || 0, closed: Number(r.closed) || 0, noContact: Number(r.noContact) || 0,
        notClosed: Number(r.notClosed) || 0, pending: Number(r.pending) || 0, closedAmount: Number(r.closedAmount) || 0, lastAt: r.lastAt
      }))
    });
  } catch (error) {
    console.error('❌ admin providers-with-leads:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/admin-stats/provider-leads/:providerId — leads (clics contact) d'un prestataire, les plus récents d'abord,
// avec le statut (outcome) et la raison que l'admin a notés.
router.get('/provider-leads/:providerId', requireAdmin, async (req, res) => {
  try {
    const providerId = parseInt(req.params.providerId, 10);
    if (!providerId) return res.status(400).json({ success: false, message: 'Invalid provider' });
    await ensureOutcomeColumns();
    const leads = await query(
      `SELECT id, click_type AS type, client_phone AS clientPhone, clicked_at AS clickedAt,
        outcome, outcome_note AS providerNote, outcome_at AS outcomeAt, deal_amount AS amount,
        admin_reason AS adminReason, admin_reason_at AS adminReasonAt
      FROM contact_clicks WHERE provider_id = ? AND client_phone IS NOT NULL AND TRIM(client_phone) <> '' ORDER BY clicked_at DESC LIMIT 100`, [providerId]);
    res.json({ success: true, leads });
  } catch (error) {
    console.error('❌ admin provider-leads:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// PATCH /api/admin-stats/leads/:id/report — l'admin indique lui-même ce qui s'est passé pour un lead
// Body: { outcome: 'closed' | 'not_closed' | 'no_contact', reason?: string } — reason vide = efface la raison.
// Le statut remplace celui du prestataire (compte pris en compte dans les stats) ; la note du prestataire est conservée.
router.patch('/leads/:id/report', requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { outcome } = req.body;
    if (!id || !OUTCOMES.includes(outcome) || (req.body.reason != null && typeof req.body.reason !== 'string')) {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }
    const reason = (req.body.reason || '').trim().slice(0, 500);
    // Montant : gardé seulement si conclu ; absent de la requête = on ne touche pas à celui du prestataire
    const rawAmount = req.body.amount === undefined ? undefined : String(req.body.amount ?? '').trim();
    const amount = rawAmount ? Number(rawAmount) : null;
    if (amount !== null && !(amount > 0 && amount <= 1000000)) {
      return res.status(400).json({ success: false, message: 'Invalid amount' });
    }
    await ensureOutcomeColumns();
    const found = await query('SELECT id FROM contact_clicks WHERE id = ?', [id]);
    if (!found.length) return res.status(404).json({ success: false, message: 'Lead not found' });
    const setAmount = outcome !== 'closed' || rawAmount !== undefined;
    await query(
      `UPDATE contact_clicks SET outcome = ?, outcome_at = NOW(), admin_reason = ?, admin_reason_at = ${reason ? 'NOW()' : 'NULL'}${setAmount ? ', deal_amount = ?' : ''} WHERE id = ?`,
      [outcome, reason || null, ...(setAmount ? [outcome === 'closed' ? amount : null] : []), id]
    );
    const [row] = await query('SELECT outcome, outcome_at AS outcomeAt, admin_reason AS adminReason, admin_reason_at AS adminReasonAt, deal_amount AS amount FROM contact_clicks WHERE id = ?', [id]);
    res.json({ success: true, ...row });
  } catch (error) {
    console.error('❌ admin lead report:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ───────────── Anciens clients à rappeler (pour recueillir un avis + une note) ─────────────
// L'admin saisit, par prestataire, les numéros d'anciens clients à appeler. « Appelé » = suppression du contact.
const CALLBACK_STATUSES = ['to_call', 'no_answer', 'call_later', 'wrong_number', 'refused'];
let callbacksTableReady = null;
const ensureCallbacksTable = () => {
  if (!callbacksTableReady) {
    callbacksTableReady = query(`CREATE TABLE IF NOT EXISTS provider_callbacks (
      id INT PRIMARY KEY AUTO_INCREMENT,
      provider_id INT NOT NULL,
      phone VARCHAR(30) NOT NULL,
      contact_name VARCHAR(100) NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'to_call',
      note VARCHAR(500) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_provider (provider_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)
      .catch(err => { callbacksTableReady = null; throw err; });
  }
  return callbacksTableReady;
};
const CALLBACK_COLS = `id, provider_id AS providerId, phone, contact_name AS name, status, note, created_at AS createdAt, updated_at AS updatedAt`;

// GET /api/admin-stats/callbacks — tous les prestataires (avec leurs contacts à rappeler).
router.get('/callbacks', requireAdmin, async (req, res) => {
  try {
    await ensureCallbacksTable();
    const [providers, contacts] = await Promise.all([
      query(`SELECT sp.id, sp.service_type AS service, sp.verification_status AS status, sp.is_active AS isActive,
          u.first_name AS firstName, u.last_name AS lastName, sp.service_details AS serviceDetails,
          (SELECT COUNT(*) FROM reviews r WHERE r.provider_id = sp.id) AS reviewsCount
        FROM service_providers sp JOIN users u ON u.id = sp.user_id
        ORDER BY sp.id DESC LIMIT 5000`),
      query(`SELECT ${CALLBACK_COLS} FROM provider_callbacks ORDER BY created_at ASC LIMIT 10000`)
    ]);
    res.json({
      success: true,
      providers: providers.map(r => ({
        id: r.id, name: displayName(r), service: r.service, status: r.status, active: !!r.isActive,
        reviewsCount: Number(r.reviewsCount) || 0, link: `https://allsherut.com/review/${r.id}`
      })),
      contacts
    });
  } catch (error) {
    console.error('❌ admin callbacks:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// POST /api/admin-stats/callbacks — Body: { providerId, phone, name? }
router.post('/callbacks', requireAdmin, async (req, res) => {
  try {
    const providerId = parseInt(req.body.providerId, 10);
    const phone = String(req.body.phone || '').trim().slice(0, 30);
    const name = String(req.body.name || '').trim().slice(0, 100);
    const digits = phone.replace(/\D/g, '');
    if (!providerId || digits.length < 7 || digits.length > 15) {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }
    await ensureCallbacksTable();
    const found = await query('SELECT id FROM service_providers WHERE id = ?', [providerId]);
    if (!found.length) return res.status(404).json({ success: false, message: 'Provider not found' });
    const result = await query('INSERT INTO provider_callbacks (provider_id, phone, contact_name) VALUES (?, ?, ?)', [providerId, phone, name || null]);
    const [contact] = await query(`SELECT ${CALLBACK_COLS} FROM provider_callbacks WHERE id = ?`, [result.insertId]);
    res.json({ success: true, contact });
  } catch (error) {
    console.error('❌ admin callbacks add:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// PATCH /api/admin-stats/callbacks/:id — Body: { status?, note? }
router.patch('/callbacks/:id', requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { status, note } = req.body;
    if (!id || (status !== undefined && !CALLBACK_STATUSES.includes(status)) || (note != null && typeof note !== 'string')) {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }
    await ensureCallbacksTable();
    const sets = []; const params = [];
    if (status !== undefined) { sets.push('status = ?'); params.push(status); }
    if (note !== undefined) { sets.push('note = ?'); params.push(String(note).trim().slice(0, 500) || null); }
    if (!sets.length) return res.status(400).json({ success: false, message: 'Nothing to update' });
    const result = await query(`UPDATE provider_callbacks SET ${sets.join(', ')} WHERE id = ?`, [...params, id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Contact not found' });
    const [contact] = await query(`SELECT ${CALLBACK_COLS} FROM provider_callbacks WHERE id = ?`, [id]);
    res.json({ success: true, contact });
  } catch (error) {
    console.error('❌ admin callbacks update:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// DELETE /api/admin-stats/callbacks/:id — contact déjà appelé
router.delete('/callbacks/:id', requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid id' });
    await ensureCallbacksTable();
    await query('DELETE FROM provider_callbacks WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (error) {
    console.error('❌ admin callbacks delete:', error.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
