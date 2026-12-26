// @ts-check
/**
 * Card catalog helpers for the collection views (sets, progress, sorting).
 */
import { getMatcher } from './cardMatcher.js';


export { setRank, compareCollector } from './catalogOrder.js';
import { setRank } from './catalogOrder.js';

/**
 * "Base" card of a set = the numbered cards of the main list, e.g.
 * "OGN-089/298". Alternate arts (089a), signed/star (*), promos (R01, SP1/005)
 * and tokens (T01) are "variants".
 */
export function isBaseCard(card) {
  const m = /^[A-Z]+-(\d+)\/(\d+)$/.exec(card.code || '');
  return !!m && Number(m[1]) <= Number(m[2]);
}

/** Every card of the catalog, as UI cardData (cached per catalog load). */
let cache = { cards: null, list: null };
export function allCards() {
  const m = getMatcher();
  if (cache.cards !== m.cards) {
    cache = { cards: m.cards, list: m.cards.map(c => m.getCardData(c.id)).filter(Boolean) };
  }
  return cache.list;
}

/** Sets of the catalog: [{ set, setName, cards: [...], base: [...], variants: [...] }] */
export function catalogSets() {
  const bySet = new Map();
  for (const c of allCards()) {
    let s = bySet.get(c.set);
    if (!s) { s = { set: c.set, setName: c.setName || c.set, cards: [], base: [], variants: [] }; bySet.set(c.set, s); }
    s.cards.push(c);
    (isBaseCard(c) ? s.base : s.variants).push(c);
  }
  return [...bySet.values()].sort((a, b) => {
    const aSet = a.set || '';
    const bSet = b.set || '';
    const rankDiff = setRank(aSet) - setRank(bSet);
    return rankDiff !== 0 ? rankDiff : aSet.localeCompare(bSet);
  });
}

/**
 * Price sorts of the collection: 'price' (unit price, most expensive first),
 * 'priceAsc' (cheapest first), 'value' (price × quantity). Cards without a
 * price always come last. `unitOf(stack)` → price of one copy or null.
 * Returns null for the other sorts.
 */
export function priceComparator(sort, unitOf, nameOf) {
  const get = sort === 'value'
    ? (s) => { const u = unitOf(s); return u == null ? null : u * s.quantity; }
    : unitOf;
  const dir = sort === 'priceAsc' ? 1 : -1;
  if (!['price', 'priceAsc', 'value'].includes(sort)) return null;
  return (a, b) => {
    const pa = get(a); const pb = get(b);
    if (pa == null || pb == null) return +(pa == null) - +(pb == null);
    const diff = dir * (pa - pb);
    if (diff !== 0) return diff;
    // Ensure names are strings to avoid localeCompare on undefined
    const nameA = nameOf(a) || '';
    const nameB = nameOf(b) || '';
    return nameA.localeCompare(nameB, 'fr');
  };
}

