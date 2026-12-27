const express = require('express');
const { createSign } = require('crypto');
const router = express.Router();
const requireAdmin = require('../middleware/requireAdmin');
const { query } = require('../config/database');
const { notTestUserSql } = require('../utils/testAccounts');

// Trafic du site (Google Analytics 4) + presence Google (Search Console), lecture seule, admin uniquement.
// Secret Fly: GOOGLE_SA_KEY_B64 = cle JSON du compte de service (lecture seule GA4 + GSC) encodee en base64.
const GA4_PROPERTY = process.env.GA4_PROPERTY_ID || '520793453';
const GSC_SITE = process.env.GSC_SITE || 'https://allsherut.com/';
const TTL_MS = 10 * 60 * 1000;
const cache = new Map();

let keyCache = null;
function getKey() {
  if (!keyCache) {
    if (!process.env.GOOGLE_SA_KEY_B64) throw new Error('GOOGLE_SA_KEY_B64 non configure');
    keyCache = JSON.parse(Buffer.from(process.env.GOOGLE_SA_KEY_B64, 'base64').toString('utf8'));
  }
  return keyCache;
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const tokens = {};
async function token(scope) {
  const t = tokens[scope];
  if (t && t.exp > Date.now() + 60000) return t.value;
  const key = getKey();
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: key.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const sig = createSign('RSA-SHA256').update(unsigned).sign(key.private_key).toString('base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('Jeton Google refuse');
  tokens[scope] = { value: j.access_token, exp: Date.now() + 3500 * 1000 };
  return j.access_token;
}

async function ga(body) {
  const tk = await token('https://www.googleapis.com/auth/analytics.readonly');
  const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${GA4_PROPERTY}:runReport`, {
    method: 'POST', headers: { authorization: `Bearer ${tk}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`GA4 ${r.status}: ${j.error?.message || ''}`);
  return j.rows || [];
}

async function gsc(body) {
  const tk = await token('https://www.googleapis.com/auth/webmasters.readonly');
  const r = await fetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(GSC_SITE)}/searchAnalytics/query`, {
    method: 'POST', headers: { authorization: `Bearer ${tk}`, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`GSC ${r.status}: ${j.error?.message || ''}`);
  return j.rows || [];
}

async function safe(fn) {
  try { return { ok: true, ...(await fn()) }; } catch (e) { return { ok: false, error: e.message }; }
}

const num = (v) => Number(v || 0);
const dim = (r, i) => r.dimensionValues[i].value;
const met = (r, i) => num(r.metricValues[i].value);
const fmtDay = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem' }).format(d);
const day = (off) => fmtDay(new Date(Date.now() + off * 86400000));

async function analytics(days) {
  const cur = { startDate: `${days}daysAgo`, endDate: 'yesterday' };
  const prev = { startDate: `${days * 2}daysAgo`, endDate: `${days + 1}daysAgo` };
  const M = ['activeUsers', 'newUsers', 'sessions', 'screenPageViews', 'averageSessionDuration', 'engagementRate'].map((name) => ({ name }));
  const [tCur, tPrev, daily, pages, channels, sources, devices, cities] = await Promise.all([
    ga({ dateRanges: [cur], metrics: M }),
    ga({ dateRanges: [prev], metrics: M }),
    ga({ dateRanges: [cur], dimensions: [{ name: 'date' }], metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'screenPageViews' }], orderBys: [{ dimension: { dimensionName: 'date' } }] }),
    ga({ dateRanges: [cur], dimensions: [{ name: 'pagePath' }], metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }, { name: 'userEngagementDuration' }], orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }], limit: 25 }),
    ga({ dateRanges: [cur], dimensions: [{ name: 'sessionDefaultChannelGroup' }], metrics: [{ name: 'sessions' }, { name: 'activeUsers' }], orderBys: [{ metric: { metricName: 'sessions' }, desc: true }], limit: 10 }),
    ga({ dateRanges: [cur], dimensions: [{ name: 'sessionSource' }], metrics: [{ name: 'sessions' }], orderBys: [{ metric: { metricName: 'sessions' }, desc: true }], limit: 10 }),
    ga({ dateRanges: [cur], dimensions: [{ name: 'deviceCategory' }], metrics: [{ name: 'sessions' }] }),
    ga({ dateRanges: [cur], dimensions: [{ name: 'city' }], metrics: [{ name: 'activeUsers' }], orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }], limit: 10 }),
  ]);
  const totals = (rows) => {
    const r = rows[0];
    if (!r) return { users: 0, newUsers: 0, sessions: 0, views: 0, avgSession: 0, engagement: 0 };
    return { users: met(r, 0), newUsers: met(r, 1), sessions: met(r, 2), views: met(r, 3), avgSession: met(r, 4), engagement: met(r, 5) };
  };
  return {
    totals: totals(tCur),
    previous: totals(tPrev),
    daily: daily.map((r) => ({ date: `${dim(r, 0).slice(0, 4)}-${dim(r, 0).slice(4, 6)}-${dim(r, 0).slice(6, 8)}`, users: met(r, 0), sessions: met(r, 1), views: met(r, 2) })),
    pages: pages.map((r) => {
      const users = met(r, 1);
      return { path: dim(r, 0), views: met(r, 0), users, avgTime: users ? Math.round(met(r, 2) / users) : 0 };
    }),
    channels: channels.map((r) => ({ name: dim(r, 0), sessions: met(r, 0), users: met(r, 1) })),
    sources: sources.map((r) => ({ name: dim(r, 0), sessions: met(r, 0) })),
    devices: devices.map((r) => ({ name: dim(r, 0), sessions: met(r, 0) })),
    cities: cities.map((r) => ({ name: dim(r, 0), users: met(r, 0) })),
  };
}

async function searchConsole(days) {
  // Search Console : donnees completes jusqu'a J-3
  const range = { startDate: day(-3 - days + 1), endDate: day(-3) };
  const [byDay, queries, pages] = await Promise.all([
    gsc({ ...range, dimensions: ['date'], rowLimit: 500 }),
    gsc({ ...range, dimensions: ['query'], rowLimit: 25 }),
    gsc({ ...range, dimensions: ['page'], rowLimit: 1000 }),
  ]);
  // Totaux depuis la serie par jour (les lignes par requete omettent les requetes anonymisees)
  const sum = (k) => byDay.reduce((a, r) => a + r[k], 0);
  const clicks = sum('clicks');
  const impressions = sum('impressions');
  const row = (r) => ({ key: r.keys[0], clicks: r.clicks, impressions: r.impressions, position: Math.round(r.position * 10) / 10 });
  return {
    range,
    totals: { clicks, impressions, ctr: impressions ? clicks / impressions : 0 },
    daily: byDay.map((r) => ({ date: r.keys[0], clicks: r.clicks, impressions: r.impressions })),
    queries: queries.map(row),
    pages: pages.slice(0, 15).map(row),
    servicePages: pages.filter((r) => r.keys[0].includes('/services/')).map(row),
  };
}

// Prestataires actifs et verifies par metier (hors comptes de test), pour reperer les pages vues sans offre.
async function providerCounts() {
  const rows = await query(
    `SELECT sp.service_type AS type, COUNT(*) AS n FROM service_providers sp JOIN users u ON u.id = sp.user_id
      WHERE sp.is_active = TRUE AND sp.verification_status = 'verified' AND ${notTestUserSql('u')}
      GROUP BY sp.service_type`
  );
  return { counts: Object.fromEntries(rows.map((r) => [r.type, num(r.n)])) };
}

// GET /api/admin-traffic?days=30&refresh=1
router.get('/', requireAdmin, async (req, res) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 7), 90);
    const hit = cache.get(days);
    if (!req.query.refresh && hit && Date.now() - hit.at < TTL_MS) {
      return res.json({ success: true, cachedAt: hit.at, ...hit.data });
    }
    const [a, g, p] = await Promise.all([safe(() => analytics(days)), safe(() => searchConsole(days)), safe(providerCounts)]);
    const data = { days, analytics: a, search: g, providers: p };
    cache.set(days, { at: Date.now(), data });
    res.json({ success: true, cachedAt: Date.now(), ...data });
  } catch (e) {
    console.error('❌ admin-traffic:', e.message);
    res.status(500).json({ success: false, message: e.message });
  }
});

module.exports = router;
