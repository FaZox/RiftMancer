// @ts-check
import { groupKey } from './cardsBrowser.js';

export const stockKey = (card, id) => card ? groupKey(card) : `i:${id}`;

/** Counts physical copies, with an exact-print index for exchanges. */
export function indexDeckStock(copies, { getCard = (...args) => null, loans = [] } = {}) {
  const activeLoans = new Set(loans.filter(l => !l.deleted && !l.returnedAt && l.dir !== 'in').flatMap(l => l.cardIds ?? []));
  const seen = new Set();
  const conflicts = new Set();
  const byGroup = new Map();
  const byPrint = new Map();
  const freeCopies = [];

  for (const copy of copies) {
    if (copy.deleted || !copy.cardId) continue;
    if (seen.has(copy.id)) { conflicts.add(copy.id); continue; }
    seen.add(copy.id);
    const loaned = Boolean(copy.loanId || activeLoans.has(copy.id));
    if (copy.deckId && copy.boxId) conflicts.add(copy.id);
    if (!loaned && !copy.deckId) freeCopies.push(copy);
    const key = stockKey(getCard(copy.cardId), copy.cardId);
    for (const [index, id] of [[byGroup, key], [byPrint, copy.cardId]]) {
      const stock = index.get(id) ?? { owned: 0, loaned: 0, free: 0, assigned: new Map() };
      stock.owned++;
      if (loaned) stock.loaned++;
      else if (copy.deckId) stock.assigned.set(copy.deckId, (stock.assigned.get(copy.deckId) ?? 0) + 1);
      else stock.free++;
      index.set(id, stock);
    }
  }
  return { byGroup, byPrint, conflicts, freeCopies };
}

export function availabilityOf(stock, deckId, need = 0) {
  const owned = stock?.owned ?? 0;
  const loaned = stock?.loaned ?? 0;
  const free = stock?.free ?? 0;
  const assignedHere = deckId ? (stock?.assigned.get(deckId) ?? 0) : 0;
  const assignedElsewhere = owned - loaned - free - assignedHere;
  const usable = free + assignedHere;
  return { owned, loaned, assignedHere, assignedElsewhere, free, usable, missing: Math.max(0, need - usable) };
}

export function deckAvailability(deck, stock, getCard) {
  const byCard = new Map();
  // The chosen champion is identified inside the main deck.
  const slots = [...(deck.cards ?? []), ...(deck.legendId ? [{ cardId: deck.legendId, quantity: 1 }] : [])];
  for (const { cardId, quantity } of slots) {
    const key = stockKey(getCard(cardId), cardId);
    const entry = byCard.get(key) ?? { cardId, need: 0 };
    entry.need += quantity;
    byCard.set(key, entry);
  }
  let missing = 0;
  let total = 0;
  for (const [key, entry] of byCard) {
    const available = availabilityOf(stock.byGroup.get(key), deck.id, entry.need);
    missing += available.missing;
    total += entry.need;
    byCard.set(key, { ...entry, ...available });
  }
  return { byCard, total, missing, conflicts: stock.conflicts };
}

export function exchangeableCopies(stock, keep) {
  return [...stock.byPrint].map(([cardId, entry]) => ({
    cardId, quantity: Math.max(0, Math.min(entry.free, entry.owned - keep)),
  })).filter(it => it.quantity > 0);
}
