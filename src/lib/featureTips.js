// @ts-check
/**
 * « Le saviez-vous ? » de l'accueil : trois fonctions peu visibles, présentées à tour de rôle
 * (une par jour), masquables, avec le choix mémorisé en local.
 */
export const FEATURE_TIPS = ['hand', 'matchups', 'binder'];
export const TIP_KEY = 'rm.tip.v1';

/** @param {Storage | undefined} [storage] */
export function readTipState(storage = globalThis.localStorage) {
  try { const v = JSON.parse(storage.getItem(TIP_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

/** @param {Storage | undefined} [storage] */
export function hideTips(storage = globalThis.localStorage) {
  try { storage.setItem(TIP_KEY, JSON.stringify({ ...readTipState(storage), hidden: true })); } catch { /* ignore */ }
}

/** Astuce du jour (rotation quotidienne), ou null si masquée. */
export function tipOfTheDay(now = Date.now(), state = readTipState()) {
  if (state.hidden) return null;
  return FEATURE_TIPS[Math.floor(now / 864e5) % FEATURE_TIPS.length];
}

// Onglet de « Matchs » demandé par un raccourci (consommé à l'ouverture de la page)
let matchTabIntent = null;
export const setMatchTabIntent = (tab) => { matchTabIntent = tab; };
export const takeMatchTabIntent = () => { const t = matchTabIntent; matchTabIntent = null; return t; };

/** Va à l'historique des matchs. */
export function openPlay(requestOpen) {
  setMatchTabIntent('play');
  requestOpen({ kind: 'page', id: 'matches', tab: 'play' });
}

export function openHistory(requestOpen) {
  setMatchTabIntent('history');
  requestOpen({ kind: 'page', id: 'matches', tab: 'history' });
}

// Deck à montrer dans les statistiques (consommé comme l'onglet)
let matchDeckIntent = null;
export const takeMatchDeckIntent = () => { const d = matchDeckIntent; matchDeckIntent = null; return d; };

/** Va aux statistiques de Matchs (matrice des match-ups). */
export function openMatchups(requestOpen, deckId = null) {
  setMatchTabIntent('stats');
  matchDeckIntent = deckId;
  requestOpen({ kind: 'page', id: 'matches', tab: 'stats' });
}
