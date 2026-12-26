// Alertes de la liste de souhaits : prix cible, baisse sur 7 jours, pas de répétition.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const { wishAlerts, takeNewWishAlerts, rowAlert } = await import('../src/lib/wishAlerts.js');

const DAY = 86400000;
const NOW = Date.parse('2026-11-17T12:00:00Z');
const ago = (n) => new Date(NOW - n * DAY).toISOString().slice(0, 10);

// a: sous sa cible · b: −40 % · c: −10 % · d: −40 % mais obtenue · e: sans historique
const prices = {
  cards: { a: [5], b: [6], c: [9], d: [6], e: [3] },
  hist: { days: [ago(7), ago(0)], cards: { a: [5, 5], b: [10, 6], c: [10, 9], d: [10, 6] } },
};
const wish = (cardId, o = {}) => ({ id: `wish:${cardId}`, cardId, quantity: 1, ...o });
const items = [wish('a', { maxPrice: 6 }), wish('b'), wish('c', { maxPrice: 8 }), wish('d', { maxPrice: 7 }), wish('e', { deleted: true, maxPrice: 9 })];
const run = (list = items, p = prices) => wishAlerts(p, list, { owned: id => (id === 'd' ? 1 : 0), ref: 'trend', today: NOW });
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('prix atteint ou baisse de 15 % ; ni les souhaits comblés ni les retirés', () => {
  assert.deepEqual(run().map(a => [a.cardId, a.hit, a.drop]), [['a', true, false], ['b', false, true]]);
  assert.deepEqual(wishAlerts(null, items), []);
});

test('une alerte vue n’est pas re-signalée, sauf disparue puis revenue ou cible changée', () => {
  const storage = memory();
  assert.deepEqual(takeNewWishAlerts(run(), storage).map(a => a.cardId), ['a', 'b']);
  assert.deepEqual(takeNewWishAlerts(run(), storage), []);
  const retargeted = [wish('a', { maxPrice: 5.5 }), wish('b')];
  assert.deepEqual(takeNewWishAlerts(run(retargeted), storage).map(a => a.cardId), ['a']);
  takeNewWishAlerts([], storage);
  assert.equal(takeNewWishAlerts(run(), storage).length, 2);
});

test('pastilles d’une ligne', () => {
  assert.deepEqual(rowAlert({ hit: true, done: false, ch7: -2 }), { hit: true, drop: false });
  assert.deepEqual(rowAlert({ hit: false, done: false, ch7: -15 }), { hit: false, drop: true });
  assert.deepEqual(rowAlert({ hit: false, done: true, ch7: -40 }), { hit: false, drop: false });
});
