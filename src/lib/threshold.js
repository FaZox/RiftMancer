// @ts-check
import { groupKey } from './cardsBrowser.js';
import { getMatcher } from './cardMatcher.js';

/**
 * Écran d'ouverture « Le Seuil » (PLAN-ouverture-seuil.md, PLAN-mobile-univers.md § 2) :
 * logique pure, testée dans tests/threshold.test.mjs.
 *
 *   - rf_seuil_skip       '1' = ne plus montrer l'écran (case « Ouvrir directement sur mon dernier univers »)
 *   - recentDistinct      les n derniers ajouts, une seule fois par carte (variantes regroupées)
 *   - shouldShowThreshold  la règle « afficher ou non » au démarrage
 */

export const SEUIL_SKIP_KEY = 'rf_seuil_skip';

export function readSkip(storage = globalThis.localStorage) {
  try { return storage?.getItem(SEUIL_SKIP_KEY) === '1'; } catch { return false; }
}

export function writeSkip(skip, storage = globalThis.localStorage) {
  try {
    if (skip) storage?.setItem(SEUIL_SKIP_KEY, '1');
    else storage?.removeItem(SEUIL_SKIP_KEY);
  } catch { /* ignore */ }
}

/**
 * Les n derniers ajouts (copies triées par createdAt décroissant), une seule fois
 * par carte : les impressions d'une même carte (groupKey) ne comptent qu'une fois.
 * @returns [{ cardId, at, quantity }] — moins de n s'il y a moins de cartes.
 */
export function recentDistinct(copies, getCardData = (id) => getMatcher().getCardData(id), n = 5) {
  const live = (copies || [])
    .filter(c => c && !c.deleted && c.createdAt && c.cardId)
    .sort((a, b) => b.createdAt - a.createdAt);
  const seen = new Set();
  const out = [];
  for (const c of live) {
    const card = getCardData(c.cardId);
    if (!card) continue;
    const k = groupKey(card);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ cardId: c.cardId, at: c.createdAt, quantity: c.quantity || 1 });
    if (out.length >= n) break;
  }
  return out;
}

export const SEUIL_LAST_KEY = 'rf_seuil_last';

/** Jour local AAAA-MM-JJ. */
export function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function readLastShown(storage = globalThis.localStorage) {
  try { return storage?.getItem(SEUIL_LAST_KEY) || null; } catch { return null; }
}

export function markShownToday(storage = globalThis.localStorage, today = dayKey()) {
  try { storage?.setItem(SEUIL_LAST_KEY, today); } catch { /* ignore */ }
}

/**
 * Faut-il montrer l'écran de choix au démarrage ? Non si la case est cochée,
 * s'il n'y a aucune carte (Welcome / NoCards passent avant), si l'app est
 * ouverte par une demande précise (navRequest, lien interne…), ou s'il a déjà
 * été affiché aujourd'hui (lastShown === today : une fois par jour).
 */
export function shouldShowThreshold({ skip = false, hasCards = false, pendingNav = false, lastShown = null, today = null } = {}) {
  if (lastShown && today && lastShown === today) return false;
  return !skip && hasCards && !pendingNav;
}
