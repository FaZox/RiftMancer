// @ts-check
import { deckAvailability } from './deckAvailability.js';
import { rfrCodeToDeck, rfrCodeToEntries, rfrIdToCardId } from './worldParsers.js';
import { validateDeck } from './deckRules.js';

export function rankBuildable(entries, { stock, getCard, priceOf = (...args) => null, format = 'standard', metadataOf = (...args) => ({}), validate = validateDeck }) {
  const prices = new Map();
  return entries.map(entry => {
    // `entry.deck` : deck déjà décodé (mes decks, starters) ; sinon code rfr.
    const raw = entry.deck ? {} : rfrCodeToEntries(entry.code ?? '');
    const zones = ['legend', 'champion', 'main', 'rune', 'battlefield', 'side'];
    const unknown = zones.flatMap(zone => raw[zone] ?? []).reduce((n, slot) =>
      n + (rfrIdToCardId(slot.id, id => Boolean(getCard(id))) ? 0 : slot.qty), 0);
    const deck = { ...(entry.deck ?? rfrCodeToDeck(entry.code ?? '', getCard)), format: entry.format ?? format };
    const availability = deckAvailability(deck, stock, getCard);
    const total = availability.total + unknown;
    const partial = unknown > 0 || !total || !deck.legendId || Boolean(entry.partial) || entry.complete === false;
    const ownedCount = [...availability.byCard.values()].reduce((n, row) => n + Math.min(row.need, row.owned), 0);
    const shortages = [...availability.byCard.values()].filter(row => row.missing > 0).map(row => {
      if (!prices.has(row.cardId)) prices.set(row.cardId, priceOf(row.cardId));
      return { cardId: row.cardId, quantity: row.missing, priceCents: prices.get(row.cardId) };
    });
    const costKnown = !partial && shortages.every(row => Number.isInteger(row.priceCents) && row.priceCents >= 0);
    const missingCost = costKnown ? shortages.reduce((n, row) => n + row.quantity * row.priceCents, 0) : null;
    return {
      ...metadataOf(deck.legendId), id: entry.id ?? entry.slug, entry, source: entry.source ?? 'Riftbound France',
      total, ownedCount, usableCount: availability.total - availability.missing, missing: availability.missing,
      shortfalls: shortages, unknown, partial, missingCost, costKnown,
      legalState: partial ? 'unknown' : validate(deck).ok ? 'legal' : 'illegal',
      available: !partial && availability.missing === 0,
    };
  }).sort((a, b) => Number(b.available) - Number(a.available) || Number(a.partial) - Number(b.partial)
    || a.missing - b.missing || (a.missingCost ?? Infinity) - (b.missingCost ?? Infinity)
    || (a.entry.title ?? '').localeCompare(b.entry.title ?? '') || String(a.id).localeCompare(String(b.id)));
}

export const NEAR_DECK_LIMIT = 5;

/** « ready » : montable et légal ; « near » : 1 à 5 exemplaires manquants ; « inspiration » : le reste. */
export function buildableGroup(row) {
  if (row.partial || row.unknown > 0 || row.legalState !== 'legal'
      || !Number.isInteger(row.total) || row.total <= 0
      || !Number.isInteger(row.missing) || row.missing < 0 || row.missing > row.total) return 'inspiration';
  if (row.available && row.missing === 0) return 'ready';
  return row.missing >= 1 && row.missing <= NEAR_DECK_LIMIT ? 'near' : 'inspiration';
}
