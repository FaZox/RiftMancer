// Cercle : construction des joueurs et des matchs (PLAN-jeux-pages.md § 4) : src/lib/cercle.js.
import { test } from 'node:test';

import assert from 'node:assert/strict';

const {
  circlePlayers, circleMatches, allCircleMatches, oppIdOf, normName, colorOf, mePlayer,
  readSceaux, upsertSceau, latestEloReset, ME_ID, SCEAUX_KEY,
} = await import('../src/lib/cercle.js');

const storage = () => {
  const store = new Map();
  return { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), _store: store };
};

test('normName / colorOf : stables et insensibles', () => {
  assert.equal(normName('  Hûgo '), 'hugo');
  assert.equal(colorOf({ id: 'a', name: 'A' }), colorOf({ id: 'a', name: 'A' }));
  assert.match(colorOf({ name: 'Hugo' }), /^hsl\(\d+ 65% 55%\)$/);
});

test('mePlayer : id fixe, nom du stockage, cyan', () => {
  const s = storage();
  assert.equal(mePlayer(s).id, ME_ID);
  assert.equal(mePlayer(s).name, 'Toi');
  s.setItem('rb.playerName', 'Bob');
  assert.equal(mePlayer(s).name, 'Bob');
  assert.equal(mePlayer(s).col, '#16e0ff');
});

test('circlePlayers : moi + people + invités des matchs', () => {
  const people = [{ id: 'p1', name: 'Hugo' }, { id: 'p2', name: 'Léa', deleted: true }];
  const matches = [{ oppName: 'Hugo', result: 'win' }, { oppName: 'Marc', result: 'loss' }, { oppName: '', result: 'win' }];
  const players = circlePlayers({ people, matches, playerName: 'Bob' });
  assert.deepEqual(players.map(p => p.id).sort(), ['guest:marc', 'me', 'p1']);
  assert.equal(players.find(p => p.id === 'me').name, 'Bob');
  assert.equal(oppIdOf('hugo', players), 'p1', 'un nom de match retrouve la personne');
  assert.equal(oppIdOf('Marc', players), 'guest:marc');
  assert.equal(oppIdOf('', players), null);
});

test('circleMatches : duels 1v1 avec adversaire nommé, au format Elo', () => {
  const players = circlePlayers({ people: [{ id: 'p1', name: 'Hugo' }] });
  const matches = [
    { id: 'm1', date: 10, oppName: 'Hugo', result: 'win', mode: '1v1' },
    { id: 'm2', date: 20, oppName: 'Hugo', games: [{ result: 'loss' }, { result: 'win' }, { result: 'win' }], mode: '1v1' }, // Bo3 → win
    { id: 'm3', date: 30, oppName: 'Hugo', result: 'loss', mode: '2v2' },   // ignoré
    { id: 'm4', date: 40, result: 'win' },                                    // sans adversaire → ignoré
    { id: 'm5', date: 50, oppName: 'Hugo', result: 'loss', deleted: true },   // supprimé → ignoré
  ];
  const cm = circleMatches(matches, players);
  assert.equal(cm.length, 2);
  assert.deepEqual(cm.map(m => [m.id, m.opp, m.result]), [['m1', 'p1', 'win'], ['m2', 'p1', 'win']]);
});

test('allCircleMatches : fusion avec les sceaux, dédoublonnée', () => {
  const players = circlePlayers({ people: [{ id: 'p1', name: 'Hugo' }] });
  const mine = [{ id: 'm1', date: new Date('2026-11-29T20:00:00').getTime(), oppName: 'Hugo', result: 'win' }];
  const seals = [{ id: 's1', matches: [{ date: new Date('2026-11-29T20:00:00').getTime(), me: 'p1', opp: ME_ID, result: 'loss' }, { id: 'm9', date: 1, me: 'p1', opp: 'x', result: 'win' }] }];
  const all = allCircleMatches(mine, seals, players);
  assert.equal(all.length, 2, 'le match du sceau vu par Hugo est le même que le mien');
});

test('sceaux : upsert par id dans le stockage', () => {
  const s = storage();
  assert.deepEqual(readSceaux(s), []);
  upsertSceau({ id: 'a', name: 'Hugo', matches: [] }, s);
  upsertSceau({ id: 'b', name: 'Léa', matches: [] }, s);
  upsertSceau({ id: 'a', name: 'Hugo v2', matches: [{ id: 'm' }] }, s);
  const list = readSceaux(s);
  assert.equal(list.length, 2);
  assert.equal(list.find(x => x.id === 'a').name, 'Hugo v2');
  assert.equal(s._store.get(SCEAUX_KEY).length > 0, true);
});

test('latestEloReset : la plus récente (la mienne ou celle d’un sceau)', () => {
  assert.equal(latestEloReset(null, []), null);
  assert.equal(latestEloReset(100, [{ eloReset: { at: 50 } }]), 100);
  assert.equal(latestEloReset(100, [{ eloReset: { at: 200 } }]), 200);
});
