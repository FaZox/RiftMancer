// « Valeur · Vitrine des cotes »: the pure logic of src/lib/valueView.js (filters,
// search, sorts, selection summary) and the paid / gain lines of valueData.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs'; // build-time globals of the app

const {
  VALUE_FILTERS, VALUE_SORTS, matchShow, normText, filterValueRows, sortValueRows, selectionSummary, showCounts,
} = await import('../src/lib/valueView.js');
const { valueData } = await import('../src/lib/valueData.js');

const card = (id, set = 'OGN', no = '1', extra = {}) => ({ id, set, setName: set, collectorNumber: no, rarity: 'common', ...extra });
const row = (id, o = {}) => ({ key: id, cardData: card(id, o.set, o.no), foil: !!o.foil, promo: false, v: o.v ?? 0, n: o.n ?? 1, unit: o.unit ?? null, estimated: null, ch: o.ch ?? null, paid: o.paid ?? null, paidN: o.paidN ?? 0, gain: o.gain ?? null });

const ROWS = [
  row('a', { v: 40, n: 2, unit: 20, ch: 5, paid: 10, paidN: 2, gain: 30, set: 'OGN', no: '12' }),
  row('b', { v: 9, n: 1, unit: 9, ch: -3, foil: true, set: 'VEN', no: '4' }),
  row('c', { v: 0, n: 3, unit: null, ch: null, set: 'RAD', no: '7' }),
  row('d', { v: 2, n: 1, unit: 2, ch: 1, set: 'OGN', no: '3' }),
];
const nameOf = (r) => r.cardData.id.toUpperCase(); // A, B, C, D

test('the six « Afficher » choices and their rule', () => {
  assert.deepEqual(VALUE_FILTERS.map(f => f.id), ['all', 'up', 'down', 'paid', 'foil', 'none']);
  assert.ok(matchShow(ROWS[0], 'up') && !matchShow(ROWS[3], 'up'), 'up: ch > 2');
  assert.ok(matchShow(ROWS[1], 'down') && !matchShow(ROWS[0], 'down'), 'down: ch < −2');
  assert.ok(matchShow(ROWS[0], 'paid') && !matchShow(ROWS[1], 'paid'), 'paid: a paid price');
  assert.ok(matchShow(ROWS[1], 'foil') && !matchShow(ROWS[0], 'foil'), 'foil: foil === true');
  assert.ok(matchShow(ROWS[2], 'none') && !matchShow(ROWS[0], 'none'), 'none: unit == null');
  assert.ok(matchShow(ROWS[2], 'unknown-id'), 'unknown id falls back to « all »');
  assert.deepEqual(showCounts(ROWS), { all: 4, up: 1, down: 1, paid: 1, foil: 1, none: 1 });
});

test('filterValueRows: combinations of show / sets / rarities / query', () => {
  assert.equal(filterValueRows(ROWS, {}).length, 4);
  assert.deepEqual(filterValueRows(ROWS, { show: 'up' }).map(r => r.key), ['a']);
  assert.deepEqual(filterValueRows(ROWS, { sets: ['OGN'] }).map(r => r.key), ['a', 'd']);
  assert.deepEqual(filterValueRows(ROWS, { sets: ['OGN'], show: 'none' }), [], 'show and sets combine');
  assert.deepEqual(filterValueRows(ROWS, { rarities: ['common'] }).length, 4);
  const rowsRare = [...ROWS, row('e', { v: 5, unit: 5, set: 'VEN', no: '9' })];
  rowsRare[4].cardData.rarity = 'rare';
  assert.deepEqual(filterValueRows(rowsRare, { rarities: ['rare'] }).map(r => r.key), ['e']);
});

