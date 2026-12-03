// Soirée tournoi persistée (PLAN-jeux-pages.md § 5) : src/lib/tournoi.js.
import { test } from 'node:test';

import assert from 'node:assert/strict';

const {
  newTournoi, readTournoi, writeTournoi, resultsOf, standingsOf, nextRound, addScore, matchRecordOf, roomQrPayload, TOURNOI_KEY,
} = await import('../src/lib/tournoi.js');

const players = [{ id: 'me', name: 'Toi' }, { id: 'p1', name: 'Hugo' }, { id: 'p2', name: 'Léa' }, { id: 'p3', name: 'Marc' }];

const storage = () => {
  const store = new Map();
  return { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), _store: store };
};

test('nouvelle soirée : ronde 1 appariée, minuteur = rondes × 50 min', () => {
  const t = newTournoi({ name: 'Soirée #7', players, now: 1000 });
  assert.equal(t.round, 0);
  assert.equal(t.rounds, 3, '4 joueurs → 3 rondes');
  assert.equal(t.pairs.length, 2);
  assert.ok(t.pairs.every(p => p.b && p.score === null));
  assert.equal(t.left, 3 * 50 * 60);
  writeTournoi(t, storage());
  const s = storage();
  writeTournoi(t, s);
  assert.equal(readTournoi(s).name, 'Soirée #7');
  assert.ok(s._store.has(TOURNOI_KEY));
  writeTournoi(null, s);
  assert.equal(readTournoi(s), null);
});

test('saisie Bo3 → classement + match enregistré dans Matchs quand « me » joue', () => {
  let t = newTournoi({ name: 'S', players, now: 1 });
  const i = t.pairs.findIndex(p => p.a === 'me' || p.b === 'me');
  assert.ok(i >= 0, 'la ronde 1 contient « me » (4 joueurs)');
  t = addScore(t, i, '2-1');
  assert.equal(resultsOf(t).length, 1);
  const st = standingsOf(t);
  const winner = t.pairs[i].a;
  assert.equal(st.find(r => r.id === winner).pts, 3);
  const rec = matchRecordOf(t, i, 'me');
  assert.ok(rec, 'me est dans la paire');
  const iAmA = t.pairs[i].a === 'me';
  assert.equal(rec.result, iAmA ? 'win' : 'loss');
  assert.equal(rec.format, 'bo3');
  assert.equal(rec.games.length, 3);
  assert.equal(rec.games.filter(g => g.result === 'win').length, iAmA ? 2 : 1, 'games vues du point de vue de « me »');
  assert.equal(rec.eventName, 'S');
  assert.equal(rec.round, 1);
  // paire sans « me » → pas d'enregistrement
  const j = t.pairs.findIndex((p, k) => k !== i);
  assert.equal(matchRecordOf(t, j, 'me'), null);
});

test('ronde suivante : appariements par points, +50 min au minuteur', () => {
  let t = newTournoi({ name: 'S', players, now: 1 });
  t = addScore(t, 0, '2-0');
  t = addScore(t, 1, '0-2');
  const t2 = nextRound(t);
  assert.equal(t2.round, 1);
  assert.equal(t2.left, t.left + 50 * 60);
  assert.equal(t2.pairs.length, 2);
  assert.ok(t2.pairs.every(p => p.score === null));
  // les deux gagnants se retrouvent (points égaux, pas de revanche)
  const winners = [t.pairs[0].a, t.pairs[1].b];
  const pair = t2.pairs.find(p => winners.includes(p.a) && winners.includes(p.b));
  assert.ok(pair, 'les deux gagnants de la ronde 1 se rencontrent');
});

test('roomQrPayload : infos de la salle uniquement', () => {
  const t = newTournoi({ name: 'S', players, now: 1 });
  const p = JSON.parse(roomQrPayload(t, 'pc-de-bob'));
  assert.equal(p.app, 'riftmancer');
  assert.equal(p.kind, 'tournoi');
  assert.equal(p.players, 4);
  assert.equal(p.host, 'pc-de-bob');
});
