// @needs-card-content (src/lib/threshold.js → groupKey lit le catalogue via getMatcher)
// Écran d'ouverture « Le Seuil » (PLAN-ouverture-seuil.md, PLAN-mobile-univers.md § 2) : src/lib/threshold.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadCatalog } from './helpers.mjs';

await loadCatalog();

const { allCards } = await import('../src/lib/catalog.js');
const { getMatcher } = await import('../src/lib/cardMatcher.js');
const { recentDistinct, shouldShowThreshold, readSkip, writeSkip, SEUIL_SKIP_KEY } = await import('../src/lib/threshold.js');

const cards = allCards();
const getCardData = (id) => getMatcher().getCardData(id);

// Deux cartes différentes + leurs variantes (même groupKey) pour tester le dédoublonnage.
const a = cards[0];
const b = cards.find(c => c.id !== a.id && (c.type !== a.type || c.name !== a.name));
const aVariants = cards.filter(c => c.name === a.name && c.id !== a.id);
const aVar = aVariants[0] || null;

const NOW = Date.now();
const copy = (cardId, at, extra = {}) => ({ cardId, createdAt: at, quantity: 1, deleted: false, source: 'scan', ...extra });

test('recentDistinct : ordre du plus récent au plus ancien', () => {
  const copies = [copy(a.id, NOW - 3000), copy(b.id, NOW - 1000), copy(a.id, NOW - 2000)];
  const r = recentDistinct(copies, getCardData, 5);
  assert.deepEqual(r.map(x => x.cardId), [b.id, a.id]);
});

test('recentDistinct : les variantes d’une même carte ne comptent qu’une fois', () => {
  if (!aVar) return; // pas de variante pour cette carte dans le catalogue
  const copies = [copy(a.id, NOW - 1000), copy(aVar.id, NOW - 2000), copy(b.id, NOW - 3000)];
  const r = recentDistinct(copies, getCardData, 5);
  assert.equal(r.length, 2);
  assert.equal(r[0].cardId, a.id); // le plus récent des deux variantes gagne
  assert.equal(r[1].cardId, b.id);
});

test('recentDistinct : moins de n résultats si moins de cartes, et jamais plus que n', () => {
  const copies = [copy(a.id, NOW - 1000)];
  assert.equal(recentDistinct(copies, getCardData, 5).length, 1);
  const many = [a, b, ...cards.filter(c => c.id !== a.id && c.id !== b.id)].slice(0, 8)
    .map((c, i) => copy(c.id, NOW - i * 1000));
  assert.equal(recentDistinct(many, getCardData, 5).length, 5);
  assert.equal(recentDistinct([], getCardData, 5).length, 0);
});

test('recentDistinct : copies supprimées et sans createdAt ignorées', () => {
  const copies = [copy(a.id, NOW - 1000, { deleted: true }), { cardId: b.id }, copy(b.id, NOW - 2000)];
  const r = recentDistinct(copies, getCardData, 5);
  assert.deepEqual(r.map(x => x.cardId), [b.id]);
});

test('shouldShowThreshold : affiché seulement avec des cartes, sans skip, sans nav en attente', () => {
  assert.equal(shouldShowThreshold({ skip: false, hasCards: true, pendingNav: false }), true);
  assert.equal(shouldShowThreshold({ skip: true, hasCards: true, pendingNav: false }), false);
  assert.equal(shouldShowThreshold({ skip: false, hasCards: false, pendingNav: false }), false);
  assert.equal(shouldShowThreshold({ skip: false, hasCards: true, pendingNav: true }), false);
  assert.equal(shouldShowThreshold({}), false);
});

test('readSkip / writeSkip : rf_seuil_skip', () => {
  const store = new Map();
  const storage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  assert.equal(readSkip(storage), false);
  writeSkip(true, storage);
  assert.equal(store.get(SEUIL_SKIP_KEY), '1');
  assert.equal(readSkip(storage), true);
  writeSkip(false, storage);
  assert.equal(readSkip(storage), false);
});

test('shouldShowThreshold : une seule fois par jour', () => {
  const base = { hasCards: true, today: '2026-12-18' };
  assert.equal(shouldShowThreshold({ ...base, lastShown: '2026-12-17' }), true);
  assert.equal(shouldShowThreshold({ ...base, lastShown: null }), true);
  assert.equal(shouldShowThreshold({ ...base, lastShown: '2026-12-18' }), false);
});

test('markShownToday / readLastShown / dayKey', async () => {
  const { markShownToday, readLastShown, dayKey } = await import('../src/lib/threshold.js');
  const store = new Map();
  const storage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  assert.equal(readLastShown(storage), null);
  markShownToday(storage, '2026-12-18');
  assert.equal(readLastShown(storage), '2026-12-18');
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});
