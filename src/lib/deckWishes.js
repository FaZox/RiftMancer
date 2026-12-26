// @ts-check
import { stockKey } from './deckAvailability.js';

/** → Map<cardId souhaité, noms des decks qui utilisent la carte (toute impression)>. */
export function decksUsingWishes(wishes = [], decks = [], getCard = (...args) => null, project = deck => deck.name) {
  const names = new Map();
  for (const deck of decks.filter(d => !d.deleted)) {
    const ids = [...(deck.cards ?? []).map(s => s.cardId), deck.legendId].filter(Boolean);
    for (const key of new Set(ids.map(id => stockKey(getCard(id), id)))) names.set(key, [...(names.get(key) ?? []), project(deck)]);
  }
  const out = new Map();
  for (const wish of wishes) {
    const used = names.get(stockKey(getCard(wish.cardId), wish.cardId));
    if (used && !wish.deleted) out.set(wish.cardId, used);
  }
  return out;
}

/** Où sont les exemplaires d'une carte : par boîte, non rangés, ou « à localiser » (boîte supprimée). */
export function copyLocations(copies = [], boxes = [], keys, getCard = (...args) => null) {
  const box = new Map(boxes.filter(b => !b.deleted).map(b => [b.id, b.name]));
  const out = new Map();
  for (const copy of copies) {
    const key = stockKey(getCard(copy.cardId), copy.cardId);
    if (copy.deleted || copy.deckId || copy.loanId || !keys.has(key)) continue;
    const places = out.get(key) ?? { boxes: new Map(), loose: 0, lost: 0 };
    if (!copy.boxId) places.loose++;
    else if (box.has(copy.boxId)) places.boxes.set(box.get(copy.boxId), (places.boxes.get(box.get(copy.boxId)) ?? 0) + 1);
    else places.lost++;
    out.set(key, places);
  }
  return out;
}

// Index once per stock change. Use deck IDs so homonymous imports remain independent.
export function wishDeckIndex(items, decks, getCard) {
  const links = decksUsingWishes(items, decks, getCard, d => d.id);
  const counts = new Map();
  for (const ids of links.values()) {
    for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return { links, counts };
}
