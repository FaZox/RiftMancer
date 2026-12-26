import './helpers.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSealed, isValidSealed, sealedTotals, openOne, openSourceLabel, sealedUnitValue, completionBySet, matchCatalog, migrateSealed, sealedAlerts, exitOne, realizedGain, exitsSummary, deckOwnership, balance } from '../src/lib/sealed.js';

test('normalizeSealed nettoie les champs', () => {
  const s = normalizeSealed({ kind: 'x', set: ' ogn ', name: ' Display ', qty: '3.7', paid: '12,5', value: -1, paidAt: 'hier' });
  assert.deepEqual(s, { kind: 'autre', set: 'OGN', name: 'Display', qty: 3, paid: 12.5, paidAt: null, value: null, sealedNote: '',
    cmProductId: null, lang: null, condition: 'intact', location: '', fees: null, status: 'stock', deposit: null, dueAt: null, targetPrice: null, wanted: false });
});

test('isValidSealed demande un nom', () => {
  assert.equal(isValidSealed({ name: '  ' }), false);
  assert.equal(isValidSealed({ name: 'Booster' }), true);
});

test('sealedTotals ignore les supprimés et multiplie par la quantité', () => {
  const t = sealedTotals([
    { qty: 2, paid: 4, value: 5 }, { qty: 1, paid: 100, value: 150 }, { qty: 9, paid: 1, value: 1, deleted: true }, { qty: 3 },
  ]);
  assert.deepEqual(t, { invested: 108, value: 160, count: 6, lines: 3, gain: 52 });
});

test('openOne retire 1 sans passer sous 0', () => {
  assert.equal(openOne({ qty: 2 }).qty, 1);
  assert.equal(openOne({ qty: 0 }), null);
  assert.equal(openSourceLabel({ name: 'Booster OGN' }), 'ouverture de Booster OGN');
});

test('nouveaux champs : exemple complet et valeurs invalides', () => {
  const s = normalizeSealed({ kind: 'vault', cmProductId: '845721', lang: ' fr ', condition: 'abime', location: ' Cave ', fees: '2,5', status: 'preorder', deposit: 10, dueAt: '2027-01-31', targetPrice: 50, wanted: true });
  assert.equal(s.kind, 'vault'); assert.equal(s.cmProductId, 845721); assert.equal(s.lang, 'FR'); assert.equal(s.condition, 'abime');
  assert.equal(s.location, 'Cave'); assert.equal(s.fees, 2.5); assert.equal(s.status, 'preorder'); assert.equal(s.deposit, 10);
  assert.equal(s.dueAt, '2027-01-31'); assert.equal(s.targetPrice, 50); assert.equal(s.wanted, true);
  const d = normalizeSealed({ condition: 'x', status: 'y', cmProductId: 'abc', dueAt: 'demain' });
  assert.equal(d.condition, 'intact'); assert.equal(d.status, 'stock'); assert.equal(d.cmProductId, null); assert.equal(d.dueAt, null); assert.equal(d.lang, null);
});

const prices = { sealed: { 1: [100, 90, 95, 98], 2: [20, 18, 19, 20] } };
const catalog = { version: 1, products: {
  1: { kind: 'display', set: 'OGN', name: 'Origins Booster Box', nameFr: 'Display Origines', lang: null },
  2: { kind: 'booster', set: 'OGN', name: 'Origins Booster', nameFr: null, lang: null },
  3: { kind: 'deck', set: 'SFD', name: 'Proving Grounds (French)', nameFr: null, lang: 'FR' },
  4: { kind: 'deck', set: 'SFD', name: 'Proving Grounds', nameFr: null, lang: null },
} };

test('sealedUnitValue : prix Cardmarket puis repli sur la valeur saisie', () => {
  assert.equal(sealedUnitValue({ cmProductId: 1, value: 5 }, prices), 100);
  assert.equal(sealedUnitValue({ cmProductId: 9, value: 5 }, prices), 5);
  assert.equal(sealedUnitValue({}, prices), null);
});

test('sealedTotals avec prix, ignore précommandes et quantité 0', () => {
  const t = sealedTotals([
    { qty: 2, paid: 50, cmProductId: 1 }, { qty: 1, paid: 5, value: 8 }, { qty: 3, paid: 9, status: 'preorder' }, { qty: 0, wanted: true },
  ], prices);
  assert.deepEqual(t, { invested: 105, value: 208, count: 3, lines: 2, gain: 103 });
});

test('completionBySet compte les produits distincts possédés', () => {
  const c = completionBySet([{ cmProductId: 1, qty: 2 }, { cmProductId: 1, qty: 1 }, { cmProductId: 2, qty: 0 }], catalog);
  assert.deepEqual(c, { OGN: { owned: 1, total: 2, pct: 50 }, SFD: { owned: 0, total: 2, pct: 0 } });
});

