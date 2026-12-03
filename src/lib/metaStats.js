import { tx } from './i18n.js';
/**
 * Méta « Mon Cercle » (PLAN-jeux-pages.md § 7) : calculée localement, sans
 * réseau, à partir des matchs enregistrés (les siens + ceux des sceaux du
 * Cercle). Pour chaque Légende : présence, victoires, tendance, matchups et
 * la liste type (le deck le plus joué avec cette Légende dans le Cercle).
 * Le volet « Monde » branche une source en ligne étudiée à part (§ 2 du plan) ;
 * tant qu'il n'y en a pas, il affiche « Source à venir ».
 *
 * Pur : testé sous Node (tests/metaStats.test.mjs).
 */

import { matchResult } from './matchStats.js';

export const DAY = 864e5;

/** Seuil de tier : S / A / B / C selon présence et victoires. */
export function tierOf(share, winrate) {
  if (share >= 12 && winrate >= 55) return 'S';
  if (share >= 8 && winrate >= 50) return 'A';
  if (share >= 4) return 'B';
  return 'C';
}

/**
 * @param matches  matchs de l'app (ou du sceau), éventuellement ceux du Cercle
 * @param decks    decks de l'utilisateur
 * @param legendOf id → id de référence de la Légende (canonicalLegend)
 * @param now / windowMs  fenêtre de la tendance (7 jours par défaut)
 */
export function circleMeta({ matches = [], decks = [], legendOf = (id) => id, now = Date.now(), windowMs = 7 * DAY, pastMs = 30 * DAY } = {}) {
  const duels = (matches || [])
    .filter(m => !m.deleted && (!m.mode || m.mode === '1v1') && m.myLegendId)
    .map(m => ({ ...m, myLegendId: legendOf(m.myLegendId), oppLegendId: m.oppLegendId ? legendOf(m.oppLegendId) : null }));
  const total = duels.length;
  const byLegend = new Map();
  for (const m of duels) {
    const r = byLegend.get(m.myLegendId) || { legendId: m.myLegendId, n: 0, w: 0, l: 0, d: 0, mu: new Map(), recent: 0, past: 0 };
    r.n++;
    const res = matchResult(m);
    if (res === 'win') r.w++; else if (res === 'loss') r.l++; else r.d++;
    const t = m.date || m.createdAt || 0;
    if (now - t <= windowMs) r.recent++;
    if (now - t > windowMs && now - t <= pastMs) r.past++;
    if (m.oppLegendId) {
      const mu = r.mu.get(m.oppLegendId) || { opp: m.oppLegendId, w: 0, l: 0, d: 0 };
      if (res === 'win') mu.w++; else if (res === 'loss') mu.l++; else mu.d++;
      r.mu.set(m.oppLegendId, mu);
    }
    byLegend.set(m.myLegendId, r);
  }
  const recentTotal = duels.filter(m => now - (m.date || m.createdAt || 0) <= windowMs).length;
  const pastTotal = duels.filter(m => { const t = now - (m.date || m.createdAt || 0); return t > windowMs && t <= pastMs; }).length;
  const rows = [...byLegend.values()].map(r => {
    const share = total ? (100 * r.n / total) : 0;
    const recentShare = recentTotal ? 100 * r.recent / recentTotal : 0;
    const pastShare = pastTotal ? 100 * r.past / pastTotal : 0;
    const winrate = r.n ? (100 * r.w / r.n) : 0;
    return {
      legendId: r.legendId,
      n: r.n,
      w: r.w,
      l: r.l,
      d: r.d,
      share: +share.toFixed(1),
      winrate: +winrate.toFixed(1),
      trend: +(recentShare - pastShare).toFixed(1),
      matchups: [...r.mu.values()].map(x => ({ ...x, winrate: x.w + x.l + x.d ? +(100 * x.w / (x.w + x.l + x.d)).toFixed(0) : 0 })).sort((a, b) => (b.w + b.l + b.d) - (a.w + a.l + a.d)).slice(0, 5),
      deck: listTypeFor(r.legendId, decks, duels),
      tier: tierOf(share, winrate),
    };
  });
  rows.sort((a, b) => b.share - a.share || b.winrate - a.winrate);
  return rows;
}

/**
 * La liste type d'une Légende : le deck le plus joué avec elle dans le Cercle
 * (deck de l'utilisateur dont la Légende correspond, compté par matchs joués).
 */
export function listTypeFor(legendId, decks, matches) {
  if (!legendId) return null;
  const count = new Map();
  for (const m of matches || []) {
    if (m.deleted || !m.deckId) continue;
    if ((m.myLegendId || '') === legendId) count.set(m.deckId, (count.get(m.deckId) || 0) + 1);
  }
  let best = null;
  let bestN = 0;
  for (const [deckId, n] of count) {
    if (n > bestN) { best = deckId; bestN = n; }
  }
  if (!best) {
    // pas de match avec ce deck : le deck de l'utilisateur porté par cette Légende
    return (decks || []).find(d => !d.deleted && d.legendId === legendId) || null;
  }
  return (decks || []).find(d => d.id === best) || null;
}

/** Libellé de la source, comme dans la maquette. */
export function circleSourceLabel(n) {
  return tx('Source : tes matchs + ceux du Cercle (sceaux reçus) · {n} parties', { n });
}

export const mondePlaceholder = () => tx('Source à venir : l’étude des sources en ligne (PLAN § 2) décidera de la méta Monde.');
