// @ts-check
/**
 * « Rétrospective » : l'année du joueur (cartes ajoutées, pièce de l'année, domaine et extension favoris, matchs,
 * valeur) en quelques écrans. Fonctions pures : seules des données enregistrées comptent, rien n'est estimé.
 */
import { recentAdds } from './collectionStats.js';
import { record, matchResult } from './matchStats.js';

const yearOf = (t) => new Date(t).getFullYear();
const top = (map) => [...map].sort((a, b) => b[1] - a[1] || (String(a[0]) < String(b[0]) ? -1 : 1))[0] || null;
const bump = (map, key, n = 1) => { if (key != null && key !== '') map.set(key, (map.get(key) || 0) + n); };
const whenOf = (m) => new Date(m.date || m.createdAt || 0).getTime();

/** Année à raconter : l'année en cours, ou la précédente en janvier. */
export const retroYear = (now = Date.now()) => { const d = new Date(now); return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(); };

/** Années qui ont au moins une carte ajoutée ou un match, la plus récente d'abord. */
export function retroYears(copies, matches, now = Date.now()) {
  const years = new Set();
  for (const c of copies || []) if (c && !c.deleted && c.createdAt) years.add(yearOf(c.createdAt));
  for (const m of matches || []) if (m && !m.deleted && whenOf(m)) years.add(yearOf(whenOf(m)));
  return [...years].filter(y => y > 2000 && y <= yearOf(now)).sort((a, b) => b - a);
}

/** Plus longue suite de victoires, dans l'ordre des dates. */
export function bestStreak(matches) {
  let best = 0; let run = 0;
  for (const m of [...matches].sort((a, b) => whenOf(a) - whenOf(b))) {
    run = matchResult(m) === 'win' ? run + 1 : 0;
    if (run > best) best = run;
  }
  return best;
}

function collectionPart(copies, year, cardOf, priceOf) {
  const all = (copies || []).filter(c => c && !c.deleted && c.createdAt && cardOf(c.cardId));
  const mine = all.filter(c => yearOf(c.createdAt) === year);
  if (!mine.length) return null;
  const before = new Set(all.filter(c => yearOf(c.createdAt) < year).map(c => c.cardId));
  const months = Array(12).fill(0);
  const sets = new Map(); const domains = new Map(); const prices = new Map();
  for (const c of mine) {
    const card = cardOf(c.cardId);
    months[new Date(c.createdAt).getMonth()]++;
    bump(sets, card.set);
    for (const d of card.domains || (card.domain ? [card.domain] : [])) if (d !== 'colorless') bump(domains, d);
    const p = priceOf ? priceOf(c) : null;
    if (p != null && p > (prices.get(c.cardId) ?? 0)) prices.set(c.cardId, p);
  }
  const ids = new Set(mine.map(c => c.cardId));
  const best = [...prices].sort((a, b) => b[1] - a[1]);
  const day = recentAdds(mine).reduce((a, d) => (!a || d.count > a.count ? d : a), /** @type {any} */ (null));
  const setTop = top(sets); const domTop = top(domains);
  return {
    added: mine.length, different: ids.size, discovered: [...ids].filter(id => !before.has(id)).length, months,
    bestDay: day ? { day: day.day, count: day.count } : null,
    treasure: best.length ? { cardId: best[0][0], price: best[0][1] } : null,
    showcase: [...best.map(x => x[0]), ...[...ids].filter(id => !prices.has(id))].slice(0, 5),
    set: setTop ? { code: setTop[0], count: setTop[1], share: setTop[1] / mine.length } : null,
    domain: domTop ? { id: domTop[0], count: domTop[1], share: domTop[1] / mine.length } : null,
  };
}

function gamesPart(matches, year, legendOf) {
  const mine = (matches || []).filter(m => m && !m.deleted && whenOf(m) && yearOf(whenOf(m)) === year);
  if (!mine.length) return null;
  const legends = new Map(); const rivals = new Map(); const names = new Map(); const months = Array(12).fill(0);
  for (const m of mine) {
    months[new Date(whenOf(m)).getMonth()]++;
    if (m.myLegendId) bump(legends, legendOf(m.myLegendId));
    const name = String(m.oppName || '').trim();
    if (name) { const k = name.toLowerCase(); names.set(k, names.get(k) || name); bump(rivals, k); }
  }
  const leg = top(legends); const riv = top(rivals);
  return {
    ...record(mine), streak: bestStreak(mine), months,
    legend: leg ? { id: leg[0], ...record(mine.filter(m => m.myLegendId && legendOf(m.myLegendId) === leg[0])) } : null,
    rival: riv ? { name: names.get(riv[0]), n: riv[1] } : null,
  };
}

/** Première et dernière valeur connues de l'année ([{ d: 'AAAA-MM-JJ', v }]) ; null s'il n'y en a qu'une. */
function valuePart(points, year) {
  const pts = (points || []).filter(p => p.d.startsWith(`${year}-`) && Number.isFinite(p.v));
  if (pts.length < 2) return null;
  const from = pts[0]; const to = pts[pts.length - 1];
  return { points: pts, from, to, change: to.v - from.v, peak: pts.reduce((a, p) => (p.v > a.v ? p : a), from) };
}

/**
 * Titre de l'année, d'après ce que le joueur a le plus fait :
 * 'champion' | 'duelist' | 'archivist' | 'hunter' | 'explorer' | 'summoner'.
 */
export function retroTitle(collection, games) {
  if (games && games.n >= 10 && games.winrate >= 0.6) return 'champion';
  if (games && games.n >= 20) return 'duelist';
  if (collection && collection.added >= 500) return 'archivist';
  if (collection?.treasure && collection.treasure.price >= 50) return 'hunter';
  if (collection && collection.added >= 20 && collection.discovered / collection.added >= 0.6) return 'explorer';
  return 'summoner';
}

/**
 * @param {{ copies?: any[], matches?: any[], points?: any[], year: number, cardOf: (id: string) => any,
 *   priceOf?: (copy: any) => number | null, legendOf?: (id: string) => string }} input
 */
export function buildRetrospective({ copies = [], matches = [], points = [], year, cardOf, priceOf, legendOf = (id) => id }) {
  const collection = collectionPart(copies, year, cardOf, priceOf);
  const games = gamesPart(matches, year, legendOf);
  const value = valuePart(points, year);
  /** @type {string[]} */
  const slides = [];
  if (collection || games) {
    slides.push('cover');
    if (collection) slides.push('collection');
    if (collection?.treasure) slides.push('treasure');
    if (collection?.domain) slides.push('taste');
    if (games) slides.push('games');
    if (value) slides.push('value');
    slides.push('finale');
  }
  return { year, collection, games, value, title: retroTitle(collection, games), slides };
}
