// @ts-check
import { groupKey } from './cardsBrowser.js';

const hasText = (value) => typeof value === 'string' && value.trim().length > 0;
const isISODate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function isHttps(url) {
  if (typeof url !== 'string') return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

function isComparedDeck(deck, getCard) {
  if (!['player', 'event', 'placement', 'name', 'plan', 'strength', 'weakness', 'championName'].every(key => hasText(deck?.[key]))) return false;
  if (!isISODate(deck.date) || !isHttps(deck.url)) return false;
  if (!hasText(deck.champion) || (getCard && !getCard(deck.champion))) return false;
  if (!deck.cards || typeof deck.cards !== 'object' || Array.isArray(deck.cards)) return false;

  const cards = Object.entries(deck.cards);
  if (cards.some(([id, quantity]) => !hasText(id) || (getCard && !getCard(id)) || !Number.isInteger(quantity) || quantity < 1 || quantity > 3)) return false;
  if (cards.reduce((sum, [, quantity]) => sum + quantity, 0) < 39 || deck.cards[deck.champion] >= 3) return false;

  return Array.isArray(deck.keyCards) && deck.keyCards.length > 0 && deck.keyCards.length <= 5 &&
    new Set(deck.keyCards).size === deck.keyCards.length &&
    deck.keyCards.every(id => typeof id === 'string' && (id === deck.champion || Object.hasOwn(deck.cards, id)));
}

export function legendDeckAnalysis(guide, { getCard } = /** @type {any} */ ({})) {
  const analysis = guide?.analysis;
  if (!hasText(analysis?.summary) || !Array.isArray(analysis.decks) || analysis.decks.length !== 3) return null;
  if (!analysis.decks.every(deck => isComparedDeck(deck, getCard))) return null;
  return new Set(analysis.decks.map(deck => deck.url)).size === 3 ? analysis : null;
}

export function comparedCardRows(decks, getCard = (...args) => null) {
  const keyOf = id => {
    const card = getCard(id);
    return card ? groupKey(card) : id;
  };
  const rows = new Map();
  const featuredKeys = new Set(decks.flatMap(deck => [deck.champion, ...deck.keyCards].map(keyOf)));
  decks.forEach((deck, index) => {
    const entries = [[deck.champion, 1], ...Object.entries(deck.cards)];
    for (const [id, quantity] of entries) {
      const key = keyOf(id);
      if (!rows.has(key)) rows.set(key, { card: id, featured: featuredKeys.has(key), quantities: decks.map(() => 0) });
      rows.get(key).quantities[index] += quantity;
    }
  });
  return [...rows.values()];
}
