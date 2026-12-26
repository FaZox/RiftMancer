// Tournois suisses Bo3 (PLAN-jeux-pages.md § 5) : src/lib/swiss.js.
import { test } from 'node:test';

import assert from 'node:assert/strict';

const {
  parseBo3, bo3Result, proposeRounds, pairRound, standings, shuffleSeed, BO3,
} = await import('../src/lib/swiss.js');

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` }));

test('parseBo3 / bo3Result', () => {
  assert.deepEqual(parseBo3('2-1'), { w: 2, l: 1 });
  assert.equal(parseBo3('abc'), null);
  assert.equal(bo3Result('2-0'), 'win');
  assert.equal(bo3Result('1-2'), 'loss');
  assert.equal(bo3Result('1-1'), 'draw');
  assert.deepEqual(BO3, ['2-0', '2-1', '1-2', '0-2']);
});

test('proposeRounds : 1 ronde à deux, 3 rondes jusqu’à 8 joueurs, 4 jusqu’à 16', () => {
  assert.equal(proposeRounds(2), 1);
  assert.equal(proposeRounds(8), 3);
  assert.equal(proposeRounds(9), 4);
  assert.equal(proposeRounds(16), 4);
  assert.equal(proposeRounds(32), 5);
});

test('shuffleSeed : déterministe, conserve les éléments', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(shuffleSeed(ids, 'soiree'), shuffleSeed(ids, 'soiree'));
  assert.deepEqual([...shuffleSeed(ids, 's')].sort(), ids);
});

test('pairRound ronde 1 : hasard déterministe, bye si nombre impair', () => {
  const P = players(6);
  const r0 = pairRound(P, [], new Map(), 0, 's1');
  assert.equal(r0.length, 3);
  assert.deepEqual(pairRound(P, [], new Map(), 0, 's1'), r0, 'même graine → mêmes paires');
  const odd = pairRound(players(5), [], new Map(), 0, 's1');
  assert.equal(odd.length, 3);
  assert.equal(odd.filter(p => p.b === null).length, 1, 'un bye');
});

test('pairRound ronde 2+ : par points, sans revanche si possible', () => {
  const P = players(4);
  const played = [{ a: 'p0', b: 'p1' }, { a: 'p2', b: 'p3' }];
  const points = new Map([['p0', 3], ['p1', 0], ['p2', 3], ['p3', 0]]);
  const r = pairRound(P, played, points, 1, 's');
  const keys = r.map(p => [p.a, p.b].sort().join('|')).sort();
  assert.deepEqual(keys, ['p0|p2', 'p1|p3'], 'les deux gagnants se rencontrent, pas de revanche');
});

test('standings : points 3/1/0, OMW% min 33 %, GW%, tri', () => {
  const P = players(4);
  const results = [
    { a: 'p0', b: 'p1', score: '2-0' },
    { a: 'p2', b: 'p3', score: '2-1' },
    { a: 'p0', b: 'p2', score: '1-2' },
  ];
  const st = standings(P, results);
  assert.equal(st[0].id, 'p2', 'p2 a 6 pts');
  assert.equal(st[0].pts, 6);
  assert.equal(st[1].id, 'p0', 'p0 a 3 pts (2-0 puis 1-2)');
  assert.equal(st[1].pts, 3);
  assert.equal(st[1].w, 1);
  assert.equal(st[1].l, 1);
  assert.equal(st[1].gw, 3);
  assert.equal(st[1].gl, 2);
  assert.equal(st[2].pts + st[3].pts, 0, 'p1 et p3 ont perdu leurs matchs → 0 point');
  for (const row of st) assert.ok(row.omw >= 33 && row.omw <= 100, `OMW ${row.omw} entre 33 et 100`);
  // OMW de p1 (perdant) : adversaire p0 a GW 3/5 = 60 %
  assert.equal(st.find(r => r.id === 'p1').omw, 60);
});

test('standings : match nul (1-1) → 1 point chacun', () => {
  const st = standings(players(2), [{ a: 'p0', b: 'p1', score: '1-1' }]);
  assert.equal(st[0].pts, 1);
  assert.equal(st[0].d, 1);
});
