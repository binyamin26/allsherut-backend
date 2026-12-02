const jwt = require('jsonwebtoken');
const { query } = require('../config/database');

// Accès réservé : users.role = 'admin' OU email listé dans la variable ADMIN_EMAILS (séparés par des virgules)
const adminEmails = () =>
  (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map(e => e.trim().toLowerCase())
    .filter(Boolean);

// true si la requête porte le token d'un admin valide (sans répondre) — sert à dispenser l'admin des limites anti-spam
const isAdminRequest = async (req) => {
  const token = (req.headers['authorization'] || '').split(' ')[1];
  if (!token) return false;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const rows = await query('SELECT id, email, role FROM users WHERE id = ?', [decoded.userId || decoded.id]);
    const u = rows[0];
    return !!u && (u.role === 'admin' || adminEmails().includes(String(u.email).toLowerCase()));
  } catch (e) {
    return false;
  }
};

const requireAdmin = (req, res, next) => {
  const token = (req.headers['authorization'] || '').split(' ')[1];
  if (!token) return res.status(401).json({ success: false, message: 'Unauthorized' });
  jwt.verify(token, process.env.JWT_SECRET, async (err, decoded) => {
    if (err) return res.status(403).json({ success: false, message: 'Invalid token' });
    try {
      const userId = decoded.userId || decoded.id;
      const rows = await query('SELECT id, email, role FROM users WHERE id = ?', [userId]);
      const u = rows[0];
      if (!u || !(u.role === 'admin' || adminEmails().includes(String(u.email).toLowerCase()))) {
        return res.status(403).json({ success: false, message: 'Forbidden' });
      }
      req.user = u;
      next();
    } catch (e) {
      console.error('❌ requireAdmin:', e.message);
      res.status(500).json({ success: false });
    }
  });
};

module.exports = requireAdmin;
module.exports.isAdminRequest = isAdminRequest;
