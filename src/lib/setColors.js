// @ts-check
/**
 * Couleurs de l'univers Collection (PLAN-collection-ecrin.md § 4.1 / § 4.2) :
 *   - une couleur par extension (hexagones de la Salle du trésor, noms, page d'extension) ;
 *   - la couleur du domaine d'une carte (halo de la pièce maîtresse).
 * Pur (testé dans tests/setColors.test.mjs).
 */
export const SET_COLORS = {
  OGN: '#e2463a', // Origins
  OGS: '#e8c973', // Proving Grounds
  RAD: '#5fb0ff', // Radiance
  SFD: '#3fd394', // Spiritforged
  UNL: '#b48cff', // Unleashed
  VEN: '#ff6b8a', // Vendetta
};
export const DEFAULT_SET_COLOR = '#e8c973';

/** Couleur d'une extension (or pour une extension inconnue). */
export function setColor(code) {
  return SET_COLORS[String(code || '').toUpperCase()] || DEFAULT_SET_COLOR;
}

/** Couleurs officielles des 6 domaines (mêmes valeurs que tailwind.config.js → domain.*). */
export const DOMAIN_COLORS = {
  fury: '#e2463a', calm: '#3fb27f', mind: '#3a8fd9', body: '#e8863a', chaos: '#9b5de5', order: '#e3c04a',
};

/** Couleur du premier domaine d'une carte (or si aucun). */
export function domainColor(card) {
  const d = card?.domains?.[0] || card?.domain;
  return DOMAIN_COLORS[d] || DEFAULT_SET_COLOR;
}
