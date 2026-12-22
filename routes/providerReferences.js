const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { authenticateToken } = require('../middleware/authMiddleware');
const emailService = require('../services/emailService');

const MAX_REFERENCES = 5;
const PHONE_RE = /^(\+972|0)5\d{8}$/;

// =============================================
// Clients de référence d'un prestataire (pour la vérification manuelle / badge « vérifié »).
// PRIVÉ : ces numéros ne sont jamais renvoyés par les routes publiques (search, providers).
// Seul le prestataire connecté les voit (GET), l'admin les reçoit par email (PUT).
// =============================================

// GET /api/provider-references
router.get('/', authenticateToken, async (req, res) => {
  try {
    const rows = await query('SELECT name, phone FROM provider_references WHERE user_id = ? ORDER BY id', [req.user.id]);
    res.json({ success: true, data: { references: rows } });
  } catch (error) {
    console.error('❌ provider-references GET:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// PUT /api/provider-references  { references: [{ name, phone }, ...] }  (remplace la liste, max 5)
router.put('/', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'provider') {
      return res.status(403).json({ success: false, message: 'Providers only' });
    }

    const input = Array.isArray(req.body?.references) ? req.body.references : [];
    const seen = new Set();
    const clean = [];
    for (const r of input) {
      const name = String(r?.name || '').trim().slice(0, 80);
      const phone = String(r?.phone || '').replace(/[\s\-().]/g, '');
      if (name.length < 2 || !PHONE_RE.test(phone) || seen.has(phone)) continue;
      seen.add(phone);
      clean.push({ name, phone });
      if (clean.length >= MAX_REFERENCES) break;
    }

    await query('DELETE FROM provider_references WHERE user_id = ?', [req.user.id]);
    for (const r of clean) {
      await query('INSERT INTO provider_references (user_id, name, phone) VALUES (?, ?, ?)', [req.user.id, r.name, r.phone]);
    }

    if (clean.length > 0) {
      const [u] = await query('SELECT first_name, last_name, phone, email, service_type FROM users WHERE id = ?', [req.user.id]);
      if (u) {
        // Un échec d'email ne doit pas faire échouer l'enregistrement
        emailService.sendProviderReferencesEmail({
          name: `${u.first_name || ''} ${u.last_name || ''}`.trim(),
          phone: u.phone,
          email: u.email,
          serviceType: u.service_type,
          references: clean
        }).catch(err => console.error('❌ references email:', err.message));
      }
    }

    res.json({ success: true, data: { references: clean } });
  } catch (error) {
    console.error('❌ provider-references PUT:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
