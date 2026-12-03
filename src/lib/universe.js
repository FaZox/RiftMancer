/**
 * Les deux univers de l'app (PLAN-jeux-arene.md, lot 1) : « collection »
 * (design actuel, or + bleu nuit) et « jeux » (identité Arène, carbone + cyan).
 *
 *   - rf_universe            univers actif ('collection' au premier lancement)
 *   - rf_last_tab_collection dernier onglet vu côté Collection
 *   - rf_last_tab_jeux       dernier onglet vu côté Jeux
 *
 * Pur (testé dans tests/universe.test.mjs) : aucun accès React ici.
 */

export const UNIVERSE_KEY = 'rf_universe';
export const LAST_TAB_KEY = { collection: 'rf_last_tab_collection', jeux: 'rf_last_tab_jeux' };

export const UNIVERSES = ['collection', 'jeux'];

/** Onglets de chaque univers, PC (la barre latérale / la barre Arène). */
export const TABS_PC = {
  collection: ['cards', 'collection', 'wishlist', 'value', 'scan', 'boxes', 'loans', 'trades', 'settings'],
  // PLAN-jeux-pages.md § 1 : QG · Decks · Matchs + les 5 pages des maquettes (arene-pages.html)
  jeux: ['qg', 'decks', 'matches', 'tournois', 'meta', 'actus', 'codex', 'cercle'],
};

/**
 * Onglets de chaque univers, téléphone (barre du bas, PLAN-mobile-univers.md § 1) :
 * la bascule d'univers est en haut à droite, chaque barre garde « Plus »
 * (commun aux deux univers) ; Boîtes passe dans « Plus ».
 */
export const TABS_MOBILE = {
  collection: ['collection', 'cards', 'scan', 'value', 'more'],
  jeux: ['qg', 'decks', 'table', 'matches', 'more'],
};
/** Onglets présents dans les deux univers (n'entraînent jamais de bascule). */
export const SHARED_TABS = ['more', 'settings'];

/** Valeur lue → univers valide ('collection' au premier lancement, valeurs inconnues idem). */
export function normalizeUniverse(v) {
  return v === 'jeux' ? 'jeux' : 'collection';
}

export function readUniverse(storage = globalThis.localStorage) {
  try { return normalizeUniverse(storage?.getItem(UNIVERSE_KEY)); } catch { return 'collection'; }
}

export function writeUniverse(u, storage = globalThis.localStorage) {
  try { storage?.setItem(UNIVERSE_KEY, normalizeUniverse(u)); } catch { /* stockage indisponible */ }
}

/** Dernier onglet mémorisé d'un univers (null si jamais vu). */
export function readLastTab(universe, storage = globalThis.localStorage) {
  try { return storage?.getItem(LAST_TAB_KEY[normalizeUniverse(universe)]) || null; } catch { return null; }
}

export function writeLastTab(universe, tab, storage = globalThis.localStorage) {
  try { storage?.setItem(LAST_TAB_KEY[normalizeUniverse(universe)], String(tab)); } catch { /* ignore */ }
}

/**
 * L'univers auquel appartient un onglet ('decks' et 'matches' vivent côté Jeux,
 * 'scan' côté Collection…). null pour un onglet inconnu.
 */
export function tabUniverse(tab) {
  if (SHARED_TABS.includes(tab)) return null;
  if (TABS_PC.jeux.includes(tab) || TABS_MOBILE.jeux.includes(tab)) return 'jeux';
  if (TABS_PC.collection.includes(tab) || TABS_MOBILE.collection.includes(tab)) return 'collection';
  return null;
}

/** Le premier onglet d'un univers (où l'on arrive en basculant). */
export function defaultTab(universe, { mobile = false } = {}) {
  return (mobile ? TABS_MOBILE : TABS_PC)[normalizeUniverse(universe)][0];
}
