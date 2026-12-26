// Elo du Cercle (PLAN-jeux-pages.md § 4) : src/lib/elo.js.
import { test } from 'node:test';

import assert from 'node:assert/strict';

const {
  computeLadder, h2h, nemesis, sparkPoints, expectedScore, readEloReset, writeEloReset, ELO_START, ELO_RESET_KEY,
} = await import('../src/lib/elo.js');

const P = [{ id: 'me', name: 'Toi' }, { id: 'hugo', name: 'Hugo' }, { id: 'lea', name: 'Léa' }];

const m = (date, me, opp, result, id = `m${date}-${me}-${opp}`) => ({ id, date, me, opp, result });

test('expectedScore : 50 % entre égaux, symétrique', () => {
  assert.equal(expectedScore(1500, 1500), 0.5);
  assert.ok(Math.abs(expectedScore(1600, 1500) + expectedScore(1500, 1600) - 1) < 1e-9);
});

test('computeLadder : déterministe (même ordre → même classement)', () => {
  const matches = [m(1, 'me', 'hugo', 'win'), m(2, 'hugo', 'lea', 'loss'), m(3, 'me', 'lea', 'draw')];
  const a = computeLadder(P, matches);
  const b = computeLadder(P, [...matches].reverse().sort((x, y) => x.date - y.date || x.id.localeCompare(y.id)));
  assert.deepEqual([...a.values()].map(r => [r.id, r.elo]), [...b.values()].map(r => [r.id, r.elo]));
});

test('computeLadder : victoire contre un égal rapporte ~16 points (K=32)', () => {
  const [r] = [...computeLadder(P, [m(1, 'me', 'hugo', 'win')]).values()].filter(x => x.id === 'me');
  assert.equal(r.elo, ELO_START + 16);
  assert.equal(r.w, 1);
  assert.equal(r.streak, 1);
  assert.deepEqual(r.hist, [ELO_START + 16]);
});

test('computeLadder : la remise à zéro ignore les matchs antérieurs', () => {
  const matches = [m(10, 'me', 'hugo', 'win'), m(100, 'me', 'hugo', 'loss')];
  const all = computeLadder(P, matches);
  const reset = computeLadder(P, matches, { resetAt: 50 });
  assert.ok(Math.abs(all.get('me').elo - ELO_START) <= 2, 'win puis loss contre un égal → ~retour à 1500');
  assert.equal(reset.get('me').elo, ELO_START - 16, 'seul le match après la remise compte');
  assert.equal(reset.get('me').hist.length, 1);
});

test('readEloReset / writeEloReset : stockage local', () => {
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  assert.equal(readEloReset(storage), null);
  writeEloReset(12345, storage);
  assert.equal(readEloReset(storage), 12345);
  assert.equal(store.get(ELO_RESET_KEY), '12345');
  writeEloReset(null, storage);
  assert.equal(readEloReset(storage), null);
});

test('h2h : bilan dans les deux sens, null sans match', () => {
  const matches = [m(1, 'me', 'hugo', 'win'), m(2, 'hugo', 'me', 'win'), m(3, 'me', 'hugo', 'loss')];
  assert.deepEqual(h2h(matches, 'me', 'hugo'), [1, 2]);
  assert.deepEqual(h2h(matches, 'hugo', 'me'), [2, 1]);
  assert.equal(h2h(matches, 'me', 'lea'), null);
  assert.equal(h2h([{ ...m(1, 'me', 'hugo', 'win'), deleted: true }], 'me', 'hugo'), null);
});

test('nemesis : pire bilan avec au moins 3 matchs', () => {
  const matches = [
    m(1, 'me', 'hugo', 'win'), m(2, 'me', 'hugo', 'win'), m(3, 'me', 'hugo', 'win'), // 3-0
    m(4, 'me', 'lea', 'loss'), m(5, 'me', 'lea', 'loss'), m(6, 'me', 'lea', 'draw'), // 0-2-1
  ];
  const n = nemesis(matches, 'me');
  assert.equal(n.opp, 'lea');
  assert.equal(n.wr, 0);
  assert.equal(nemesis([m(1, 'me', 'hugo', 'loss')], 'me'), null, 'moins de 3 matchs → pas de némésis');
});

test('sparkPoints : polyline 60x20 pour la courbe', () => {
  assert.equal(sparkPoints([], 60, 20), '');
  assert.equal(sparkPoints([1500], 60, 20), '');
  const pts = sparkPoints([1500, 1520, 1490], 60, 20);
  assert.equal(pts.split(' ').length, 3);
  assert.match(pts, /^0\.0,\d+(\.\d+)? 30\.0,\d+(\.\d+)? 60\.0,\d+(\.\d+)?$/);
});

const { seasonOf, previousSeason, seasonRanking, pastSeasons, daysLeft } = await import('../src/lib/seasons.js');

test('saisons : le mois en UTC, l’Elo rejoué sur les seuls matchs du mois, identique dans tous les ordres', () => {
  const players = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
  const nov = { id: '1', date: Date.UTC(2026, 10, 30, 23, 59), me: 'b', opp: 'a', result: 'win' };
  const dec = { id: '2', date: Date.UTC(2026, 11, 1), me: 'a', opp: 'b', result: 'win' };
  assert.equal(seasonOf(nov.date), '2026-11');
  assert.equal(previousSeason('2027-01'), '2026-12');
  const rows = seasonRanking(players, [nov, dec], '2026-12');
  assert.deepEqual(rows.map(r => [r.id, r.elo, r.played]), [['a', 1516, true], ['b', 1484, true], ['c', 1500, false]]);
  assert.deepEqual(seasonRanking(players, [dec, nov], '2026-12'), rows);
  assert.deepEqual(pastSeasons(players, [nov, dec], '2026-12').map(s => [s.season, s.champion.id]), [['2026-11', 'b']]);
  assert.equal(seasonRanking(players, [dec], '2026-12', { resetAt: dec.date + 1 })[0].played, false);
  assert.equal(daysLeft('2026-12', Date.UTC(2026, 11, 30, 12)), 2);
});
