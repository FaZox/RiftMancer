// @ts-check
import { t } from './i18n.js';
/**
 * Tournois en rondes suisses, Bo3 (PLAN-jeux-pages.md § 5) : appariements,
 * saisie des résultats 2-0 / 2-1 / 1-2 / 0-2, classement avec départage
 * OMW% (33 % minimum par adversaire) puis GW%.
 *
 * Pur et déterministe (même graine → mêmes appariements) : testé sous Node
 * (tests/swiss.test.mjs).
 */

export const BO3 = ['2-0', '2-1', '1-2', '0-2'];

export const POINTS = { win: 3, draw: 1, loss: 0 };

/** '2-1' → { w: 2, l: 1 } ; null si ce n'est pas un score Bo3. */
export function parseBo3(s) {
  const m = /^(\d+)-(\d+)$/.exec(String(s || ''));
  return m ? { w: +m[1], l: +m[2] } : null;
}

/** '2-1' → 'win' (du point de vue du premier joueur), '1-2' → 'loss', '1-1' → 'draw'. */
export function bo3Result(s) {
  const p = parseBo3(s);
  if (!p) return null;
  return p.w > p.l ? 'win' : p.l > p.w ? 'loss' : 'draw';
}

/** Nombre de rondes proposé selon le nombre de joueurs (point ouvert n° 2). */
export function proposeRounds(n) {
  n = Math.max(2, Math.floor(n) || 2);
  if (n === 2) return 1; // deux joueurs : un seul match, pas trois fois le même
  if (n <= 8) return 3;
  if (n <= 16) return 4;
  return Math.ceil(Math.log2(n));
}

/** Hash déterministe (FNV-1a) : même graine → même « hasard ». */
export const hashSeed = (s) => {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
};

/** Mélange déterministe (Fisher-Yates avec la graine). */
export function shuffleSeed(arr, seed) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = hashSeed(`${seed}|${i}`) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const pairKey = (a, b) => [a, b].sort().join('|');

/**
 * Appariements de la ronde `round` (0-based).
 * @param {Array<{id: string}>} players
 * @param {Array<{a: string, b: string}>} played  matchs déjà joués (dans un sens ou l'autre)
 * @param {Map<string, number>} points  points actuels de chaque joueur
 * @param {number} round
 * @param {string} seed  graine de la soirée (tirage de la ronde 1)
 * @returns {Array<{a: string, b: string|null}>}  b = null → bye
 */
export function pairRound(players, played, points, round, seed = 'soiree') {
  const ids = (players || []).map(p => p.id);
  if (round <= 0) {
    const shuffled = shuffleSeed(ids, seed);
    const pairs = [];
    while (shuffled.length > 1) pairs.push({ a: shuffled.shift(), b: shuffled.shift() });
    if (shuffled.length) pairs.push({ a: shuffled[0], b: null });
    return pairs;
  }
  const playedSet = new Set((played || []).map(m => pairKey(m.a, m.b)));
  const byPts = new Map();
  for (const id of ids) {
    const p = points?.get(id) || 0;
    if (!byPts.has(p)) byPts.set(p, []);
    byPts.get(p).push(id);
  }
  const pairs = [];
  let rest = [];
  for (const [, group] of [...byPts.entries()].sort((x, y) => y[0] - x[0])) {
    const pool = [...group];
    while (pool.length > 1) {
      const a = pool.shift();
      let bi = pool.findIndex(b => !playedSet.has(pairKey(a, b)));
      if (bi < 0) bi = 0; // revanche seulement en dernier recours
      pairs.push({ a, b: pool.splice(bi, 1)[0] });
    }
    if (pool.length) rest.push(pool[0]);
  }
  while (rest.length > 1) {
    const a = rest.shift();
    let bi = rest.findIndex(b => !playedSet.has(pairKey(a, b)));
    if (bi < 0) bi = 0;
    pairs.push({ a, b: rest.splice(bi, 1)[0] });
  }
  if (rest.length) pairs.push({ a: rest[0], b: null });
  return pairs;
}

/**
 * Classement : 3 / 1 / 0 points, tri par points, OMW%, GW%, puis nom.
 * @param {Array<{id: string, name?: string}>} players
 * @param {Array<{a: string, b: string, score: string}>} results  score Bo3 du point de vue de `a`
 */
export function standings(players, results) {
  const st = new Map((players || []).map(p => [p.id, {
    id: p.id, name: p.name || p.id, pts: 0, w: 0, l: 0, d: 0, gw: 0, gl: 0, omw: 0, gwp: 0, /** @type {string[]} */ opp: [],
  }]));
  for (const r of results || []) {
    const p = parseBo3(r.score);
    if (!p || !st.has(r.a) || !st.has(r.b) || r.a === r.b) continue;
    const A = st.get(r.a);
    const B = st.get(r.b);
    const res = p.w > p.l ? 'win' : p.l > p.w ? 'loss' : 'draw';
    A.pts += POINTS[res];
    B.pts += POINTS[res === 'win' ? 'loss' : res === 'loss' ? 'win' : 'draw'];
    if (res === 'win') { A.w++; B.l++; } else if (res === 'loss') { A.l++; B.w++; } else { A.d++; B.d++; }
    A.gw += p.w; A.gl += p.l; B.gw += p.l; B.gl += p.w;
    A.opp.push(r.b); B.opp.push(r.a);
  }
  const rows = [...st.values()];
  for (const row of rows) {
    row.omw = row.opp.length
      ? Math.round(100 * row.opp.reduce((s, oid) => {
        const o = st.get(oid);
        const g = o.gw + o.gl;
        return s + (g > 0 ? Math.max(0.33, o.gw / g) : 0.33);
      }, 0) / row.opp.length)
      : 0;
    row.gwp = (row.gw + row.gl) > 0 ? Math.round(100 * row.gw / (row.gw + row.gl)) : 0;
  }
  rows.sort((a, b) => b.pts - a.pts || b.omw - a.omw || b.gwp - a.gwp || String(a.name).localeCompare(String(b.name), 'fr'));
  return rows;
}

/** Libellé « Suisse · 3 rondes · Bo3 » de l'en-tête Tournois. */
export function formatLabel(rounds) {
  return t('tournois.suisse_rondes_bo3', { n: rounds });
}
