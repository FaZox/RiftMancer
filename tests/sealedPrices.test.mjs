// Sealed products: prices (phone ESM = PC CJS), history, catalog helpers and the catalog script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import './helpers.mjs'; // build-time globals of the app

const phone = await import('../src/lib/priceBuilder.js');
const { sealedPrice, sealedHistory, sealedChange, newSealedProducts } = await import('../src/lib/sealedCatalog.js');
const { mergeCatalog, productKind, productSet, productLang } = await import('../scripts/build-sealed-catalog.mjs');
const pc = createRequire(import.meta.url)('../electron/prices.cjs');

const prod = (idProduct, name, categoryName, extra = {}) => ({ idProduct, name, categoryName, idExpansion: 6286, dateAdded: '2025-08-28 14:25:13', ...extra });
const nonsingles = { products: [
  prod(1, 'Origins Booster Box', 'Riftbound Display'),
  prod(2, 'Origins Booster', 'Riftbound Booster'),
  prod(3, 'Common Set', 'RB Set'),
  prod(4, 'Jinx Trial Deck', 'Riftbound Riftbound Box Sets'),
  prod(5, 'No Price', 'Riftbound Booster'),
] };
const guideById = new Map([
  [1, { idProduct: 1, trend: 100, low: 90, avg7: 98, avg30: null }],
  [2, { idProduct: 2, trend: 0, avg: 4.123, low: 3.5, avg7: 4, avg30: 4.2 }],
  [3, { idProduct: 3, trend: 9, low: 8 }],
  [4, { idProduct: 4, trend: 20, low: 18, avg7: 19, avg30: 21 }],
]);
const day = (n) => new Date(Date.UTC(2026, 0, 1) + n * 86400000).toISOString().slice(0, 10);

test('buildSealedPrices leaves out « RB Set » and unpriced products, trend falls back on avg', () => {
  for (const { buildSealedPrices } of [phone, pc]) {
    const s = buildSealedPrices(nonsingles, guideById);
    assert.deepEqual(Object.keys(s).sort(), ['1', '2', '4']);
    assert.deepEqual(s[1], [100, 90, 98, null]);
    assert.deepEqual(s[2], [4.12, 3.5, 4, 4.2]);
  }
});

test('updateSealedHistory adds a day and keeps the history, phone = PC', () => {
  const run = (fn) => {
    let h = null;
    for (let n = 0; n < 40; n++) h = fn(h, day(n), { 1: [100 + n, 90, 98, null] });
    h = fn(h, day(40), { 1: [141, 90, 98, null], 2: [5, 4, 4, 4] });
    return h;
  };
  const a = run(phone.updateSealedHistory), b = run(pc.updateSealedHistory);
  assert.deepEqual(a, b);
  assert.equal(a.sealed[1].length, a.days.length);
  assert.equal(a.sealed[1].at(-1), 141);
  assert.equal(a.sealed[2].at(-1), 5);
  assert.equal(a.days.at(-1), day(40));
  assert.ok(a.days.length < 41, 'thinned beyond a month');
});

test('buildPriceTable: sealed, sealedHist, sealedKnown; a failed download keeps the former sealed', () => {
  const catalog = [];
  const guide = { createdAt: '2026-12-20T09:00:00+0100', priceGuides: [...guideById.values()] };
  const t1 = phone.buildPriceTable(catalog, { products: [] }, guide, {}, null, nonsingles);
  assert.equal(t1.format, 3);
  assert.equal(Object.keys(t1.sealed).length, 3);
  assert.deepEqual(t1.sealedKnown, ['1', '2', '4']);
  assert.equal(sealedPrice(t1, 1), 100);
  const t2 = phone.buildPriceTable(catalog, { products: [] }, guide, {}, t1, null);
  assert.deepEqual(t2.sealed, t1.sealed);
  assert.deepEqual(t2.sealedHist, t1.sealedHist);
});

test('sealedPrice / sealedHistory / sealedChange', () => {
  const prices = { sealed: { 1: [100, 90, 98, null] }, sealedHist: { days: ['2026-12-10', '2026-12-19', '2026-12-20'], sealed: { 1: [80, 95, 100] } } };
  assert.equal(sealedPrice(prices, 1, 'low'), 90);
  assert.equal(sealedPrice(prices, 1, 'avg7'), 98);
  assert.equal(sealedPrice(prices, 9), null);
  assert.equal(sealedHistory(prices, 1).length, 3);
  const today = Date.parse('2026-12-20T12:00:00Z');
  assert.equal(Math.round(sealedChange(prices, 1, 7, today)), 25); // vs 12-10... latest point ≤ 12-14
  assert.equal(sealedChange(prices, 1, 30, today), null); // history too short
  assert.equal(sealedChange(prices, 2, 7, today), null);
});

