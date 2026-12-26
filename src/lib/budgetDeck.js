// @ts-check
/**
 * « Version budget » d'un deck de tournoi : remplacer les cartes manquantes
 * chères jusqu'à passer sous un plafond (tests/budgetDeck.test.mjs).
 *
 * Pur : catalogue, collection et prix sont passés en paramètres.
 * Jamais remplacés : la Légende, le Champion choisi (et ses exemplaires).
 * Un remplaçant a le même type, des domaines de la carte d'origine (et de la
 * Légende), un coût d'énergie à ± 1 ; ni Signature, ni jeton, ni bannie ;
 * 3 exemplaires au plus (main + side), champs de bataille tous différents.
 * Préféré : déjà possédé (coût 0), sinon le moins cher que l'original.
 */
import { rfrCodeToEntries, rfrIdToCardId } from './worldSources.js';
import { RULES, cardKey, cardDomains, fitsLegend } from './deckRules.js';
import { groupKey } from './cardsBrowser.js';

const SECTIONS = { legend: 'L', champion: 'C', main: 'M', rune: 'R', battlefield: 'B', side: 'S' };
const SWAPPABLE = new Set(['main', 'rune', 'battlefield', 'side']);
/** Ids que le code de decklist sait écrire. */
const CODE_ID = /^[a-z]+-\d+[a-z*]?-\d+$/;

const isToken = (c) => c.type === 'token' || (c.superTypes || []).some(s => /token/i.test(s));
const isNormal = (c) => (c.variant || 'base') === 'base';
const gap = (a, b) => Math.abs((a ?? 0) - (b ?? 0));

function sameRole(cand, orig, legend) {
  if (cand.type !== orig.type || isToken(cand) || cand.signature) return false;
  if (!fitsLegend(cand, legend)) return false;
  const od = cardDomains(orig);
  const cd = cardDomains(cand);
  if (od.length ? !cd.length || !cd.every(d => od.includes(d)) : cd.length) return false;
  if ((orig.energy == null) !== (cand.energy == null)) return false;
  return gap(cand.energy, orig.energy) <= 1;
}

/** Le code de decklist avec les échanges appliqués. `has` = (cardId) => bool. */
export function applySwaps(code, swaps, has) {
  const entries = rfrCodeToEntries(code);
  for (const s of swaps) {
    const list = entries[s.zone];
    let left = s.qty;
    for (const item of list) {
      if (!left || rfrIdToCardId(item.id, has) !== s.from) continue;
      const n = Math.min(item.qty, left);
      item.qty -= n;
      left -= n;
    }
    const prev = list.find(i => i.id === s.to);
    if (prev) prev.qty += s.qty;
    else list.push({ id: s.to, qty: s.qty });
  }
  return Object.entries(SECTIONS)
    .map(([zone, letter]) => [letter, entries[zone].filter(i => i.qty > 0)])
    .filter(([, list]) => list.length)
    .map(([letter, list]) => `${letter}:${list.map(i => `${i.id}.${i.qty}`).join(',')}`)
    .join('|');
}

/**
 * @param code     code de la decklist (entry.code)
 * @param sum      deckCollectionSummary(entry, …) du même deck
 * @param cards    catalogue (cardData)
 * @param ownedOf  (cardId) => exemplaires possédés (toutes impressions)
 * @param priceOf  (cardId) => prix unitaire ou null
 * @param cap      coût visé des cartes manquantes (0 = tout ce qui peut l'être)
 * @param limitOf  (card) => exemplaires autorisés (0 = bannie)
 * @returns — { swaps: [{ zone, from, to, qty, owned, cost, saving }], code, before, after, reached }
 */
export function budgetDeck({ code, sum, cards, getCard, ownedOf, priceOf, cap = 0, limitOf = (...args) => RULES.maxCopies }) {
  const rows = sum?.cards || [];
  const before = sum?.missingCost || 0;
  const legendRow = rows.find(r => r.zone === 'legend');
  const legend = legendRow ? getCard(legendRow.cardId) : null;
  const keyOf = (id) => cardKey(getCard(id));
  const keep = new Set(rows.filter(r => r.zone === 'legend' || r.zone === 'champion').map(r => keyOf(r.cardId)));

  const copies = new Map();   // nom → exemplaires main + side
  const fields = new Set();   // champs de bataille déjà pris
  const used = new Map();     // carte (toutes impressions) → exemplaires pris dans la collection
  for (const r of rows) {
    const c = getCard(r.cardId);
    if (r.zone === 'main' || r.zone === 'side') copies.set(cardKey(c), (copies.get(cardKey(c)) || 0) + r.quantity);
    if (r.zone === 'battlefield') fields.add(cardKey(c));
    if (SWAPPABLE.has(r.zone)) used.set(groupKey(c), (used.get(groupKey(c)) || 0) + r.quantity - r.missing);
  }
  const pool = cards.filter(c => c && isNormal(c) && CODE_ID.test(c.id));

  const swaps = [];
  let after = before;
  const targets = rows
    .filter(r => SWAPPABLE.has(r.zone) && r.missing > 0 && r.unit > 0 && !keep.has(keyOf(r.cardId)))
    .sort((a, b) => b.unit * b.missing - a.unit * a.missing || a.cardId.localeCompare(b.cardId));

  for (const row of targets) {
    if (after <= cap + 1e-9) break;
    const orig = getCard(row.cardId);
    let left = row.missing;
    const options = [];
    for (const c of pool) {
      if (cardKey(c) === cardKey(orig) || keep.has(cardKey(c)) || !sameRole(c, orig, legend)) continue;
      const price = priceOf(c.id);
      const spare = Math.max(0, (ownedOf(c.id) || 0) - (used.get(groupKey(c)) || 0));
      if (!spare && !(price != null && price < row.unit)) continue;
      const free = spare >= left;
      if (!free && !(price != null && price < row.unit)) continue;
      options.push({ c, price, spare, cost: free ? 0 : (left - spare) * price });
    }
    options.sort((a, b) =>
      +(a.cost > 0) - +(b.cost > 0)
      || a.cost - b.cost
      || gap(a.c.energy, orig.energy) - gap(b.c.energy, orig.energy)
      || cardDomains(b.c).length - cardDomains(a.c).length
      || gap(a.c.might, orig.might) - gap(b.c.might, orig.might)
      || a.c.id.localeCompare(b.c.id));

    for (const o of options) {
      if (!left) break;
      const key = cardKey(o.c);
      let room;
      if (row.zone === 'battlefield') room = fields.has(key) || !limitOf(o.c) ? 0 : 1;
      else if (row.zone === 'rune') room = limitOf(o.c) ? left : 0;
      else room = limitOf(o.c) - (copies.get(key) || 0);
      const qty = Math.min(left, room);
      if (qty <= 0) continue;
      const owned = Math.min(qty, Math.max(0, (ownedOf(o.c.id) || 0) - (used.get(groupKey(o.c)) || 0)));
      const cost = qty > owned ? (qty - owned) * o.price : 0;
      const saving = qty * row.unit - cost;
      if (saving <= 0) continue;
      swaps.push({ zone: row.zone, from: row.cardId, to: o.c.id, qty, owned, cost, saving });
      left -= qty;
      after -= saving;
      used.set(groupKey(o.c), (used.get(groupKey(o.c)) || 0) + owned);
      if (row.zone === 'battlefield') fields.add(key);
      else copies.set(key, (copies.get(key) || 0) + qty);
    }
  }

  return {
    swaps,
    code: applySwaps(code, swaps, (id) => !!getCard(id)),
    before,
    after: Math.max(0, after),
    reached: after <= cap + 1e-9,
  };
}
