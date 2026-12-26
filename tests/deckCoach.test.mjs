import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.__BUILD_TIME__ = 'test';
const { deckProfile, playableOdds, simulateCurve, suggestSwaps, applySwap } = await import('../src/lib/deckCoach.js');
const { saveVersion, diffVersions } = await import('../src/lib/deckVersions.js');

const DB = {
  leg: { id: 'leg', type: 'legend', nameEn: 'L', domains: ['fury', 'mind'] },
};
const add = (id, energy, extra = {}) => (DB[id] = { id, energy, type: 'unit', nameEn: id, domains: ['fury'], ...extra });
for (let i = 0; i < 14; i++) { add(`one${i}`, 1); add(`big${i}`, 9); add(`mid${i}`, 2); }
add('cheap', 2);
add('fix', 6);
add('off', 1, { domains: ['order'] });
add('sig', 1, { signature: true });
add('tok', 1, { superTypes: ['token'] });
add('spell', 1, { type: 'spell' });
const get = (id) => DB[id];
const slot = (cardId, quantity) => ({ cardId, zone: 'main', quantity });
const deckOf = (cards) => ({ id: 'd', legendId: 'leg', cards });
const ones = deckOf(Array.from({ length: 14 }, (_, i) => slot(`one${i}`, 3)));
const heavy = deckOf([...Array.from({ length: 4 }, (_, i) => slot(`big${i}`, 3)), ...Array.from({ length: 10 }, (_, i) => slot(`mid${i}`, 3))]);

test('profil et courbe', () => {
  const p = deckProfile(heavy, get);
  assert.equal(p.size, 42);
  assert.equal(p.curve[7], 12);
  assert.equal(p.types.unit, 42);
});

test('même graine, même résultat', () => {
  assert.deepEqual(simulateCurve(heavy, get, { n: 200 }), simulateCurve(heavy, get, { n: 200 }));
});

test('deck vide : aucun NaN', () => {
  const empty = deckOf([]);
  const all = [deckProfile(empty, get), playableOdds(empty, get), simulateCurve(empty, get), suggestSwaps(empty, get, { candidates: [DB.cheap] })];
  assert.ok(!JSON.stringify(all).includes('null'));
});

test('tout à 1 : rien de bloqué ; douze cartes à 9 : bloquées', () => {
  assert.deepEqual(simulateCurve(ones, get).stuck, []);
  const stuck = simulateCurve(heavy, get).stuck;
  assert.equal(stuck.length, 3);
  assert.ok(stuck.every((s) => s.cardId.startsWith('big') && s.rate >= 0.5));
});

test('playableOdds croissant', () => {
  const p = playableOdds(heavy, get).map((r) => r.p);
  p.slice(1).forEach((v, i) => assert.ok(v >= p[i]));
});

test('échanges : gain réel, ni hors domaine, ni Signature, ni jeton, ni 4e copie ; deck intact', () => {
  const full = deckOf([...heavy.cards, slot('cheap', 3)]);
  const before = structuredClone(full);
  const candidates = [DB.cheap, DB.off, DB.sig, DB.tok, DB.spell, DB.fix];
  const swaps = suggestSwaps(full, get, { candidates });
  assert.ok(swaps.length >= 1);
  for (const s of swaps) {
    assert.equal(s.to, 'fix');
    assert.ok(s.after - s.before >= 0.01);
  }
  assert.equal(new Set(swaps.map((s) => s.from)).size, swaps.length);
  assert.deepEqual(full, before);
  assert.deepEqual(suggestSwaps(full, get, { candidates: [DB.off] }), []);
});

test('plusieurs copies, dans la limite des exemplaires libres et permis', () => {
  const full = deckOf([...heavy.cards, slot('cheap', 1)]);
  const free = { cheap: 5, fix: 2 };
  const run = (opts) => suggestSwaps(full, get, { candidates: [DB.cheap, DB.fix], freeOf: (c) => free[c.id] ?? 0, ...opts });
  const swaps = run();
  assert.ok(swaps.some((s) => s.qty > 1));
  const qtyOf = (list, id) => list.filter((s) => s.to === id).reduce((a, s) => a + s.qty, 0);
  assert.ok(qtyOf(swaps, 'cheap') <= 2); // 3 permis, 1 déjà dans le deck
  assert.ok(qtyOf(swaps, 'fix') <= 2); // 2 libres
  assert.ok(run({ limitOf: () => 1 }).every((s) => s.qty === 1));
  assert.deepEqual(run({ candidates: [] }), []);
});

test('main vide en fin de partie', () => {
  assert.ok(simulateCurve(ones, get).emptyRate > 0.5);
  assert.equal(simulateCurve(deckOf([]), get).emptyRate, 0);
});

test('appliquer : une version garde l’ancienne liste, le nouveau deck diffère d’une carte', () => {
  const versioned = saveVersion(heavy, 'Avant le coach', 1);
  const next = applySwap(versioned, { from: 'big0', to: 'cheap', qty: 1 });
  assert.equal(next.cards.find((s) => s.cardId === 'big0').quantity, 2);
  assert.equal(next.cards.find((s) => s.cardId === 'cheap').quantity, 1);
  assert.equal(next.versions.at(-1).cards.find((s) => s.cardId === 'big0').quantity, 3);
  assert.equal(heavy.cards[0].quantity, 3);
  assert.ok(diffVersions(next.versions.at(-1), next));
});
