// Soirée tournoi persistée (PLAN-jeux-pages.md § 5) : src/lib/tournoi.js.
import { test } from 'node:test';

import assert from 'node:assert/strict';

const {
  newTournoi, readTournoi, writeTournoi, resultsOf, standingsOf, nextRound, addScore, matchRecordOf, roundDone, TOURNOI_KEY, playedOf, scoreTable, tick, togglePause,
} = await import('../src/lib/tournoi.js');

const players = [{ id: 'me', name: 'Toi' }, { id: 'p1', name: 'Hugo' }, { id: 'p2', name: 'Léa' }, { id: 'p3', name: 'Marc' }];

const storage = () => {
  const store = new Map();
  return { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), _store: store };
};

test('nouvelle soirée : ronde 1 appariée, minuteur = 50 min par ronde', () => {
  const t = newTournoi({ name: 'Soirée #7', players, now: 1000 });
  assert.equal(t.round, 0);
  assert.equal(t.rounds, 3, '4 joueurs → 3 rondes');
  assert.equal(t.pairs.length, 2);
  assert.ok(t.pairs.every(p => p.b && p.score === null));
  assert.equal(t.left, 50 * 60);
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

test('ronde suivante : appariements par points, minuteur remis à 50 min', () => {
  let t = newTournoi({ name: 'S', players, now: 1 });
  t = addScore(t, 0, '2-0');
  assert.equal(roundDone(t), false);
  assert.equal(nextRound(t), t, 'un score manque : la ronde ne se ferme pas');
  t = addScore(t, 1, '0-2');
  assert.equal(roundDone(t), true);
  const t2 = nextRound(t);
  assert.equal(t2.round, 1);
  assert.equal(t2.left, 50 * 60);
  assert.equal(t2.pairs.length, 2);
  assert.ok(t2.pairs.every(p => p.score === null));
  // les deux gagnants se retrouvent (points égaux, pas de revanche)
  const winners = [t.pairs[0].a, t.pairs[1].b];
  const pair = t2.pairs.find(p => winners.includes(p.a) && winners.includes(p.b));
  assert.ok(pair, 'les deux gagnants de la ronde 1 se rencontrent');
});

test('match enregistré : mon deck, ma Légende et celle de l’adversaire suivent', () => {
  const withLegends = players.map(p => (p.id === 'me' ? p : { ...p, legendId: `leg-${p.id}` }));
  let t = newTournoi({ name: 'S', players: withLegends, deck: { id: 'd1', legendId: 'leg-me' }, now: 1 });
  const i = t.pairs.findIndex(p => p.a === 'me' || p.b === 'me');
  t = addScore(t, i, '2-0');
  const opp = t.pairs[i].a === 'me' ? t.pairs[i].b : t.pairs[i].a;
  const rec = matchRecordOf(t, i, 'me');
  assert.equal(rec.deckId, 'd1');
  assert.equal(rec.myLegendId, 'leg-me');
  assert.equal(rec.oppLegendId, `leg-${opp}`);
});

test('le classement et le « déjà joués » gardent les rondes précédentes', () => {
  let t = newTournoi({ name: 'x', players, rounds: 3, now: 1 });
  t = addScore(addScore(t, 0, '2-0'), 1, '2-0');
  const first = standingsOf(t).filter(r => r.pts === 3).map(r => r.id).sort();
  t = nextRound(t);
  assert.equal(resultsOf(t).length, 2);
  assert.equal(playedOf(t).length, 4);
  assert.deepEqual(standingsOf(t).filter(r => r.pts === 3).map(r => r.id).sort(), first);
  t = addScore(addScore(t, 0, '2-1'), 1, '2-1');
  assert.equal(resultsOf(t).length, 4);
  assert.equal(standingsOf(t)[0].pts, 6);
});

test('dernière ronde : aucune ronde au-delà du total', () => {
  let t = newTournoi({ name: 'x', players, rounds: 2, now: 1 });
  t = nextRound(addScore(addScore(t, 0, '2-0'), 1, '2-0'));
  assert.equal(t.round, 1);
  t = addScore(addScore(t, 0, '2-0'), 1, '2-0');
  assert.equal(nextRound(t), t);
});

test('corriger un score : le match enregistré est mis à jour, jamais doublé', () => {
  const items = [];
  const matches = {
    items,
    save: (f) => {
      const old = items.find(m => m.id === f.id);
      if (old) return Object.assign(old, f);
      const rec = { id: `m${items.length}`, ...f };
      items.push(rec);
      return rec;
    },
  };
  let t = newTournoi({ name: 'x', players, now: 1 });
  const i = t.pairs.findIndex(p => p.a === 'me' || p.b === 'me');
  const iAmA = t.pairs[i].a === 'me';
  let r = scoreTable(t, i, '2-0', matches);
  assert.equal(r.saved, 'new');
  r = scoreTable(r.tournoi, i, '0-2', matches);
  assert.equal(r.saved, 'updated');
  assert.equal(items.length, 1);
  assert.equal(items[0].result, iAmA ? 'loss' : 'win');
  assert.equal(r.tournoi.pairs[i].score, '0-2');
  // match supprimé de l'historique : la correction ne le recrée pas
  items.length = 0;
  assert.equal(scoreTable(r.tournoi, i, '2-1', matches).saved, null);
  assert.equal(items.length, 0);
});

test('minuteur : il continue page fermée, la pause le fige', () => {
  const s = storage();
  const t0 = newTournoi({ name: 'x', players, rounds: 3, now: 1000 });
  writeTournoi(t0, s);
  let t = tick(readTournoi(s), 1000 + 60_000);
  assert.equal(t.left, t0.left - 60);
  t = togglePause(t, 1000 + 60_000);
  assert.equal(tick(t, 10_000_000).left, t0.left - 60);
  t = togglePause(t, 10_000_000);
  assert.equal(tick(t, 10_000_000 + 30_000).left, t0.left - 90);
  // soirée enregistrée avant endAt
  const legacy = { ...t0 };
  delete legacy.endAt;
  assert.equal(tick(tick(legacy, 5000), 15_000).left, t0.left - 10);
});
