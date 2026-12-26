// @ts-check
/**
 * « Quel deck jouer samedi ? » (archive/maquettes/PLAN-quel-deck.md) : la chance
 * de gagner de chacun de mes decks contre les adversaires attendus.
 * Pur (aucun React, aucune lecture réseau), testé sous Node
 * (tests/expectedScore.test.mjs).
 */
import { circleMeta, DAY } from './metaStats.js';
import { SMALL_SAMPLE, computeStats } from './matchStats.js';
import { legendKey, winRateOf } from './worldMeta.js';
import { ME_ID } from './cercle.js';

/** Poids du point de départ, en nombre de matchs. */
export const PRIOR_WEIGHT = SMALL_SAMPLE;
/** Présence minimale (%) pour qu'une Légende puisse être « le point faible ». */
export const WEAK_SHARE = 3;

/**
 * Terrain d'une soirée : les Légendes jouées par les AUTRES joueurs du Cercle
 * sur 30 jours. `matches` = matchs au format du Cercle ({ me, opp, myLegendId,
 * oppLegendId, date }). → [{ legendId, share }]
 */
export function circleField(matches, { legendOf = (id) => id, now = Date.now(), pastMs = 30 * DAY } = /** @type {any} */ ({})) {
  const sides = [];
  for (const m of matches || []) {
    if (!m || m.deleted || now - (m.date || m.createdAt || 0) > pastMs) continue;
    if (m.me && m.me !== ME_ID && m.myLegendId) sides.push({ myLegendId: m.myLegendId, date: m.date });
    if (m.opp !== ME_ID && m.oppLegendId) sides.push({ myLegendId: m.oppLegendId, date: m.date });
  }
  return circleMeta({ matches: sides, legendOf, now }).map(r => ({ legendId: r.legendId, share: r.share }));
}

/** Terrain d'un tournoi : la présence dans le monde (parts 0..1 → %). `idOfName` : nom → id du catalogue ou null. */
export function worldField(byZone, idOfName) {
  return (byZone?.ALL?.legends || [])
    .filter(l => l.share > 0)
    .map(l => ({ legendId: idOfName(l.name) || null, name: l.name, share: 100 * l.share }))
    .sort((a, b) => b.share - a.share);
}

/** Parties fictives au taux moyen : un petit échantillon ne donne plus 0 % ou 100 %. */
const WORLD_PRIOR = 100;

/**
 * Taux de victoire du monde par Légende (zones cumulées, seuils de winRateOf) : Map(id → taux 0..1).
 * OpenRift ne publie que les mieux classés, qui gagnent tous plus d'une fois sur deux : chaque
 * taux est donc recentré sur la moyenne de l'échantillon (moyenne = 50 %).
 */
export function worldRates(winRates, idOfName) {
  const byKey = new Map();
  for (const zone of Object.values(winRates || {})) {
    for (const l of zone?.legends || []) {
      const k = legendKey(l.name);
      const r = byKey.get(k) || { name: l.name, n: 0, w: 0, l: 0, d: 0 };
      r.n += l.n || 0; r.w += l.w || 0; r.l += l.l || 0; r.d += l.d || 0;
      byKey.set(k, r);
    }
  }
  const out = new Map();
  const all = { w: 0, games: 0 };
  for (const r of byKey.values()) { all.w += r.w + r.d / 2; all.games += r.w + r.l + r.d; }
  const mean = all.games ? all.w / all.games : 0.5;
  for (const r of byKey.values()) {
    const id = winRateOf(r) == null ? null : idOfName(r.name);
    if (!id) continue;
    const games = r.w + r.l + r.d;
    out.set(id, 0.5 + (r.w + r.d / 2 + WORLD_PRIOR * mean) / (games + WORLD_PRIOR) - mean);
  }
  return out;
}

/**
 * @param deck    — { legendId } (id de référence de la Légende)
 * @param field   [{ legendId, share (%), name? }] ; ce qui manque à 100 % compte pour 50 %
 * @param matrix  computeStats(matchs de ce deck).matrix
 * @param worldWr (legendId adverse) → son taux de victoire dans le monde (0..1) ou null
 * → null sans terrain, sinon { score, n, small, worldUsed, rows, weak: row | null }
 *   row = { legendId, name, share, n, p }
 *
 * Chaque matchup : (victoires + nuls/2 + K × départ) / (matchs + K), départ =
 * 1 − taux du monde de l'adversaire quand il existe, sinon 50 %.
 */
export function expectedScore(deck, field, matrix, worldWr = (...args) => null) {
  const list = (field || []).filter(f => f && f.share > 0);
  if (!deck?.legendId || !list.length) return null;
  let worldUsed = false;
  const rows = list.map(f => {
    const rec = f.legendId ? matrix?.cell(deck.legendId, f.legendId) : null;
    const n = rec?.n || 0;
    const rate = f.legendId ? worldWr(f.legendId) : null;
    if (rate != null) worldUsed = true;
    const prior = rate == null ? 0.5 : 1 - rate;
    const p = ((rec?.win || 0) + (rec?.draw || 0) / 2 + PRIOR_WEIGHT * prior) / (n + PRIOR_WEIGHT);
    return { legendId: f.legendId || null, name: f.name || null, share: f.share, n, p };
  });
  const listed = rows.reduce((s, r) => s + r.share, 0);
  const others = Math.max(0, 100 - listed);
  const score = (rows.reduce((s, r) => s + r.share * r.p, 0) + others * 0.5) / (listed + others);
  const weak = rows
    .filter(r => r.legendId && r.share >= WEAK_SHARE && r.p < 0.495)
    .sort((a, b) => a.p - b.p || b.share - a.share)[0] || null;
  const n = rows.reduce((s, r) => s + r.n, 0);
  return { score, n, small: n < SMALL_SAMPLE, worldUsed, rows, weak };
}

/**
 * Mes decks du meilleur au moins bon contre ce terrain : [{ deck, result }] (decks sans Légende,
 * ou refusés par `playable`, écartés). Un deck sans match contre ce terrain (`result.n` = 0) n'a pas
 * de score propre : il passe après ceux qui en ont un, et l'écran n'affiche pas de pourcentage.
 */
export function rankDecks({ decks = [], matches = [], field = [], worldWr, legendOf = (id) => id, playable = (deck) => !!deck } = /** @type {any} */ ({})) {
  return (decks || [])
    .filter(d => d && !d.deleted && d.legendId && playable(d))
    .map(deck => {
      const { matrix } = computeStats((matches || []).filter(m => m.deckId === deck.id), { legendOf });
      return { deck, result: expectedScore({ ...deck, legendId: legendOf(deck.legendId) }, field, matrix, worldWr) };
    })
    .filter(r => r.result)
    .sort((a, b) => Number(b.result.n > 0) - Number(a.result.n > 0) || b.result.score - a.result.score || b.result.n - a.result.n || String(a.deck.name).localeCompare(String(b.deck.name), 'fr'));
}
