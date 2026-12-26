// Sceau du Cercle (PLAN-jeux-pages.md § 4) : src/lib/sceau.js.
import { test } from 'node:test';

import assert from 'node:assert/strict';

const {
  buildSceau, parseSceau, sceauFileName, mergeMatches, matchDedupKey, SCEAU_FORMAT, SCEAU_VERSION,
} = await import('../src/lib/sceau.js');

const base = {
  id: 'abc123', name: 'Hugo',
  matches: [
    { id: 'm1', date: 100, me: 'abc123', opp: 'moi', myLegendId: 'ogn-001-298', oppLegendId: 'ogn-030-298', result: 'win', games: [{ result: 'win', myScore: 2, oppScore: 0 }] },
    { id: 'm2', date: 200, me: 'moi', opp: 'abc123', result: 'loss', games: [] },
  ],
  decks: [{ id: 'd1', name: 'Deck Agro', legendId: 'ogn-001-298', cards: [{ cardId: 'ogn-010-298', zone: 'main', quantity: 3 }, { cardId: 'ogn-011-298', zone: 'rune', quantity: 1 }] }],
  doubles: [{ cardId: 'ogn-020-298', quantity: 2 }],
  wishes: [{ cardId: 'ogn-030-298', quantity: 1 }],
  eloReset: { at: 150 },
  now: 1000,
};

test('aller-retour export → import', () => {
  const sceau = buildSceau(base);
  assert.equal(sceau.format, SCEAU_FORMAT);
  assert.equal(sceau.version, SCEAU_VERSION);
  const back = parseSceau(JSON.stringify(sceau));
  assert.equal(back.id, 'abc123');
  assert.equal(back.name, 'Hugo');
  assert.equal(back.matches.length, 2);
  assert.deepEqual(back.matches[0].games, [{ result: 'win', myScore: 2, oppScore: 0 }]);
  assert.equal(back.decks.length, 1);
  assert.equal(back.decks[0].cards[0].zone, 'main');
  assert.deepEqual(back.doubles, [{ cardId: 'ogn-020-298', quantity: 2 }]);
  assert.deepEqual(back.eloReset, { at: 150 });
});

test('parseSceau refuse proprement ce qui n’est pas un sceau', () => {
  assert.throws(() => parseSceau('pas du json'), /sceau/);
  assert.throws(() => parseSceau(JSON.stringify({ format: 'riftbound-liste', version: 1 })), /sceau/);
  assert.throws(() => parseSceau(JSON.stringify({ format: SCEAU_FORMAT, version: 99 })), /version plus récente/);
  assert.throws(() => parseSceau(JSON.stringify({ format: SCEAU_FORMAT, version: 0 })), /inconnue/);
});

test('parseSceau ignore les entrées invalides', () => {
  const sceau = buildSceau({ ...base, doubles: [{ cardId: 'ogn-020-298', quantity: 2 }, { cardId: '', quantity: 1 }, { cardId: 'ogn-021-298', quantity: 0 }, null], matches: [...base.matches, { me: '', opp: 'x' }, null] });
  const back = parseSceau(JSON.stringify(sceau));
  assert.deepEqual(back.doubles, [{ cardId: 'ogn-020-298', quantity: 2 }]);
  assert.equal(back.matches.length, 2);
});

test('mergeMatches dédoublonne (même id, ou même date+joueurs+résultat)', () => {
  const mine = [{ id: 'm1', date: 100, me: 'moi', opp: 'hugo', result: 'win' }, { id: 'm2', date: 200, me: 'moi', opp: 'hugo', result: 'loss' }];
  const theirs = [
    { id: 'm1', date: 100, me: 'moi', opp: 'hugo', result: 'win' }, // même id → doublon
    { date: 200, me: 'hugo', opp: 'moi', result: 'win' },           // même match vu par l'autre → doublon
    { id: 'm9', date: 50, me: 'moi', opp: 'lea', result: 'loss' },
  ];
  const merged = mergeMatches(mine, theirs);
  assert.deepEqual(merged.map(m => m.id || m.result), ['m9', 'm1', 'm2']);
  assert.equal(matchDedupKey({ date: 1, me: 'a', opp: 'b', result: 'win' }), matchDedupKey({ date: 1, me: 'b', opp: 'a', result: 'loss' }), 'même vainqueur');
  assert.notEqual(matchDedupKey({ date: 1, me: 'a', opp: 'b', result: 'win' }), matchDedupKey({ date: 1, me: 'b', opp: 'a', result: 'win' }), 'vainqueurs différents');
});

test('mergeMatches : plusieurs défaites le même jour contre le même ami comptent toutes', () => {
  const day = [1, 2, 3].map(i => ({ id: `d${i}`, date: 100, me: 'moi', opp: 'hugo', result: 'loss' }));
  assert.equal(mergeMatches(day, []).length, 3);
  const seen = [1, 2, 3].map(() => ({ date: 100, me: 'hugo', opp: 'moi', result: 'win' }));
  assert.equal(mergeMatches(day, seen).length, 3, 'la vue de l’ami ne les double pas');
});

test('sceauFileName : sceau-<slug>-<date>.rmsceau', () => {
  assert.equal(sceauFileName('Hugo', Date.UTC(2026, 10, 29)), 'sceau-hugo-2026-11-29.rmsceau');
  assert.match(sceauFileName('', 0), /^sceau-moi-\d{4}-\d{2}-\d{2}\.rmsceau$/);
});
