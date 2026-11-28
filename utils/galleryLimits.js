// Nombre max de photos en galerie par service.
// A garder synchronise avec src/data/galleryLimits.js (frontend)
const DEFAULT_GALLERY_LIMIT = 15;
const LARGE_GALLERY_LIMIT = 50;

// Metiers tres visuels (portfolio) : limite elargie
const LARGE_GALLERY_SERVICES = [
  'contractor', 'painting', 'carpentry', 'drywall', 'aluminum', 'glass_works', 'metalwork',
  'gardening', 'cleaning', 'event_decoration', 'photographer', 'pastry', 'catering', 'private_chef',
  'waterproofing', 'handyman', 'event_equipment_rental', 'event_food_stands', 'event_entertainment',
  'dj', 'security_cameras', 'smart_home', 'audio_systems', 'networking', 'home_organization', 'moving',
];

const getGalleryLimit = (serviceType) =>
  LARGE_GALLERY_SERVICES.includes(serviceType) ? LARGE_GALLERY_LIMIT : DEFAULT_GALLERY_LIMIT;

module.exports = { getGalleryLimit, DEFAULT_GALLERY_LIMIT, LARGE_GALLERY_LIMIT, LARGE_GALLERY_SERVICES };
