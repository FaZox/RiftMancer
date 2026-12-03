/**
 * Boîtes / classeurs (« Étagère ») — pure logic, tests/boxes.test.mjs.
 *
 * A box record is { id, name, note, kind?: 'box' | 'binder', color?: one of
 * BINDER_COLORS } (whole records are synced). `kind` absent on older boxes: it
 * is deduced — a binder when one of its copies has a binderPage.
 *
 * Copies are the per-card records of the collection (collectionDB.makeCopy):
 * one row per physical card, `boxId` / `deckId` / `loanId` for its location.
 */

import { getMatcher } from './cardMatcher.js';
import { unitPrice, priceRef } from './prices.js';
import { compareCollector } from './catalog.js';

/** The 6 binder colours (settings of a binder). */
export const BINDER_COLORS = ['red', 'blue', 'green', 'violet', 'gold', 'black'];

/** 'box' | 'binder': the stored kind, else deduced from the copies (a page → binder). */
export function boxKind(box, copies) {
  if (box?.kind === 'box' || box?.kind === 'binder') return box.kind;
  return (copies || []).some(c => !c.deleted && c.boxId === box?.id && c.binderPage > 0) ? 'binder' : 'box';
}

/** Copies without any location (no box, deck or loan). */
export function unplacedCopies(copies) {
  return (copies || []).filter(c => !c.deleted && !c.boxId && !c.deckId && !c.loanId);
}

/** Copies grouped by card for tile grids: [{ cardData, n, ids, copies }], by set and number. */
export function groupCopies(copies) {
  const m = getMatcher();
  const by = new Map();
  for (const c of copies || []) {
    if (c.deleted) continue;
    const cur = by.get(c.cardId) || { cardData: m.getCardData(c.cardId), n: 0, ids: [], copies: [] };
    cur.n++; cur.ids.push(c.id); cur.copies.push(c);
    by.set(c.cardId, cur);
  }
  return [...by.values()].filter(t => t.cardData).sort((a, b) => compareCollector(a.cardData, b.cardData));
}

/**
 * The shelf: one summary per box + the « unplaced » group.
 *   items: [{ box, kind, n, value (€), sets (count), preview: [cardData… ≤ 3, most expensive] }]
 *   unplaced: { n, value, copies }
 * `prices`: the Cardmarket table (null = no value shown).
 */
export function boxSummary(copies, boxes, prices, ref = priceRef()) {
  const m = getMatcher();
  const priceOf = (c) => (prices ? unitPrice(prices, c.cardId, !!c.foil, ref, !!c.promo) : null);
  const byBox = new Map();
  for (const c of copies || []) {
    if (c.deleted || !c.boxId) continue;
    const arr = byBox.get(c.boxId) || [];
    arr.push(c);
    byBox.set(c.boxId, arr);
  }
  const items = (boxes || []).filter(b => !b.deleted).map(box => {
    const cs = byBox.get(box.id) || [];
    let value = 0;
    const sets = new Set();
    const perCard = new Map();
    for (const c of cs) {
      const u = priceOf(c);
      if (u != null) value += u;
      const d = m.getCardData(c.cardId);
      if (d) {
        sets.add(d.set);
        const cur = perCard.get(d.id) || { cardData: d, u: -1 };
        if ((u ?? 0) > cur.u) perCard.set(d.id, { cardData: d, u: u ?? 0 });
      }
    }
    const preview = [...perCard.values()].sort((a, b) => b.u - a.u).slice(0, 3).map(x => x.cardData);
    return { box, kind: boxKind(box, cs), n: cs.length, value, sets: sets.size, preview };
  });
  const un = unplacedCopies(copies);
  let unValue = 0;
  for (const c of un) { const u = priceOf(c); if (u != null) unValue += u; }
  return { items, unplaced: { n: un.length, value: unValue, copies: un } };
}
