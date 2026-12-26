// @ts-check
/** « Visite » de la collection : salles par extension, illustrateur ou domaine. Pur (tests/cardTour.test.mjs). */
import { groupKey } from './cardsBrowser.js';

const RARITY = { common: 0, uncommon: 1, rare: 2, epic: 3, showcase: 4 };
const rank = (card) => RARITY[card.rarity] ?? -1;

/** @returns {[string, string][]} salles (clé, libellé brut) d'une carte */
function roomsOf(card, by) {
  if (by === 'set') return [[card.set || '', card.setName || card.set || '']];
  if (by === 'illustrator') { const name = String(card.illustrator || '').trim(); return [[name, name]]; }
  const domains = card.domains?.length ? card.domains : [card.domain || 'colorless'];
  return domains.map((d) => [d, d]);
}

/**
 * Une entrée par carte (toutes impressions) et par salle : image = l'impression possédée la plus rare.
 * La clé '' désigne l'illustrateur inconnu, toujours en dernier.
 * @param {any[]} copies @param {(id: string) => any} getCard @param {{ by: 'set'|'illustrator'|'domain' }} opts
 */
export function tourRooms(copies, getCard, { by }) {
  /** @type {Map<string, { key: string, label: string, cards: Map<string, { card: any, id: string, count: number }> }>} */
  const rooms = new Map();
  for (const c of copies || []) {
    const card = c && !c.deleted ? getCard(c.cardId) : null;
    if (!card) continue;
    // Regroupées dans chaque salle : une réimpression ou une autre illustration garde sa place dans la sienne
    for (const [key, label] of roomsOf(card, by)) {
      if (!rooms.has(key)) rooms.set(key, { key, label, cards: new Map() });
      const { cards } = rooms.get(key);
      const g = cards.get(groupKey(card));
      if (!g) cards.set(groupKey(card), { card, id: c.cardId, count: 1 });
      else {
        g.count++;
        if (rank(card) > rank(g.card)) { g.card = card; g.id = c.cardId; }
      }
    }
  }
  return [...rooms.values()]
    .sort((a, b) => Number(!a.key) - Number(!b.key) || b.cards.size - a.cards.size || a.label.localeCompare(b.label))
    .map((r) => ({
      key: r.key,
      label: r.label,
      cards: [...r.cards.values()].sort((a, b) => rank(a.card) - rank(b.card) || a.id.localeCompare(b.id, 'en', { numeric: true })).map((g) => ({ id: g.id, count: g.count })),
    }));
}

export const tourIndex = (i, delta, length) => (length ? (((i + delta) % length) + length) % length : 0);

/** Indices à précharger autour de `i` (précédent puis suivant). */
export const neighbours = (i, length) => [...new Set([tourIndex(i, -1, length), tourIndex(i, 1, length)])].filter((k) => k !== i && k < length);