test('newSealedProducts: those of Cardmarket the catalog does not have', () => {
  const prices = { sealed: { 1: [1], 2: [2], 3: [3] } };
  assert.deepEqual(newSealedProducts(prices, { version: 1, products: { 1: {} } }).sort(), ['2', '3']);
  assert.deepEqual(newSealedProducts(prices, { 1: {}, 2: {}, 3: {} }), []);
});

test('catalog script: kinds, sets, languages, merge keeps the hand-written fields', () => {
  assert.equal(productKind(prod(1, 'Jinx Trial Deck', 'Riftbound Riftbound Box Sets')), 'deck');
  assert.equal(productKind(prod(1, 'Vendetta Vault (French)', 'Riftbound Riftbound Box Sets')), 'vault');
  assert.equal(productKind(prod(1, 'Legacy Pre-Rift Kit: Noxus', 'Riftbound Riftbound Box Sets')), 'kit');
  assert.equal(productKind(prod(1, 'Worlds Bundle 2025', 'Riftbound Riftbound Box Sets')), 'bundle');
  assert.equal(productKind(prod(1, 'Arcane Box Set', 'Riftbound Riftbound Box Sets')), 'coffret');
  assert.equal(productSet(prod(1, 'Spiritforged Nexus Night Promo Booster', 'Riftbound Booster', { idExpansion: 6483 })), 'SFD');
  assert.equal(productLang(prod(1, 'Proving Grounds (French)', 'x')), 'FR');
  assert.equal(productLang(prod(1, 'Origins Booster (Chinese, Slim)', 'x')), 'CN');
  assert.equal(productLang(prod(1, 'Origins Booster', 'x')), null);
  const first = mergeCatalog(null, nonsingles);
  assert.deepEqual(Object.keys(first.catalog.products), ['1', '2', '5']);
  assert.equal(first.catalog.products[2].contents.boosters, 1);
  const edited = structuredClone(first.catalog);
  edited.products[1].nameFr = 'Display Origines'; edited.products[1].msrp = 99; edited.products[1].badges = ['exclusif'];
  edited.products[1].contents.decklist = [{ cardId: 'OGN-001', n: 1 }];
  const again = mergeCatalog(edited, { products: [...nonsingles.products, prod(6, 'New Booster', 'Riftbound Booster')] });
  assert.deepEqual(again.added, ['6']);
  assert.equal(again.catalog.products[1].nameFr, 'Display Origines');
  assert.equal(again.catalog.products[1].msrp, 99);
  assert.deepEqual(again.catalog.products[1].badges, ['exclusif']);
  assert.equal(again.catalog.products[1].contents.decklist.length, 1);
});

test('productsForCard : decklist (variante), promo, booster du set, set sans booster', async () => {
  const { productsForCard } = await import('../src/lib/sealedCatalog.js');
  const cat = { products: {
    1: { kind: 'deck', set: 'OGN', contents: { decklist: [{ cardId: 'OGN-001', n: 3 }, { cardId: 'OGN-001a', n: 1 }], promos: [], random: null } },
    2: { kind: 'booster', set: 'OGN', contents: { decklist: [], promos: [], random: { set: 'OGN' } } },
    3: { kind: 'kit', set: 'SFD', contents: { decklist: [], promos: ['OGN-001'], random: null } },
    4: { kind: 'booster', set: 'SFD', contents: { decklist: [], promos: [], random: { set: 'SFD' } } },
  } };
  const oracle = (id) => id.replace(/a$/, '');
  assert.deepEqual(productsForCard('OGN-001a', cat, oracle), [
    { idProduct: '1', how: 'garanti', n: 4 }, { idProduct: '3', how: 'promo', n: 1 }, { idProduct: '2', how: 'hasard', n: 0 }]);
  assert.deepEqual(productsForCard('RAD-010', cat, oracle), []);
});

test('EXCLUDED: 6-display cases and Trial Decks are not catalogued', async () => {
  const { EXCLUDED } = await import('../scripts/build-sealed-catalog.mjs');
  for (const n of ['Origins Case (6x Booster Box)', 'Origins Case (French)', 'Jinx Trial Deck']) assert.ok(EXCLUDED.test(n), n);
  assert.ok(!EXCLUDED.test('Origins Booster Box'));
});

test('productsForCard : un seul booster par extension, sans variantes de langue ni de format', async () => {
  const { productsForCard } = await import('../src/lib/sealedCatalog.js');
  const b = (name, lang) => ({ kind: 'booster', set: 'OGN', name, ...(lang ? { lang } : {}), contents: { random: { set: 'OGN' } } });
  const cat = { products: {
    1: b('Origins Sleeved Booster'), 2: b('Origins Booster'), 3: b('Origins Nexus Night Promo Booster'),
    4: b('Origins Booster (Chinese, Jumbo)', 'CN'), 5: b('Origins Booster (Chinese, Slim)', 'CN'), 6: b('Origins Booster (French)', 'FR'),
  } };
  assert.deepEqual(productsForCard('OGN-001', cat), [{ idProduct: '2', how: 'hasard', n: 0 }]);
});
