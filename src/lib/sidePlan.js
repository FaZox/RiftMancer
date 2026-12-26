// @ts-check
import { deckListKey, resolvePlayedVersion } from './deckVersions.js';

export function sidePlanBasis(deck) {
  const played = resolvePlayedVersion(deck);
  return played.state === 'clean' ? `v:${played.n}:${deckListKey(deck)}` : `list:${deckListKey(deck)}`;
}

export function validateSidePlan(deck, plan, validate) {
  const issue = new Set();
  const zones = { main: new Map(), side: new Map() };
  for (const card of deck.cards ?? []) {
    const zone = zones[card.zone];
    if (zone) zone.set(card.cardId, (zone.get(card.cardId) ?? 0) + card.quantity);
  }
  const moves = [
    { list: plan.out ?? [], from: 'main', to: 'side' },
    { list: plan.in ?? [], from: 'side', to: 'main' },
  ];
  for (const { list, from } of moves) {
    const seen = new Set();
    for (const row of list) {
      if (seen.has(row.cardId)) issue.add('duplicate');
      seen.add(row.cardId);
      if (!Number.isInteger(row.quantity) || row.quantity <= 0) issue.add('quantity');
      else if ((zones[from].get(row.cardId) ?? 0) < row.quantity) issue.add('stock');
    }
  }
  const stale = Boolean(plan.basis && plan.basis !== sidePlanBasis(deck));
  if (issue.size) return { issues: [...issue], stale, simulated: null };
  for (const { list, from, to } of moves) {
    for (const row of list) {
      zones[from].set(row.cardId, zones[from].get(row.cardId) - row.quantity);
      zones[to].set(row.cardId, (zones[to].get(row.cardId) ?? 0) + row.quantity);
    }
  }
  const cards = [...(deck.cards ?? []).filter(card => !zones[card.zone])];
  for (const [zone, quantities] of Object.entries(zones)) {
    for (const [cardId, quantity] of quantities) if (quantity > 0) cards.push({ zone, cardId, quantity });
  }
  const simulated = { ...deck, cards };
  return { issues: [...issue], stale, simulated, check: validate?.(simulated) };
}