test('matchCatalog : accents, Display = Booster Box, fiche sans langue préférée', () => {
  assert.equal(matchCatalog('Origins Display', catalog), '1');
  assert.equal(matchCatalog('display ORIGINES', catalog), '1');
  assert.equal(matchCatalog('Origins  booster!', catalog), '2');
  assert.equal(matchCatalog('Proving Grounds', catalog), '4');
  assert.equal(matchCatalog('Proving Grounds (French)', catalog), '3');
  assert.equal(matchCatalog('Inconnu', catalog), null);
  assert.equal(matchCatalog('', catalog), null);
});

test('migrateSealed ne renvoie que les produits à rattacher', () => {
  const r = migrateSealed([{ id: 'a', name: 'Origins Booster' }, { id: 'b', name: 'X' }, { id: 'c', name: 'Origins Booster', cmProductId: 2 }, { id: 'd', name: 'Origins Booster', deleted: true }], catalog);
  assert.deepEqual(r, [{ id: 'a', name: 'Origins Booster', cmProductId: 2 }]);
});

test('sealedAlerts : prix cible atteint', () => {
  const a = sealedAlerts([{ id: 1, cmProductId: 2, targetPrice: 25 }, { id: 2, cmProductId: 1, targetPrice: 50 }, { id: 3, cmProductId: 2 }], prices);
  assert.deepEqual(a.map(x => x.id), [1]);
});

test('exitOne retire 1 et décrit la sortie, jamais sous 0', () => {
  const r = exitOne({ id: 'z', name: 'Booster', qty: 2, paid: 4, cmProductId: 2 }, { kind: 'vendu', price: 10, fees: 1, at: '2026-12-01' });
  assert.equal(r.item.qty, 1);
  assert.deepEqual(r.exit, { sealedId: 'z', cmProductId: 2, name: 'Booster', kind: 'vendu', qty: 1, price: 10, fees: 1, paidUnit: 4, at: '2026-12-01', note: '' });
  assert.equal(realizedGain(r.exit), 5);
  assert.equal(exitOne({ qty: 0 }, { kind: 'vendu' }), null);
  assert.equal(exitOne({ qty: 1 }, { kind: 'zzz' }).exit.kind, 'vendu');
});

test('realizedGain : null hors vente', () => {
  assert.equal(realizedGain({ kind: 'offert', price: 5, paidUnit: 1 }), null);
  assert.equal(realizedGain({ kind: 'vendu', price: 3, fees: 0.5, paidUnit: 4 }), -1.5);
  assert.equal(realizedGain({ kind: 'vendu', price: 3, paidUnit: null }), null);
  assert.deepEqual(exitsSummary([{ kind: 'vendu', price: 10, paidUnit: 4 }, { kind: 'vendu', price: 9, paidUnit: null }, { kind: 'offert' }]), { gain: 6, sold: 2, unknown: 1 });
  assert.deepEqual(exitsSummary([]), { gain: null, sold: 0, unknown: 0 });
});

test('deckOwnership : possession par clé (variantes), manquants et cartes regroupées', () => {
  const dl = [{ cardId: 'OGN-001', n: 3 }, { cardId: 'OGN-002', n: 1 }, { cardId: 'OGN-003', n: 2 }];
  const key = (id) => `o:${id === 'OGN-001a' ? 'OGN-001' : id}`;
  const r = deckOwnership(dl, new Map([['o:OGN-001', 2], ['o:OGN-002', 5]]), key);
  assert.equal(r.owned, 3); assert.equal(r.total, 6);
  assert.deepEqual(r.missing, [{ cardId: 'OGN-001', n: 1 }, { cardId: 'OGN-003', n: 2 }]);
  assert.deepEqual(r.cards, [{ cardId: 'OGN-001', n: 3, have: 2 }, { cardId: 'OGN-002', n: 1, have: 1 }, { cardId: 'OGN-003', n: 2, have: 0 }]);
  assert.deepEqual(deckOwnership([{ cardId: 'A', n: 1 }, { cardId: 'A', n: 2 }], new Map([['A', 2]])).cards, [{ cardId: 'A', n: 3, have: 2 }]);
  assert.deepEqual(deckOwnership([], new Map()), { owned: 0, total: 0, missing: [], cards: [] });
});

test('balance : penche vers le moins cher', () => {
  assert.deepEqual(balance(6.8, 19.06), { cheaper: 'cards', saving: 12.26 });
  assert.deepEqual(balance(30, 19.06), { cheaper: 'product', saving: 10.94 });
  assert.deepEqual(balance(5, 5), { cheaper: null, saving: 0 });
  assert.deepEqual(balance(NaN, 5), { cheaper: null, saving: 0 });
});
