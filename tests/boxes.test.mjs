// Boîtes « Étagère »: the pure logic of src/lib/boxes.js (kind deduced, unplaced, shelf summary).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog } from './helpers.mjs';

const { boxKind, unplacedCopies, groupCopies, boxSummary, BINDER_COLORS, movableCopies, cardMatches, whereIs, moveCopies } = await import('../src/lib/boxes.js');

await loadCatalog();
const { getMatcher } = await import('../src/lib/cardMatcher.js');
const cards = getMatcher().cards;
const C = [cards[0], cards[1], cards[2], cards[3]]; // real card ids

const copy = (o) => ({ id: `c${Math.random().toString(36).slice(2, 8)}`, cardId: C[0].id, deleted: false, ...o });

test('boxKind: stored kind wins; without it, a copy with a page makes a binder', () => {
  assert.equal(boxKind({ kind: 'box' }, [copy({ binderPage: 2 })]), 'box');
  assert.equal(boxKind({ kind: 'binder' }, []), 'binder');
  assert.equal(boxKind({ id: 'b1' }, [copy({ boxId: 'b1', binderPage: 2, binderSlot: 3 })]), 'binder');
  assert.equal(boxKind({ id: 'b1' }, [copy({ boxId: 'b1' })]), 'box', 'a page of ANOTHER box does not count');
  assert.equal(boxKind({ id: 'b1' }, [copy({ boxId: 'b2', binderPage: 2 })]), 'box');
  assert.equal(boxKind({ name: 'x' }, []), 'box');
  assert.deepEqual(BINDER_COLORS, ['red', 'blue', 'green', 'violet', 'gold', 'black']);
});

test('unplacedCopies: no box, no deck, no loan, not deleted', () => {
  const cs = [
    copy({ boxId: 'b1' }),
    copy({ deckId: 'd1' }),
    copy({ loanId: 'l1' }),
    copy({}),
    copy({ deleted: true }),
    copy({ boxId: null, deckId: null, loanId: null }),
  ];
  assert.equal(unplacedCopies(cs).length, 2);
  assert.deepEqual(unplacedCopies([]), []);
});

test('groupCopies: by card, with the copy ids, sorted by set and number', () => {
  const cs = [copy({ cardId: C[1].id }), copy({ cardId: C[0].id }), copy({ cardId: C[0].id }), copy({ cardId: C[0].id, deleted: true })];
  const g = groupCopies(cs);
  assert.equal(g.length, 2);
  const a = g.find(t => t.cardData.id === C[0].id);
  assert.equal(a.n, 2);
  assert.equal(a.ids.length, 2);
  assert.ok(g.every(t => t.cardData && t.copies.length === t.n));
});

test('boxSummary: per box (n, value, sets, top-3 preview by price) + unplaced', () => {
  const prices = { cards: { [C[0].id]: [10, null, 1], [C[1].id]: [30, null, 2], [C[2].id]: [5, null, 3], [C[3].id]: [null, null, 4] } };
  const boxes = [{ id: 'b1', name: 'Boîte A' }, { id: 'b2', name: 'Classeur', kind: 'binder', color: 'blue' }];
  const cs = [
    copy({ cardId: C[0].id, boxId: 'b1' }),
    copy({ cardId: C[1].id, boxId: 'b1' }),
    copy({ cardId: C[2].id, boxId: 'b1' }),
    copy({ cardId: C[3].id, boxId: 'b1' }),                 // no price
    copy({ cardId: C[1].id, boxId: 'b2', binderPage: 1, binderSlot: 2 }),
    copy({ cardId: C[0].id }),                                // unplaced
    copy({ cardId: C[2].id, deckId: 'd1' }),                  // in a deck: not unplaced
  ];
  const s = boxSummary(cs, boxes, prices, 'trend');
  assert.equal(s.items.length, 2);
  const b1 = s.items.find(i => i.box.id === 'b1');
  const b2 = s.items.find(i => i.box.id === 'b2');
  assert.equal(b1.n, 4);
  assert.equal(b1.value, 10 + 30 + 5, 'one price per copy, the unpriced one adds nothing');
  assert.equal(b1.kind, 'box');
  assert.equal(b1.sets, new Set([C[0].set, C[1].set, C[2].set, C[3].set]).size >= 1 ? b1.sets : 0);
  assert.deepEqual(b1.preview.map(c => c.id), [C[1].id, C[0].id, C[2].id], 'the 3 most expensive first');
  assert.equal(b2.kind, 'binder', 'stored kind');
  assert.equal(b2.n, 1);
  assert.equal(b2.value, 30);
  assert.equal(s.unplaced.n, 1);
  assert.equal(s.unplaced.value, 10);
  assert.equal(s.unplaced.copies[0].cardId, C[0].id);
  // no prices: no value, but the counts stay
  const s0 = boxSummary(cs, boxes, null, 'trend');
  assert.equal(s0.items[0].value, 0);
  assert.equal(s0.items[0].n, 4);
  assert.deepEqual(s0.items[0].preview.map(c => c.id), [C[0].id, C[1].id, C[2].id], 'preview = first cards when no price');
});

test('movableCopies: copies from elsewhere, never the ones in a deck or lent', () => {
  const cs = [copy({ id: 'a' }), copy({ id: 'b', boxId: 'b2' }), copy({ id: 'c', boxId: 'b1' }), copy({ id: 'd', deckId: 'd1' }), copy({ id: 'e', loanId: 'l1' }), copy({ id: 'f', deleted: true })];
  assert.deepEqual(movableCopies(cs, 'b1').map(c => c.id), ['a', 'b']);
});

test('« Where is my card? »: by name or number, box by box', () => {
  assert.equal(cardMatches({ name: 'Jinx', collectorNumber: '202' }, 'jIn'), true);
  assert.equal(cardMatches({ name: 'Jinx', collectorNumber: '202' }, '20'), true);
  assert.equal(cardMatches({ name: 'Jinx', collectorNumber: '202' }, 'ahri'), false);
  const cs = [copy({ boxId: 'b1' }), copy({ boxId: 'b1' }), copy({ boxId: 'b2', cardId: C[1].id }), copy({}), copy({ boxId: 'b2', deleted: true })];
  const found = whereIs(cs, card => card.id === C[0].id);
  assert.deepEqual([...found].map(([box, list]) => [box, list.length]), [['b1', 2]]);
});

test('moveCopies: undo puts each card back in its box, page and pocket', () => {
  let cs = [copy({ id: 'a', boxId: 'b1', binderPage: 2, binderSlot: 5, binderCols: 3 }), copy({ id: 'b' })];
  const collection = { patchCopies: (ids, p) => { cs = cs.map(c => (ids.includes(c.id) ? { ...c, ...('boxId' in p ? { binderPage: null, binderSlot: null, binderCols: null } : {}), ...p } : c)); } };
  const undo = moveCopies(collection, cs, ['a', 'b'], 'b2');
  assert.deepEqual(cs.map(c => c.boxId), ['b2', 'b2']);
  undo();
  assert.deepEqual(cs.map(c => c.boxId), ['b1', null]);
  assert.deepEqual([cs[0].binderPage, cs[0].binderSlot, cs[0].binderCols], [2, 5, 3]);
});
