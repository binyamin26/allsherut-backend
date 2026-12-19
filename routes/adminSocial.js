const express = require('express');
const router = express.Router();
const requireAdmin = require('../middleware/requireAdmin');

// Stats Facebook + Instagram (API Graph de Meta), lecture seule, reservees a l'admin.
// Secrets Fly: META_PAGE_TOKEN (jeton de Page durable). Optionnels: META_PAGE_ID, META_IG_ID.
const API = 'https://graph.facebook.com/v21.0';
const PAGE_ID = process.env.META_PAGE_ID || '1294943260360754';
const IG_ID = process.env.META_IG_ID || '17841447932839678';
const TTL_MS = 10 * 60 * 1000;
let cache = { at: 0, data: null };

async function graph(path, params = {}) {
  const qs = new URLSearchParams({ ...params, access_token: process.env.META_PAGE_TOKEN });
  const res = await fetch(`${API}${path}?${qs}`);
  const json = await res.json();
  if (!res.ok || json.error) {
    const e = json.error || {};
    throw new Error(e.message || `HTTP ${res.status}`);
  }
  return json;
}

// Une section qui echoue ne doit pas casser les autres : on renvoie { ok:false, error }
async function safe(fn) {
  try { return { ok: true, ...(await fn()) }; } catch (e) { return { ok: false, error: e.message }; }
}

// Serie quotidienne d'une metrique d'insights sur 28 jours : [{date, value}]
async function dailySeries(id, metric, extra = {}) {
  const until = Math.floor(Date.now() / 1000);
  const since = until - 28 * 86400;
  const r = await graph(`/${id}/insights`, { metric, period: 'day', since: String(since), until: String(until), ...extra });
  const vals = r.data?.[0]?.values || [];
  return { series: vals.map(v => ({ date: String(v.end_time).slice(0, 10), value: typeof v.value === 'number' ? v.value : 0 })) };
}

async function facebook() {
  const page = await graph(`/${PAGE_ID}`, { fields: 'name,fan_count,followers_count' });
  // Meta refuse "comments" sans pages_read_user_content : on essaie du plus riche au plus simple
  const FIELD_SETS = [
    'message,created_time,permalink_url,full_picture,reactions.summary(true).limit(0),shares',
    'message,created_time,permalink_url,full_picture,shares',
    'message,created_time,permalink_url',
  ];
  const posts = await safe(async () => {
    let r = null, lastErr = null;
    for (const fields of FIELD_SETS) {
      try { r = await graph(`/${PAGE_ID}/published_posts`, { fields, limit: '20' }); break; }
      catch (e) { lastErr = e; }
    }
    if (!r) throw lastErr;
    return {
      items: (r.data || []).map(p => ({
        id: p.id,
        text: (p.message || '').slice(0, 140),
        at: p.created_time,
        url: p.permalink_url,
        image: p.full_picture || null,
        reactions: p.reactions ? (p.reactions.summary?.total_count || 0) : null,
        shares: p.shares ? (p.shares.count || 0) : 0,
      })),
    };
  });
  const views = await safe(() => dailySeries(PAGE_ID, 'page_media_view'));
  const follows = await safe(() => dailySeries(PAGE_ID, 'page_follows'));
  return {
    name: page.name,
    followers: page.followers_count ?? page.fan_count ?? 0,
    posts,
    views,
    follows,
  };
}

async function instagram() {
  const acc = await graph(`/${IG_ID}`, { fields: 'username,followers_count,follows_count,media_count' });
  const media = await safe(async () => {
    const r = await graph(`/${IG_ID}/media`, {
      fields: 'caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count,thumbnail_url,media_url',
      limit: '20',
    });
    const items = await Promise.all((r.data || []).map(async (m) => {
      // 'views' est la metrique actuelle ; 'reach' = comptes uniques touches. Si indisponible -> null
      let views = null, reach = null;
      try {
        const ins = await graph(`/${m.id}/insights`, { metric: 'views,reach' });
        (ins.data || []).forEach(d => {
          const v = d.values?.[0]?.value ?? null;
          if (d.name === 'views') views = v;
          if (d.name === 'reach') reach = v;
        });
      } catch (e) { /* certaines medias n'ont pas d'insights */ }
      return {
        id: m.id,
        text: (m.caption || '').slice(0, 140),
        at: m.timestamp,
        url: m.permalink,
        type: m.media_product_type || m.media_type,
        image: m.thumbnail_url || m.media_url || null,
        likes: m.like_count || 0,
        comments: m.comments_count || 0,
        views,
        reach,
      };
    }));
    return { items };
  });
  const reach = await safe(() => dailySeries(IG_ID, 'reach'));
  const followerGrowth = await safe(() => dailySeries(IG_ID, 'follower_count'));
  return {
    username: acc.username,
    followers: acc.followers_count || 0,
    following: acc.follows_count || 0,
    mediaCount: acc.media_count || 0,
    media,
    reach,
    followerGrowth,
  };
}

// GET /api/admin-social?refresh=1
router.get('/', requireAdmin, async (req, res) => {
  if (!process.env.META_PAGE_TOKEN) {
    return res.json({ success: false, message: 'META_PAGE_TOKEN non configure' });
  }
  try {
    if (!req.query.refresh && cache.data && Date.now() - cache.at < TTL_MS) {
      return res.json({ success: true, cachedAt: cache.at, ...cache.data });
    }
    const [fb, ig] = await Promise.all([safe(facebook), safe(instagram)]);
    cache = { at: Date.now(), data: { facebook: fb, instagram: ig } };
    res.json({ success: true, cachedAt: cache.at, facebook: fb, instagram: ig });
  } catch (e) {
    console.error('❌ admin-social:', e.message);
    res.status(500).json({ success: false, message: e.message });
  }
});

module.exports = router;
