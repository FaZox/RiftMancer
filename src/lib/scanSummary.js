// @ts-check
import { deckAvailability, indexDeckStock, stockKey } from './deckAvailability.js';

/** Résumé d'un lot confirmé : exemplaires, nouveautés, souhaits touchés, decks qui avancent. Lecture seule. */
export function summarizeScan({ beforeCopies = [], added = [], wantedByCard = new Map(), decks = [], loans = [], getCard = (...args) => null }) {
  const before = beforeCopies.filter(c => !c.deleted);
  const printsBefore = new Set(before.map(c => c.cardId));
  const keyOf = id => stockKey(getCard(id), id);
  const cardsBefore = new Set(before.map(c => keyOf(c.cardId)));
  const prints = [...new Set(added.map(c => c.cardId))];
  // Souhait : quantité totale voulue pour cette impression.
  const wishes = prints.filter(id => {
    const wanted = wantedByCard.get(id)?.quantity ?? 0;
    return wanted > before.filter(c => c.cardId === id).length;
  });
  const oldStock = indexDeckStock(before, { getCard, loans });
  const newStock = indexDeckStock([...before, ...added], { getCard, loans });
  const progressed = decks.filter(d => !d.deleted).flatMap(deck => {
    const was = deckAvailability(deck, oldStock, getCard).missing;
    const now = deckAvailability(deck, newStock, getCard).missing;
    return now < was ? [{ id: deck.id, name: deck.name, missing: now }] : [];
  });
  return {
    count: added.length,
    newPrints: prints.filter(id => !printsBefore.has(id)).length,
    newCards: new Set(prints.map(keyOf).filter(key => !cardsBefore.has(key))).size,
    wishes, decks: progressed,
  };
}
