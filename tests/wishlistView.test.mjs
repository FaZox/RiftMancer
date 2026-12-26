/* « Souhaits · Grand livre »: the pure logic of src/lib/wishlistView.js (rows,
   statuses, filters, sorts, basket, gauge, alert discount, Cardmarket text). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs'; // build-time globals of the app

const {
  wishRows, WISH_STATUSES, matchStatus, statusCounts, filterWishRows, WISH_SORTS, sortWishRows,
  wishSets, wishBasket, gaugeGeometry, alertFromDiscount, wishText, priorityOf,
  WISH_VIEW_KEY, DEFAULT_WISH_VIEW, loadWishView, saveWishView,
} = await import('../src/lib/wishlistView.js');

const card = (id, o = {}) => ({
  id, set: o.set || 'OGN', setName: o.set ? `${o.set} name` : 'OGN name', collectorNumber: o.no || '1',
  code: o.code || `${o.set || 'OGN'}-${o.no || '1'}`, rarity: o.rarity || 'rare',
  name: o.name || `Carte ${id}`, nameEn: o.nameEn || `Card ${id}`, domains: o.domains || ['fury'],
});
const CARDS = {
  a: card('a', { no: '12', set: 'OGN', name: 'Jinx, Démolitioniste', nameEn: 'Jinx, Demolitionist' }),
  b: card('b', { no: '4', set: 'VEN', name: 'Akali', nameEn: 'Akali, Brasher', domains: ['calm', 'mind'] }),
  c: card('c', { no: '7', set: 'RAD', name: 'Seraphine', nameEn: 'Seraphine' }),
  d: card('d', { no: '3', set: 'OGN', name: 'Darius', nameEn: 'Darius' }),
};
const getCardData = (id) => CARDS[id];

const wish = (cardId, o = {}) => ({
  id: `wish:${cardId}`, cardId, quantity: o.q ?? 1, maxPrice: o.max ?? null,
  priority: o.p, createdAt: o.at ?? 100, updatedAt: o.at ?? 100, deleted: false,
});

// prices: trend price at index 0
const prices = { cards: { a: [10, null, 1, 10], b: [40, null, 2, 40], c: [5, null, 3, 5], d: [20, null, 4, 20] } };
const owned = new Map([['a', 2]]); // a: want 2, owned 2 → obtained

const ROWS = wishRows(
  [wish('a', { q: 2, max: 12, p: 3 }), wish('b', { q: 1, max: 44 }), wish('c', { q: 3 }), wish('d', { q: 1, max: 10, at: 300 }), wish('zz')],
  { ownedByCard: owned, prices, getCardData },
);

test('wishRows: obtained when owned ≥ wanted, unknown card ignored, no price → null fields', () => {
  assert.equal(ROWS.length, 4);
  const a = ROWS.find(r => r.cardId === 'a');
  assert.equal(a.done, true); assert.equal(a.missing, 0); assert.equal(a.owned, 2); assert.equal(a.want, 2);
  assert.equal(a.unit, 10); assert.equal(a.hit, false); assert.equal(a.priority, 3);
  const c = ROWS.find(r => r.cardId === 'c');
  assert.equal(c.done, false); assert.equal(c.missing, 3); assert.equal(c.maxPrice, null); assert.equal(c.ratio, null);
  assert.equal(c.priority, 2); // absent = ★★
  const noPrice = wishRows([wish('a')], { ownedByCard: new Map(), prices: null, getCardData });
  assert.equal(noPrice[0].unit, null); assert.equal(noPrice[0].cost, null); assert.equal(noPrice[0].ch7, null);
});

test('wishRows: hit when the price is at or below the alert, near within 15 %', () => {
  const b = ROWS.find(r => r.cardId === 'b'); // 40 €, alert 44 → hit
  assert.equal(b.hit, true); assert.equal(b.ratio, 40 / 44);
  const d = ROWS.find(r => r.cardId === 'd'); // 20 €, alert 10 → not hit, ratio 2 → not near
  assert.equal(d.hit, false); assert.equal(d.near, false);
  const e = wishRows([wish('b', { max: 40 })], { ownedByCard: new Map(), prices, getCardData })[0]; // alert = price → hit
  assert.equal(e.hit, true);
  const f = wishRows([wish('b', { max: 40 / 1.1 })], { ownedByCard: new Map(), prices, getCardData })[0]; // 40 > 36,36 but ≤ 1,15×
  assert.equal(f.hit, false); assert.equal(f.near, true);
});

test('matchStatus / statusCounts: each status', () => {
  const counts = statusCounts(ROWS);
  assert.equal(counts.todo, 3);   // b, c, d (a is obtained)
  assert.equal(counts.hit, 1);    // b
  assert.equal(counts.noal, 1);   // c
  assert.equal(counts.done, 1);   // a
  assert.equal(counts.all, 4);
  assert.equal(matchStatus(ROWS[0], 'hit'), ROWS[0].hit);
  assert.equal(matchStatus(ROWS[0], 'nope'), matchStatus(ROWS[0], 'todo')); // unknown → todo
  assert.equal(WISH_STATUSES.length, 5);
});

test('filterWishRows: status + sets + multi-domain + priority + accent-free search', () => {
  const all = filterWishRows(ROWS, { status: 'all' });
  assert.equal(all.length, 4);
  assert.equal(filterWishRows(ROWS, { status: 'hit' }).length, 1);
  assert.deepEqual(filterWishRows(ROWS, { status: 'all', sets: ['VEN'] }).map(r => r.cardId), ['b']);
  assert.deepEqual(filterWishRows(ROWS, { status: 'all', domains: ['mind'] }).map(r => r.cardId), ['b']); // multi-domain
  assert.deepEqual(filterWishRows(ROWS, { status: 'all', domains: ['chaos'] }), []);
  assert.deepEqual(filterWishRows(ROWS, { status: 'all', priority: 3 }).map(r => r.cardId), ['a']);
  // accent-free, on the FR and EN full names and the number
  assert.deepEqual(filterWishRows(ROWS, { status: 'all', query: 'demolitioniste' }).map(r => r.cardId), ['a']);
  assert.deepEqual(filterWishRows(ROWS, { status: 'all', query: 'jinx' }).map(r => r.cardId), ['a']); // EN name
  assert.deepEqual(filterWishRows(ROWS, { status: 'all', query: 'ogn 12' }).map(r => r.cardId), ['a']); // set + number
  assert.deepEqual(filterWishRows(ROWS, { status: 'todo', query: 'seraphine' }).map(r => r.cardId), ['c']);
  assert.equal(filterWishRows(ROWS, { status: 'done', query: 'seraphine' }).length, 0); // status first
});

test('sortWishRows: prio, near, price, num, added — missing values last', () => {
  const byId = (rows) => rows.map(r => r.cardId);
  const prio = sortWishRows(ROWS, 'prio'); // a(★★★), then ★★ by price desc: b 40, d 20, c 5
  assert.deepEqual(byId(prio), ['a', 'b', 'd', 'c']);
  assert.deepEqual(byId(sortWishRows(ROWS, 'price')), ['b', 'd', 'a', 'c']);
  const todo = filterWishRows(ROWS, { status: 'todo' });
  const near = sortWishRows(todo, 'near'); // b (0,909), d (2), c (no alert → end)
  assert.deepEqual(byId(near), ['b', 'd', 'c']);
  assert.deepEqual(byId(sortWishRows(ROWS, 'num')), ['d', 'a', 'b', 'c']); // OGN 3, OGN 12, VEN 4, RAD 7
  assert.deepEqual(byId(sortWishRows(ROWS, 'added')), ['d', 'a', 'b', 'c']); // createdAt 300 first
  assert.equal(WISH_SORTS.length, 5);
  // without prices: everything « no value » goes last on price
  const np = wishRows([wish('a'), wish('c')], { ownedByCard: new Map(), prices: null, getCardData });
  assert.deepEqual(sortWishRows(np, 'price').map(r => r.cardId), ['a', 'c']); // stable, no crash
});

test('wishSets: only the sets of the wishes, catalogue order', () => {
  assert.deepEqual(wishSets(ROWS), ['OGN', 'VEN', 'RAD']);
});

test('wishBasket: obtained rows excluded, missing quantities', () => {
  const bk = wishBasket(ROWS);
  assert.equal(bk.count, 1 + 3 + 1); // b 1, c 3, d 1 (a obtained)
  assert.equal(bk.total, 40 * 1 + 5 * 3 + 20 * 1);
  assert.deepEqual(bk.items.map(i => [i.cardData.id, i.quantity]).sort(), [['b', 1], ['c', 3], ['d', 1]]);
  assert.equal(wishBasket(ROWS.filter(r => r.done)).count, 0);
});

test('gaugeGeometry: null without alert, cursor and target percentages, hit', () => {
  assert.equal(gaugeGeometry(10, null), null);
  assert.equal(gaugeGeometry(10, 0), null);
  const g = gaugeGeometry(10, 44);
  assert.equal(g.max, 44 * 1.35);
  assert.ok(Math.abs(g.targetPct - (44 / g.max) * 100) < 1e-9);
  assert.ok(Math.abs(g.curPct - (10 / g.max) * 100) < 1e-9);
  assert.equal(g.hit, true); assert.equal(g.gap, -34);
  const g2 = gaugeGeometry(50, 44);
  assert.equal(g2.hit, false); assert.equal(g2.gap, 6);
  const g3 = gaugeGeometry(null, 44); // no price: cursor at 0, not hit
  assert.equal(g3.hit, false); assert.equal(g3.curPct, 0); assert.equal(g3.gap, null);
});

test('alertFromDiscount: rounded to the cent, minimum 0,01 €, null without price', () => {
  assert.equal(alertFromDiscount(40.15, 0.10), 36.14); // 40,15 × 0,9 = 36,135 → 36,14
  assert.equal(alertFromDiscount(10, 0.30), 7);
  assert.equal(alertFromDiscount(0.02, 0.90), 0.01); // minimum
  assert.equal(alertFromDiscount(null, 0.10), null);
});

test('wishText: one « q Name » line per Cardmarket name, merged', () => {
  const t = wishText([{ cardData: CARDS.a, quantity: 2 }, { cardData: CARDS.b, quantity: 1 }, { cardData: CARDS.a, quantity: 1 }]);
  assert.equal(t, '3 Jinx, Demolitionist\n1 Akali, Brasher');
  assert.equal(wishText([]), '');
  assert.equal(wishText([{ cardData: CARDS.a, quantity: 0 }]), '');
});

test('priorityOf: absent or invalid = 2', () => {
  assert.equal(priorityOf({}), 2);
  assert.equal(priorityOf({ priority: 1 }), 1);
  assert.equal(priorityOf({ priority: 3 }), 3);
  assert.equal(priorityOf({ priority: 7 }), 2);
});

test('wish view remembered in localStorage (sanitized)', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  assert.deepEqual(loadWishView(), DEFAULT_WISH_VIEW);
  saveWishView({ status: 'hit', sets: ['VEN', 42], domains: ['mind'], priority: 3, query: 'akali', sort: 'near' });
  assert.equal(store.get(WISH_VIEW_KEY) != null, true);
  assert.deepEqual(loadWishView(), { status: 'hit', sets: ['VEN'], domains: ['mind'], priority: 3, query: 'akali', sort: 'near' });
  store.set(WISH_VIEW_KEY, '{"status":"nope","sort":"nope","priority":9,"sets":"x"}');
  assert.deepEqual(loadWishView(), { ...DEFAULT_WISH_VIEW });
  store.set(WISH_VIEW_KEY, 'not json');
  assert.deepEqual(loadWishView(), { ...DEFAULT_WISH_VIEW });
  delete globalThis.localStorage;
});

test('prix cible mobile : la jauge enregistre le prix (comme sur PC)', async () => {
  const { readFileSync } = await import('node:fs');
  const row = readFileSync(new URL('../src/components/collection/WishRowMobile.jsx', import.meta.url), 'utf8');
  assert.match(row, /onChange=\{v => onMaxPrice\?\.\(row\.cardId, v\)\}/);
  assert.doesNotMatch(row, /onChange=\{\(\) => \{\}\}/);
  const view = readFileSync(new URL('../src/components/collection/WishlistView.jsx', import.meta.url), 'utf8');
  assert.match(view, /onMaxPrice=\{\(id, v\) => wishlist\.setMaxPrice\(id, v\)\}/);
});

test('unknown, mixed and free copies are distinct in basket totals', async () => {
  const { estimateText, euro } = await import('../src/lib/prices.js');
  const unknown = { missing: 2, unit: null };
  assert.equal(wishBasket([unknown]).total, null);
  assert.equal(estimateText(wishBasket([unknown])), '—');
  const mixed = wishBasket([unknown, { missing: 3, unit: 0.1 }]);
  assert.equal(mixed.unpriced, 2);
  assert.equal(estimateText(mixed), '≥ ' + euro(0.3));
  assert.equal(estimateText(wishBasket([{ missing: 1, unit: 0 }])), euro(0));
});

test('target comparison excludes prior copies, missing payments and surplus', async () => {
  const { wishSavings } = await import('../src/lib/wishlistView.js');
  const since = new Date(2026, 2, 15).getTime();
  const copies = [1, null, 3, 5, 1].map((paid, i) => ({ paid, paidAt: '2026-03-' + (14 + i) }));
  assert.equal(wishSavings(copies, since, 6, 4), 4);
  assert.equal(wishSavings(copies, since, 6, 2), null);
  assert.equal(wishSavings(copies, since, null, 5), null);
});

test('history combines opponent, deck, result and local calendar days', async () => {
  const { filterHistory } = await import('../src/lib/matchStats.js');
  const m = { oppName: 'Émile', deckId: 'd', result: 'win', date: new Date(2026, 3, 2).getTime() };
  const rows = [m, { ...m, date: m.date - 1 }, { ...m, oppName: 'Bob' }, { ...m, deckId: 'x' }, { ...m, result: 'loss' }];
  assert.deepEqual(filterHistory(rows, { days: '7', deck: 'd', opponent: 'emile', result: 'win' }, String, new Date(2026, 3, 8, 15)), [m]);
});
