const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const emailService = require('../services/emailService');

// Anti-spam : chaque envoi déclenche un email à l'admin
const leadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' }
});

// =============================================
// POST /api/provider-leads
// Formulaire court de la page /join : nom, téléphone, email, domaine.
// Ne crée PAS de compte : envoie seulement un email à l'admin (étape 1 ; l'étape 2 = AuthModal).
// =============================================
router.post('/', leadLimiter, async (req, res) => {
  try {
    const { name, phone, email, serviceType, serviceLabel, language, website } = req.body || {};

    // Champ piège invisible pour les robots : on répond OK sans rien envoyer
    if (website) return res.json({ success: true, message: 'OK' });

    const errors = [];
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPhone = String(phone || '').replace(/[\s\-().]/g, '');
    const cleanService = String(serviceType || '').trim();

    if (cleanName.length < 2 || cleanName.length > 80) errors.push({ field: 'name' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 120) errors.push({ field: 'email' });
    if (!/^(\+972|0)5\d{8}$/.test(cleanPhone)) errors.push({ field: 'phone' });
    if (!/^[a-z_]{2,40}$/.test(cleanService)) errors.push({ field: 'serviceType' });

    if (errors.length > 0) {
      return res.status(400).json({ success: false, message: 'Invalid data', errors });
    }

    const result = await emailService.sendProviderLeadEmail({
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      serviceType: cleanService,
      serviceLabel: String(serviceLabel || '').slice(0, 80),
      language: String(language || '').slice(0, 5)
    });

    if (!result.success) {
      console.error('❌ Provider lead email failed:', result.error);
      return res.status(500).json({ success: false, message: 'Email could not be sent' });
    }

    console.log(`✅ Provider lead: ${cleanName} / ${cleanPhone} / ${cleanService}`);
    return res.json({ success: true, message: 'OK' });
  } catch (error) {
    console.error('❌ Provider lead error:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
