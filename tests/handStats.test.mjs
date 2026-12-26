import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateHands, seededRand, autoMulligan } from '../src/lib/handStats.js';

const deck = {
  championId: 'champ',
  cards: [
    { cardId: 'champ', zone: 'main', quantity: 3 },
    { cardId: 'cheap', zone: 'main', quantity: 12 },
    { cardId: 'mid', zone: 'main', quantity: 13 },
    { cardId: 'big', zone: 'main', quantity: 12 },
  ],
};
const costs = { champ: 4, cheap: 1, mid: 3, big: 6 };
const costOf = (id) => costs[id] ?? 0;

test('handStats : même graine → mêmes résultats', () => {
  const a = simulateHands(deck, { n: 300, rand: seededRand(42), costOf, keyCards: ['mid'] });
  const b = simulateHands(deck, { n: 300, rand: seededRand(42), costOf, keyCards: ['mid'] });
  assert.deepEqual(a, b);
});

test('handStats : probabilités bornées, mulligan jamais pire sur les cartes bon marché', () => {
  const r = simulateHands(deck, { n: 1000, rand: seededRand(7), costOf, keyCards: ['mid', 'big'] });
  assert.equal(r.n, 1000);
  for (const p of [r.lowCost.plain, r.lowCost.mulligan, ...r.keyCards.flatMap(k => [k.plain, k.mulligan])]) assert.ok(p >= 0 && p <= 1);
  assert.ok(r.lowCost.mulligan >= r.lowCost.plain);
  assert.ok(r.avgCost > 1 && r.avgCost < 6);
  assert.ok(Math.abs(Object.values(r.costHistogram).reduce((s, x) => s + x, 0) - 1) < 1e-9);
  assert.equal(r.turn, 3);
});

test('handStats : une main sans carte bon marché est mulliganée, sinon conservée', () => {
  const rich = { library: ['cheap', 'cheap'], hand: ['big', 'big', 'mid', 'mid'], turn: 0, mulliganDone: false };
  const out = autoMulligan(rich, costOf);
  assert.ok(out.mulliganDone);
  assert.equal(out.hand.filter(id => id === 'big').length, 0);
  const fine = { library: [], hand: ['cheap', 'big'], turn: 0, mulliganDone: false };
  assert.equal(autoMulligan(fine, costOf), fine);
});

test('handStats : 1 000 mains en moins d’une seconde', () => {
  const t = Date.now();
  simulateHands(deck, { n: 1000, rand: seededRand(1), costOf, keyCards: ['mid'] });
  assert.ok(Date.now() - t < 1000);
});
