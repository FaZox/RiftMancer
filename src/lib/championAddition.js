// @ts-check
import { RULES } from './deckRules.js';

// A legacy import can already contain other copies of the chosen champion.
// Only propose an explicit addition, never mutate an incomplete list on read.
export function championAddition(deck, check, validate) {
  const id = check.champion?.id;
  if (!id || id !== deck.championId || check.counts.main >= RULES.mainMin) return false;
  const cards = deck.cards ?? [];
  const main = cards.filter(s => s.cardId === id && s.zone === 'main');
  if (main.length > 1 || (main.length && check.counts.main !== RULES.mainMin - 1)) return false;
  const next = main.length
    ? cards.map(s => s === main[0] ? { ...s, quantity: s.quantity + 1 } : s)
    : [...cards, { cardId: id, quantity: 1, zone: 'main' }];
  const after = validate({ ...deck, cards: next });
  return after.counts.main === check.counts.main + 1 &&
    (check.counts.main < RULES.mainMin - 1 || after.errors.every(error => check.errors.includes(error)));
}
