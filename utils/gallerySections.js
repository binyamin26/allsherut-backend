// Sections de galerie : le prestataire peut regrouper ses photos sous des titres
// (ex. "Cuisines", "Avant / Après"). La liste plate `profile_images` reste la référence
// (cartes, recherche, purge, complétude...) ; `gallery_sections` n'est qu'une couche de
// regroupement : [{ title: string, images: [url, ...] }]. title '' = photos sans titre.

const MAX_TITLE_LENGTH = 60;

function parseJson(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; }
}

function cleanTitle(title) {
  return String(title || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH);
}

/**
 * Normalise les sections par rapport à la liste plate :
 *  - ignore les URL qui ne sont plus dans la galerie (et les doublons) ;
 *  - range dans la section sans titre les photos qui ne sont dans aucune section
 *    (galeries existantes d'avant cette fonctionnalité, ajouts sans titre...) ;
 *  - supprime les sections vides.
 */
function normalizeSections(rawSections, rawGallery) {
  const gallery = parseJson(rawGallery);
  const inGallery = new Set(gallery);
  const seen = new Set();
  const sections = [];
  for (const s of parseJson(rawSections)) {
    if (!s || !Array.isArray(s.images)) continue;
    const images = s.images.filter((u) => inGallery.has(u) && !seen.has(u));
    images.forEach((u) => seen.add(u));
    sections.push({ title: cleanTitle(s.title), images });
  }
  const orphans = gallery.filter((u) => !seen.has(u));
  if (orphans.length) {
    let untitled = sections.find((s) => !s.title);
    if (!untitled) { untitled = { title: '', images: [] }; sections.unshift(untitled); }
    untitled.images.push(...orphans);
  }
  return sections.filter((s) => s.images.length > 0);
}

/** Ajoute `url` dans la section `title` (créée si besoin). `rawGallery` = galerie AVANT l'ajout. */
function addImageToSections(rawSections, rawGallery, url, title) {
  const sections = normalizeSections(rawSections, rawGallery);
  const t = cleanTitle(title);
  let target = sections.find((s) => s.title === t);
  if (!target) { target = { title: t, images: [] }; sections.push(target); }
  target.images.push(url);
  return sections;
}

/** Renomme une section ; fusionne si le nouveau titre existe déjà. Renvoie null si introuvable. */
function renameSection(rawSections, rawGallery, oldTitle, newTitle) {
  const sections = normalizeSections(rawSections, rawGallery);
  const from = sections.find((s) => s.title === cleanTitle(oldTitle));
  if (!from) return null;
  const to = cleanTitle(newTitle);
  const other = sections.find((s) => s !== from && s.title === to);
  if (other) { other.images.push(...from.images); sections.splice(sections.indexOf(from), 1); }
  else from.title = to;
  return sections;
}

module.exports = { MAX_TITLE_LENGTH, parseJson, cleanTitle, normalizeSections, addImageToSections, renameSection };
