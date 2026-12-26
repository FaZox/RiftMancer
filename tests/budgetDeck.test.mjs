/** « Version budget » d'un deck de tournoi (src/lib/budgetDeck.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { budgetDeck, applySwaps } from '../src/lib/budgetDeck.js';

const id = (n) => `ogn-${String(n).padStart(3, '0')}-298`;
const card = (n, name, extra = {}) => ({ id: id(n), name, nameEn: name, type: 'unit', domains: ['fury'], energy: 3, ...extra });

const CARDS = [
  card(1, 'Jinx - Loose Cannon', { type: 'legend', domains: ['fury', 'chaos'], energy: null }),
  card(2, 'Jinx - Demolitionist', { tags: ['Jinx'] }),
  card(3, 'Chère'),
  card(4, 'Possédée', { energy: 4 }),
  card(5, 'Bon marché'),
  card(6, 'Autre domaine', { domains: ['calm'] }),
  card(7, 'Trop coûteuse', { energy: 6 }),
  card(8, 'Sort', { type: 'spell' }),
  card(9, 'Signature', { signature: true }),
  card(10, 'Champ A', { type: 'battlefield', domains: [], energy: null }),
  card(11, 'Champ B', { type: 'battlefield', domains: [], energy: null }),
  card(12, 'Champ C', { type: 'battlefield', domains: [], energy: null }),
];
const byId = new Map(CARDS.map(c => [c.id, c]));
const getCard = (i) => byId.get(i) || null;

const PRICES = { 1: 5, 2: 8, 3: 10, 4: 6, 5: 1, 6: 0.1, 7: 0.1, 8: 0.1, 9: 0.1, 10: 4, 11: 0.5, 12: 0.2 };
const priceOf = (i) => PRICES[Number(i.split('-')[1])] ?? null;

const row = (n, zone, quantity, missing) => ({ cardId: id(n), zone, quantity, missing, unit: PRICES[n] });
const sumOf = (cards) => ({ cards, missingCost: cards.reduce((s, c) => s + c.missing * c.unit, 0) });

const run = (rows, { owned = {}, ...opts } = {}) => budgetDeck({
  code: `L:${id(1)}.1|M:${rows.filter(r => r.zone === 'main').map(r => `${r.cardId}.${r.quantity}`).join(',')}`,
  sum: sumOf(rows), cards: CARDS, getCard, priceOf,
  ownedOf: (i) => owned[Number(i.split('-')[1])] || 0,
  ...opts,
});

test('préfère une carte possédée, sinon la moins chère du même rôle', () => {
  const rows = [row(1, 'legend', 1, 0), row(3, 'main', 3, 3)];
  const free = run(rows, { owned: { 4: 3 } });
  assert.deepEqual(free.swaps.map(s => [s.to, s.qty, s.cost]), [[id(4), 3, 0]]);
  assert.equal(free.after, 0);
  const cheap = run(rows);
  assert.deepEqual(cheap.swaps.map(s => [s.to, s.qty, s.cost]), [[id(5), 3, 3]]);
  assert.equal(cheap.before, 30);
  assert.equal(cheap.after, 3);
  assert.equal(cheap.code, `L:${id(1)}.1|M:${id(5)}.3`);
});

test('jamais la légende, le champion, ni plus de 3 exemplaires', () => {
  const rows = [row(1, 'legend', 1, 1), row(2, 'champion', 1, 1), row(2, 'main', 2, 2), row(3, 'main', 3, 3), row(5, 'main', 2, 0)];
  const r = run(rows, { owned: { 5: 2 } });
  assert.deepEqual(r.swaps.map(s => [s.from, s.to, s.qty]), [[id(3), id(5), 1], [id(3), id(4), 2]]);
  assert.equal(r.reached, false);
});

test('s’arrête dès que le plafond est atteint ; bannies écartées', () => {
  const rows = [row(1, 'legend', 1, 0), row(3, 'main', 1, 1), row(10, 'battlefield', 1, 1), row(11, 'battlefield', 1, 0)];
  const capped = run(rows, { cap: 6 });
  assert.equal(capped.swaps.length, 1);
  assert.equal(capped.reached, true);
  const all = run(rows, { limitOf: (c) => (c.name === 'Bon marché' ? 0 : 3) });
  assert.deepEqual(all.swaps.map(s => s.to), [id(4), id(12)]);
});

test('applySwaps : garde les exemplaires possédés et fusionne', () => {
  const code = applySwaps(`M:${id(3)}.3,${id(5)}.1|B:${id(10)}.1`,
    [{ zone: 'main', from: id(3), to: id(5), qty: 2 }], (i) => byId.has(i));
  assert.equal(code, `M:${id(3)}.1,${id(5)}.3|B:${id(10)}.1`);
});