test('search: full name FR / EN and number, without accents', () => {
  assert.equal(normText('Éléonore à Çù'), 'eleonore a cu');
  const fr = [row('x', { set: 'OGN', no: '298' })];
  fr[0].cardData = { ...card('x', 'OGN', '298'), name: 'Éléonore', nameEn: 'Eleonore' };
  assert.equal(filterValueRows(fr, { query: 'éléonore', nameOf: (r) => r.cardData.name }).length, 1, 'accent-free on the FR name');
  assert.equal(filterValueRows(fr, { query: 'ELEONORE', nameOf: () => 'x' }).length, 1, 'accent-free on the EN name');
  assert.equal(filterValueRows(fr, { query: '298', nameOf: () => 'x' }).length, 1, 'by collector number');
  assert.equal(filterValueRows(fr, { query: 'zzz', nameOf: () => 'x' }).length, 0);
});

test('sorts: descending numbers, ascending name / number, missing values last', () => {
  assert.deepEqual(VALUE_SORTS.map(s => s.id), ['v', 'unit', 'ch', 'gain', 'name', 'num']);
  assert.deepEqual(sortValueRows(ROWS, 'v').map(r => r.key), ['a', 'b', 'd', 'c']);
  assert.deepEqual(sortValueRows(ROWS, 'unit').map(r => r.key), ['a', 'b', 'd', 'c'], 'unit null last');
  assert.deepEqual(sortValueRows(ROWS, 'ch').map(r => r.key), ['a', 'd', 'b', 'c'], 'ch null last');
  assert.deepEqual(sortValueRows(ROWS, 'gain').map(r => r.key), ['a', 'b', 'c', 'd'], 'only a has a gain; the others keep their order at the end');
  assert.deepEqual(sortValueRows(ROWS, 'name', nameOf).map(r => r.key), ['a', 'b', 'c', 'd']);
  assert.deepEqual(sortValueRows(ROWS, 'num', nameOf).map(r => r.key), ['d', 'a', 'c', 'b'], 'OGN 3, OGN 12, RAD 7, VEN 4');
});

test('selectionSummary: copies, value and share of the collection', () => {
  assert.deepEqual(selectionSummary(ROWS, 100), { copies: 7, value: 51, share: 0.51 });
  assert.deepEqual(selectionSummary([], 0), { copies: 0, value: 0, share: 0 });
  assert.deepEqual(selectionSummary(ROWS, null), { copies: 7, value: 51, share: 0 });
});

test('valueData: paid / paidN / gain per line (normal and foil separate, no price, partial paid)', () => {
  const prices = { cards: { a: [10, 30, 1], b: [5, null, 2], c: [null, null, 3] } };
  const stacks = [
    { cardData: card('a'), quantity: 2, foil: false, paid: 8 },
    { cardData: card('a'), quantity: 1, foil: true, paid: 20 },
    { cardData: card('b'), quantity: 3, foil: false },               // no paid price
    { cardData: card('c'), quantity: 1, foil: false, paid: 2 },        // paid but no Cardmarket price
    { cardData: card('a'), quantity: 1, foil: false },                 // same line as the first: no paid
  ];
  const d = valueData(prices, stacks, 'trend');
  const byKey = Object.fromEntries(d.all.map(r => [r.key, r]));
  const aN = byKey['a|0|0']; const aF = byKey['a|1|0']; const b = byKey['b|0|0']; const c = byKey['c|0|0'];
  assert.equal(aN.paid, 16); assert.equal(aN.paidN, 2); assert.equal(aN.gain, 10 * 2 - 16); // paid = s.paid × quantity
  assert.equal(aF.paid, 20); assert.equal(aF.paidN, 1); assert.equal(aF.gain, 30 - 20);
  assert.equal(b.paid, null); assert.equal(b.gain, null); assert.equal(b.unit, 5);
  assert.equal(c.unit, null); assert.equal(c.v, 0); assert.equal(c.paid, null); assert.equal(c.gain, null, 'no Cardmarket price: not in the gain comparison');
  assert.ok(d.all.indexOf(c) > d.all.indexOf(b), 'unpriced lines at the end');
  // the totals are unchanged: paid / paidValue / paidCopies / paidUnpriced
  assert.equal(d.paid, 36); assert.equal(d.paidCopies, 3); assert.equal(d.paidValue, 10 * 2 + 30); assert.equal(d.paidUnpriced, 1);
  assert.equal(d.total.value, 10 * 3 + 30 + 5 * 3);
});
