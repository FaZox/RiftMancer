// @ts-check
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

/** The binder models (pictures in public/binders/<model>-<colour>.webp, « -s » for the spine). */
export const BINDER_MODELS = ['elastic', 'zip', 'leather', 'quilted', 'rings'];
/** Real proportions of each model, in shelf units: [spine width, height, cover width]. */
export const BINDER_SIZES = {
  elastic: [0.5, 3.35, 2.7], zip: [0.72, 3.4, 2.75], leather: [0.66, 3.45, 2.7], quilted: [0.72, 3.4, 2.75], rings: [0.95, 3.55, 2.8],
  box: [1.6, 1.42, 1.6],
};

/** The chosen model, 'leather' for the binders made before the models. */
export const binderModel = (box) => (BINDER_MODELS.includes(box?.model) ? box.model : 'leather');

/** The chosen colour, else one drawn from the name (older boxes, nothing to migrate). */
export function boxColor(box) {
  if (BINDER_COLORS.includes(box?.color)) return box.color;
  return BINDER_COLORS[[...String(box?.name || '')].reduce((a, ch) => a + ch.charCodeAt(0), 0) % BINDER_COLORS.length];
}

/** Pictures of a box or binder: { cover, spine } (a storage box has no spine). */
export function boxArt(box, kind) {
  const color = boxColor(box);
  if (kind !== 'binder') return { cover: `/binders/box-${color}.webp`, spine: null };
  const base = `/binders/${binderModel(box)}-${color}`;
  return { cover: `${base}.webp`, spine: `${base}-s.webp` };
}

/** 'box' | 'binder': the stored kind, else deduced from the copies (a page → binder). */
export function boxKind(box, copies) {
  if (box?.kind === 'box' || box?.kind === 'binder') return box.kind;
  return (copies || []).some(c => !c.deleted && c.boxId === box?.id && c.binderPage > 0) ? 'binder' : 'box';
}

/**
 * Remplissage d'un classeur : pageCols × pageRows cases par page, sur `pages` pages.
 * Renvoie { capacity (null si la taille n'est pas renseignée), inBinder, remaining,
 * perPage, totalOwned } — inBinder : exemplaires rangés dans ce rangement ; totalOwned :
 * tous les exemplaires de la collection.
 */
export function binderProgress(box, copies) {
  const live = (copies || []).filter(c => !c.deleted);
  const inBinder = live.filter(c => c.boxId === box?.id).length;
  const perPage = box?.pageCols > 0 && box?.pageRows > 0 ? box.pageCols * box.pageRows : null;
  const capacity = perPage && box?.pages > 0 ? perPage * box.pages : null;
  return {
    capacity,
    inBinder,
    remaining: capacity == null ? null : Math.max(0, capacity - inBinder),
    perPage,
    totalOwned: live.length,
  };
}

/** Copies without any location (no box, deck or loan). */
export function unplacedCopies(copies) {
  return (copies || []).filter(c => !c.deleted && !c.boxId && !c.deckId && !c.loanId);
}

/** Copies that can be put in `boxId`: owned, not already there, not in a deck, not lent. */
export function movableCopies(copies, boxId) {
  return (copies || []).filter(c => !c.deleted && c.boxId !== boxId && !c.deckId && !c.loanId);
}

/** A card matches a typed text: shown name, English name or collector number. */
export function cardMatches(card, query, name = '') {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return true;
  return [name, card?.name, card?.nameEn].some(n => String(n || '').toLowerCase().includes(q))
    || String(card?.collectorNumber || '').toLowerCase().startsWith(q);
}

/** « Où est ma carte ? » : boxId → copies of the cards found there (`match(card)` → bool). */
export function whereIs(copies, match) {
  const m = getMatcher();
  const known = new Map();
  const out = new Map();
  for (const c of copies || []) {
    if (c.deleted || !c.boxId) continue;
    if (!known.has(c.cardId)) { const d = m.getCardData(c.cardId); known.set(c.cardId, !!d && match(d)); }
    if (known.get(c.cardId)) out.set(c.boxId, [...(out.get(c.boxId) || []), c]);
  }
  return out;
}

/**
 * Moves copies to a box (null: out of every box) and returns the function that
 * puts each one back where it was, binder page and pocket included.
 */
export function moveCopies(collection, copies, ids, boxId) {
  const set = new Set(ids);
  const before = (copies || []).filter(c => set.has(c.id));
  collection.patchCopies(ids, { boxId });
  return () => {
    for (const c of before) {
      collection.patchCopies([c.id], { boxId: c.boxId || null });
      if (c.boxId && c.binderPage) collection.patchCopies([c.id], { binderPage: c.binderPage, binderSlot: c.binderSlot ?? null, binderCols: c.binderCols ?? null });
    }
  };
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
    let value = 0, priced = 0;
    const sets = new Set();
    const perCard = new Map();
    for (const c of cs) {
      const u = priceOf(c);
      if (u != null) { value += u; priced++; }
      const d = m.getCardData(c.cardId);
      if (d) {
        sets.add(d.set);
        const cur = perCard.get(d.id) || { cardData: d, u: -1 };
        if ((u ?? 0) > cur.u) perCard.set(d.id, { cardData: d, u: u ?? 0 });
      }
    }
    const preview = [...perCard.values()].sort((a, b) => b.u - a.u).slice(0, 3).map(x => x.cardData);
    return { box, kind: boxKind(box, cs), n: cs.length, value, priced, unpriced: cs.length - priced, sets: sets.size, preview };
  });
  const un = unplacedCopies(copies);
  let unValue = 0, unPriced = 0;
  for (const c of un) { const u = priceOf(c); if (u != null) { unValue += u; unPriced++; } }
  return { items, unplaced: { n: un.length, value: unValue, priced: unPriced, unpriced: un.length - unPriced, copies: un } };
}
