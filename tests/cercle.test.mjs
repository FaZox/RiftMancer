// Cercle : construction des joueurs et des matchs (PLAN-jeux-pages.md § 4) : src/lib/cercle.js.
import { test } from 'node:test';

import assert from 'node:assert/strict';

const {
  circlePlayers, circleMatches, allCircleMatches, exportMatches, oppIdOf, normName, colorOf, mePlayer,
  readSceaux, upsertSceau, latestEloReset, ME_ID, SCEAUX_KEY,
} = await import('../src/lib/cercle.js');
const { buildSceau, parseSceau } = await import('../src/lib/sceau.js');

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
  const mine = [{ id: 'm1', date: new Date('2026-11-29T20:00:00').getTime(), oppName: 'Hugo', result: 'win' }];
  // le sceau de Hugo : « me » = Hugo, « guest:bob » = moi
  const seals = [{ id: 's1', name: 'Hugo', matches: [{ date: new Date('2026-11-29T20:00:00').getTime(), me: ME_ID, opp: 'guest:bob', result: 'loss' }, { id: 'm9', date: 1, me: ME_ID, opp: 'uuid-1', oppName: 'Marc', result: 'win' }] }];
  const all = allCircleMatches(mine, seals, circlePlayers({ people: [{ id: 'p1', name: 'Hugo' }], seals, myName: 'Bob' }), { myName: 'Bob' });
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

test('sceau reçu d’un autre appareil : ses matchs comptent sous les bons noms', () => {
  // chez Nina : elle bat Alex, puis perd contre Sam
  const hers = [
    { id: 'n1', date: 1000, mode: '1v1', oppName: 'Alex', result: 'win' },
    { id: 'n2', date: 2000, mode: '1v1', oppName: 'Sam', result: 'loss' },
  ];
  const herPlayers = circlePlayers({ matches: hers, playerName: 'Nina' });
  const out = exportMatches(circleMatches(hers, herPlayers), new Map(herPlayers.map(p => [p.id, p])), 'Nina');
  const seal = parseSceau(JSON.stringify(buildSceau({ id: 'nina', name: 'Nina', matches: out, badges: { '2026-12': ['regular', 'X!'], nope: ['a'] }, hideElo: true })));
  assert.deepEqual(seal.badges, { '2026-12': ['regular'] });
  assert.equal(seal.hideElo, true);
  // chez Alex, qui n'a rien saisi
  const players = circlePlayers({ people: [{ id: 'p-nina', name: 'nina' }], seals: [seal], myName: 'Alex', playerName: 'Alex' });
  const all = allCircleMatches([], [seal], players, { myName: 'Alex' });
  assert.deepEqual(all.map(m => [m.me, m.opp, m.result]), [['p-nina', ME_ID, 'win'], ['p-nina', 'guest:sam', 'loss']]);
  // mon propre sceau est ignoré
  assert.equal(allCircleMatches([], [seal], players, { selfId: 'nina' }).length, 0);
});

test('ancien sceau sans noms : « me » et « guest: » suffisent, un identifiant inconnu est ignoré', () => {
  const seal = { id: 'a', name: 'Nina', matches: [{ date: 1, me: ME_ID, opp: 'guest:alex', result: 'win' }, { date: 2, me: ME_ID, opp: '5f0c-uuid', result: 'win' }] };
  const players = circlePlayers({ seals: [seal], myName: 'Alex' });
  assert.deepEqual(players.map(p => p.name), ['Toi', 'Nina']);
  assert.deepEqual(allCircleMatches([], [seal], players, { myName: 'Alex' }).map(m => [m.me, m.opp]), [['guest:nina', ME_ID]]);
});

test('S14: head-to-head per friend, with period and sample size', async () => {
  const { friendDuels } = await import('../src/lib/friendDuels.js');
  const now = 100 * 864e5;
  const mk = (id, opp, result, daysAgo, extra = {}) => ({ id, me: 'me', opp, result, date: now - daysAgo * 864e5, ...extra });
  const all = [mk('1', 'a', 'win', 1), mk('2', 'a', 'loss', 2), mk('3', 'a', 'draw', 50), mk('4', 'b', 'win', 3),
    mk('5', 'b', 'win', 4, { deleted: true }), { id: '6', me: 'a', opp: 'me', result: 'win', date: now - 5 * 864e5 }];
  const all30 = friendDuels(all, { days: 30, now });
  assert.deepEqual(all30.map(r => [r.opp, r.n, r.win, r.loss, r.draw]), [['a', 3, 1, 2, 0], ['b', 1, 1, 0, 0]]);
  assert.ok(all30.every(r => r.small));
  assert.equal(friendDuels(all, { now }).find(r => r.opp === 'a').draw, 1);
  assert.deepEqual(friendDuels([], { now }), []);
});
