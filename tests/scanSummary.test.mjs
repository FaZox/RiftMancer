import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
const { summarizeScan } = await import('../src/lib/scanSummary.js');
const { decksUsingWishes, copyLocations } = await import('../src/lib/deckWishes.js');

const cards = { a: { id: 'a', oracle: 'A' }, a2: { id: 'a2', oracle: 'A' }, b: { id: 'b', oracle: 'B' } };
const getCard = id => cards[id];
const copy = (id, cardId, extra) => ({ id, cardId, ...extra });
const deck = { id: 'd', name: 'D', cards: [{ cardId: 'a', quantity: 3, zone: 'main' }] };

test('3 + 2 exemplaires donnent 5, impressions et cartes distinguées', () => {
  const added = [1, 2, 3].map(i => copy(`x${i}`, 'a2')).concat([1, 2].map(i => copy(`y${i}`, 'b')));
  const sum = summarizeScan({ beforeCopies: [copy('o', 'a'), copy('z', 'b', { deleted: true })], added, getCard, decks: [deck],
    wantedByCard: new Map([['a', { quantity: 1 }], ['b', { quantity: 2 }]]) });
  assert.deepEqual([sum.count, sum.newPrints, sum.newCards, sum.wishes], [5, 2, 1, ['b']]);
  assert.deepEqual(sum.decks, [{ id: 'd', name: 'D', missing: 0 }]);
});

test('lot vide : aucun succès à annoncer', () => {
  assert.deepEqual(summarizeScan({ getCard }), { count: 0, newPrints: 0, newCards: 0, wishes: [], decks: [] });
});

test('souhaits utilisés par les decks, et emplacements (boîte supprimée = à localiser)', () => {
  assert.deepEqual([...decksUsingWishes([{ cardId: 'a2' }, { cardId: 'b' }], [deck], getCard)], [['a2', ['D']]]);
  const copies = [copy('1', 'a', { boxId: 'k' }), copy('2', 'a'), copy('3', 'a2', { boxId: 'gone' }), copy('4', 'a', { loanId: 'l' })];
  const places = copyLocations(copies, [{ id: 'k', name: 'Classeur' }], new Set(['o:A']), getCard).get('o:A');
  assert.deepEqual([places.boxes.get('Classeur'), places.loose, places.lost], [1, 1, 1]);
});
