// @ts-check
// Cartes les plus chères à l'intérieur d'un produit scellé.
import { unitPrice } from './prices.js';

/**
 * Contenu connu d'un produit → ses cartes les plus chères (prix Cardmarket, finition normale).
 * Source du contenu : la liste du deck (`contents.decklist`, lue sur riftbound.org) ; sinon, pour un booster ou un display,
 * toutes les cartes de l'extension du produit (tirées au hasard) ; sinon rien (coffrets, vaults, kits, bundles).
 * @param {{ kind?: string, set?: string|null, contents?: { decklist?: { cardId: string, n: number }[] } }} product
 * @param {{ id: string, name: string, code?: string, set?: string, rarity?: string }[]} cards  catalogue des cartes
 * @param {any} prices
 * @param {number} [n]
 * @returns {{ source: 'deck'|'set'|null, cards: { id: string, name: string, code: string, rarity: string, price: number, n: number }[] }}
 */
export function topCards(product, cards, prices, n = 5) {
  const deck = product?.contents?.decklist || [];
  /** @type {Map<string, number>} */
  const pool = new Map();
  let source = null;
  if (deck.length) { source = 'deck'; for (const l of deck) pool.set(l.cardId, (pool.get(l.cardId) || 0) + l.n); }
  else if ((product?.kind === 'booster' || product?.kind === 'display') && product.set) {
    source = 'set';
    for (const c of cards) if (c.set === product.set) pool.set(c.id, 1);
  }
  if (!source) return { source: null, cards: [] };
  const byId = new Map(cards.map(c => [c.id, c]));
  const out = [];
  for (const [id, count] of pool) {
    const c = byId.get(id); const price = c ? unitPrice(prices, id, false) : null;
    if (c && price > 0) out.push({ id, name: c.name, code: c.code || '', rarity: c.rarity || '', price, n: count });
  }
  out.sort((a, b) => b.price - a.price || a.id.localeCompare(b.id));
  return { source, cards: out.slice(0, n) };
}
