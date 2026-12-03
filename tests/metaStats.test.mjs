// Méta « Mon Cercle » (PLAN-jeux-pages.md § 7) : src/lib/metaStats.js.
import { test } from 'node:test';

import assert from 'node:assert/strict';

const { circleMeta, listTypeFor, tierOf, DAY } = await import('../src/lib/metaStats.js');

const NOW = new Date(2026, 10, 29, 20, 0, 0).getTime();

const duel = (date, myLegendId, oppLegendId, result, extra = {}) => ({
  date, mode: '1v1', myLegendId, oppLegendId, result, ...extra,
});

test('circleMeta : présence, victoires, matchups, tier', () => {
  const matches = [
    duel(NOW - DAY, 'L1', 'L2', 'win', { deckId: 'd1' }),
    duel(NOW - 2 * DAY, 'L1', 'L3', 'win', { deckId: 'd1' }),
    duel(NOW - 3 * DAY, 'L1', 'L2', 'loss', { deckId: 'd1' }),
    duel(NOW - 4 * DAY, 'L2', 'L1', 'win', { deckId: 'd2' }),
    duel(NOW - 40 * DAY, 'L1', 'L2', 'loss', { deckId: 'd1' }), // hors fenêtre 30 j
  ];
  const decks = [
    { id: 'd1', legendId: 'L1', cards: [{ cardId: 'c1', zone: 'main', quantity: 3 }] },
    { id: 'd2', legendId: 'L2', cards: [] },
  ];
  const rows = circleMeta({ matches, decks, now: NOW });
  assert.equal(rows.length, 2);
  const l1 = rows.find(r => r.legendId === 'L1');
  assert.equal(l1.n, 4);
  assert.equal(l1.w, 2);
  assert.equal(l1.share, 80);
  assert.equal(l1.winrate, 50);
  assert.deepEqual(l1.matchups.map(m => m.opp).sort(), ['L2', 'L3']);
  assert.equal(l1.matchups.find(m => m.opp === 'L2').winrate, 33); // 1 V, 2 D contre L2
  assert.equal(l1.deck.id, 'd1', 'liste type = deck le plus joué avec L1');
  assert.ok(['S', 'A', 'B', 'C'].includes(l1.tier));
});

test('circleMeta : tendance = présence 7 j moins présence 30 j', () => {
  const matches = [
    ...Array.from({ length: 5 }, (_, i) => duel(NOW - i * DAY, 'L1', 'L2', 'win')),   // 5 récents
    ...Array.from({ length: 5 }, (_, i) => duel(NOW - (10 + i) * DAY, 'L2', 'L1', 'win')), // 5 il y a 10-14 j
  ];
  const rows = circleMeta({ matches, now: NOW });
  const r1 = rows.find(r => r.legendId === 'L1');
  const r2 = rows.find(r => r.legendId === 'L2');
  assert.equal(r1.trend, 100, 'L1 : 100 % des 5 derniers matchs vs 0 % avant → +100');
  assert.equal(r2.trend, -100, 'L2 : -100');
  assert.ok(r1 && r2);
});

test('circleMeta : sans match → liste vide (état vide propre)', () => {
  assert.deepEqual(circleMeta({ matches: [], decks: [], now: NOW }), []);
  assert.deepEqual(circleMeta({ matches: [{ deleted: true, myLegendId: 'L1', result: 'win' }], now: NOW }), []);
});

test('tierOf : S / A / B / C selon présence et victoires', () => {
  assert.equal(tierOf(15, 60), 'S');
  assert.equal(tierOf(10, 52), 'A');
  assert.equal(tierOf(5, 30), 'B');
  assert.equal(tierOf(1, 100), 'C');
});

test('listTypeFor : deck le plus joué, sinon le deck de la Légende', () => {
  const decks = [{ id: 'd1', legendId: 'L1', cards: [] }, { id: 'd2', legendId: 'L1', cards: [] }];
  const matches = [duel(1, 'L1', 'L2', 'win', { deckId: 'd2' }), duel(2, 'L1', 'L2', 'win', { deckId: 'd2' }), duel(3, 'L1', 'L2', 'loss', { deckId: 'd1' })];
  assert.equal(listTypeFor('L1', decks, matches).id, 'd2');
  assert.equal(listTypeFor('L1', decks, []).id, 'd1', 'sans match → premier deck de la Légende');
  assert.equal(listTypeFor(null, decks, matches), null);
});
