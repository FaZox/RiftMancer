import { tx } from './i18n.js';
/**
 * Elo du Cercle (PLAN-jeux-pages.md § 4) : classement calculé de façon
 * déterministe et identique sur chaque appareil, à partir des matchs joués
 * entre les membres du Cercle (les siens + ceux reçus dans les sceaux).
 * Aucun serveur : chaque appareil rejoue la même liste de matchs dans le même
 * ordre (date, puis id) et obtient le même classement.
 *
 * Pur : testé sous Node (tests/elo.test.mjs).
 */

export const ELO_K = 32;

export const ELO_START = 1500;

/** Clé localStorage de la remise à zéro manuelle de l'Elo (voyage dans le sceau). */
export const ELO_RESET_KEY = 'rf_elo_reset';

export function readEloReset(storage = globalThis.localStorage) {
  try {
    const v = Number(storage?.getItem(ELO_RESET_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch { return null; }
}

export function writeEloReset(at, storage = globalThis.localStorage) {
  try {
    if (at) storage?.setItem(ELO_RESET_KEY, String(at));
    else storage?.removeItem(ELO_RESET_KEY);
  } catch { /* stockage indisponible */ }
}

/** Probabilité attendue de A contre B (formule Elo standard). */
export function expectedScore(ra, rb) {
  return 1 / (1 + Math.pow(10, (rb - ra) / 400));
}

const RESULT_SCORE = { win: 1, loss: 0, draw: 0.5 };

/**
 * Classement Elo.
 * @param {Array<{id: string, name?: string}>} players  membres du Cercle
 * @param {Array} matches  [{ id?, date, me, opp, result }] — result du point de vue de `me`
 * @param {{ resetAt?: number|null }} [opts]  seuls les matchs à date >= resetAt comptent
 * @returns {Map<string, {id, name, elo, hist: number[], w, l, d, streak}>}
 */
export function computeLadder(players, matches, { resetAt = null } = {}) {
  const byId = new Map((players || []).map(p => [p.id, {
    id: p.id, name: p.name || p.id, elo: ELO_START, hist: [], w: 0, l: 0, d: 0, streak: 0,
  }]));
  const live = (matches || [])
    .filter(m => m && !m.deleted && byId.has(m.me) && byId.has(m.opp) && m.me !== m.opp)
    .filter(m => resetAt == null || (m.date || 0) >= resetAt)
    .sort((a, b) => (a.date || 0) - (b.date || 0) || String(a.id || '').localeCompare(String(b.id || '')));
  for (const m of live) {
    const A = byId.get(m.me);
    const B = byId.get(m.opp);
    const s = RESULT_SCORE[m.result] ?? 0.5;
    const ea = expectedScore(A.elo, B.elo);
    A.elo = Math.round(A.elo + ELO_K * (s - ea));
    B.elo = Math.round(B.elo + ELO_K * ((1 - s) - (1 - ea)));
    if (m.result === 'win') { A.w++; B.l++; A.streak++; B.streak = 0; }
    else if (m.result === 'loss') { A.l++; B.w++; B.streak++; A.streak = 0; }
    else { A.d++; B.d++; A.streak = 0; B.streak = 0; }
    A.hist.push(A.elo);
    B.hist.push(B.elo);
  }
  return byId;
}

/**
 * Bilan direct entre deux joueurs : [victoires de a, victoires de b], ou null
 * s'ils ne se sont jamais affrontés. Les matchs sont lus dans les deux sens.
 */
export function h2h(matches, a, b) {
  let w = 0;
  let l = 0;
  for (const m of matches || []) {
    if (!m || m.deleted) continue;
    if (m.me === a && m.opp === b) { if (m.result === 'win') w++; else if (m.result === 'loss') l++; }
    else if (m.me === b && m.opp === a) { if (m.result === 'win') l++; else if (m.result === 'loss') w++; }
  }
  return (w + l) > 0 ? [w, l] : null;
}

/**
 * La némésis de `meId` : l'adversaire contre qui son bilan est le pire,
 * avec au moins `minGames` matchs joués contre lui.
 */
export function nemesis(matches, meId, minGames = 3) {
  const against = new Map();
  for (const m of matches || []) {
    if (!m || m.deleted || m.me !== meId) continue;
    const o = against.get(m.opp) || { opp: m.opp, n: 0, w: 0, l: 0, d: 0 };
    o.n++;
    if (m.result === 'win') o.w++; else if (m.result === 'loss') o.l++; else o.d++;
    against.set(m.opp, o);
  }
  let worst = null;
  for (const r of against.values()) {
    if (r.n < minGames) continue;
    const wr = r.w / r.n;
    if (!worst || wr < worst.wr) worst = { ...r, wr };
  }
  return worst;
}

/** Points d'une courbe (sparkline) pour un historique d'Elo, sur une viewBox 60x20. */
export function sparkPoints(hist, w = 60, h = 20) {
  const list = (hist || []).slice(-12);
  if (list.length < 2) return '';
  const mn = Math.min(...list);
  const mx = Math.max(...list);
  return list.map((v, i) => `${((i / (list.length - 1)) * w).toFixed(1)},${(h - 2 - ((v - mn) / (mx - mn || 1)) * (h - 4)).toFixed(1)}`).join(' ');
}

/** Message de la remise à zéro (bouton du Cercle). */
export const eloResetLabel = () => tx('↺ Remettre l’Elo à zéro');
