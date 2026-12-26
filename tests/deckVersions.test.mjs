// Lot 7.3: versions of a deck.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const V = await import('../src/lib/deckVersions.js');
const { computeStats } = await import('../src/lib/matchStats.js');

const deck = { id: 'd1', name: 'Jinx Tempo', legendId: 'L', championId: 'C', format: 'standard',
  cards: [{ cardId: 'a', zone: 'main', quantity: 3 }, { cardId: 'b', zone: 'main', quantity: 2 }, { cardId: 's', zone: 'side', quantity: 1 }] };

test('save a named version; « changed since » follows the list', () => {
  assert.equal(V.currentVersion(deck), 0);
  const d1 = V.saveVersion(deck, '  avant le tournoi ', 1000);
  assert.equal(V.currentVersion(d1), 1);
  assert.deepEqual(d1.versions[0], { n: 1, name: 'avant le tournoi', at: 1000, legendId: 'L', championId: 'C', format: 'standard', cards: deck.cards });
  assert.equal(V.changedSinceVersion(d1), false);
  const edited = { ...d1, cards: [...d1.cards, { cardId: 'c', zone: 'main', quantity: 1 }] };
  assert.equal(V.changedSinceVersion(edited), true);
  assert.equal(V.currentVersion(V.saveVersion(edited, '', 2000)), 2);
  assert.equal(deck.versions, undefined, 'the deck given is not changed');
});

test('compare two versions: added / removed, per zone, by quantity', () => {
  const a = { legendId: 'L', championId: 'C', cards: deck.cards };
  const b = { legendId: 'L', championId: 'C2', cards: [{ cardId: 'a', zone: 'main', quantity: 2 }, { cardId: 'c', zone: 'main', quantity: 3 }, { cardId: 's', zone: 'main', quantity: 1 }] };
  const d = V.diffVersions(a, b);
  assert.deepEqual(d.added, [{ cardId: 'c', zone: 'main', quantity: 3 }, { cardId: 's', zone: 'main', quantity: 1 }, { cardId: 'C2', zone: 'champion', quantity: 1 }]);
  assert.deepEqual(d.removed, [{ cardId: 'a', zone: 'main', quantity: 1 }, { cardId: 'b', zone: 'main', quantity: 2 }, { cardId: 's', zone: 'side', quantity: 1 }, { cardId: 'C', zone: 'champion', quantity: 1 }]);
  assert.deepEqual(V.diffVersions(a, a), { added: [], removed: [] });
});

test('matches keep the version played; win rate per version (deck menu and statistics)', () => {
  const decks = { byId: new Map([['d1', V.saveVersion(V.saveVersion(deck, 'a', 1), 'b', 2)]]) };
  const m = V.withDeckVersion({ deckId: 'd1', result: 'win' }, decks);
  assert.equal(m.deckVersion, 2);
  const original = { deckId: 'd1', deckVersion: 1 };
  assert.equal(V.withDeckVersion({ ...original, result: 'draw' }, decks, { original }).deckVersion, 1);
  assert.equal(V.withDeckVersion({ deckId: null }, decks).deckVersion, undefined);
  const matches = [
    { deckId: 'd1', deckVersion: 1, result: 'win' }, { deckId: 'd1', deckVersion: 1, result: 'loss' },
    { deckId: 'd1', deckVersion: 2, result: 'win' }, { deckId: 'd1', result: 'win' }, { deckId: 'd2', deckVersion: 1, result: 'win' },
  ];
  assert.deepEqual([...V.versionStats(matches, 'd1')], [[1, { games: 2, wins: 1, rate: 50 }], [2, { games: 1, wins: 1, rate: 100 }]]);
  const s = computeStats(matches.map((x, i) => ({ id: `m${i}`, ...x })));
  assert.deepEqual(s.byDeckVersion.map(r => r.key), ['d1|1', 'd1|2', 'd2|1']);
});

test('a modified list cannot receive the last saved version', () => {
  const v1 = V.saveVersion(deck);
  const dirty = { ...v1, cards: v1.cards.map(card => ({ ...card, quantity: card.quantity + 1 })) };
  assert.equal(V.withDeckVersion({ deckId: deck.id }, { byId: new Map([[deck.id, dirty]]) }).deckVersion, undefined);
});

test('list comparison ignores order, split quantities and historical defaults', () => {
  const v1 = V.saveVersion(deck);
  const [first, ...rest] = v1.cards;
  const reordered = { ...v1, format: undefined, cards: [
    ...rest.reverse(),
    { ...first, zone: undefined, quantity: 1 },
    { ...first, quantity: first.quantity - 1 },
  ] };
  assert.deepEqual(V.resolvePlayedVersion(reordered), { state: 'clean', n: 1 });
  assert.deepEqual(V.resolvePlayedVersion({ ...v1, cards: [{ ...first, zone: 'side' }, ...rest] }), { state: 'dirty' });
  assert.deepEqual(V.resolvePlayedVersion({ ...v1, championId: null }), { state: 'dirty' });
  assert.deepEqual(V.resolvePlayedVersion(undefined), { state: 'none' });
});

test('versionSummary : V/D/N par version, matchs supprimés, autres decks et sans version exclus', async () => {
  const { versionSummary } = await import('../src/lib/deckVersions.js');
  const m = (result, deckVersion, extra) => ({ deckId: 'a', result, deckVersion, date: 1000, ...extra });
  const rows = [m('win', 1), m('loss', 1), m('draw', 1), m('win', 1, { deleted: true }), m('win', 1, { deckId: 'b' }), m('win'), m('loss', 2)];
  const v1 = versionSummary(rows, 'a', 1);
  assert.deepEqual([v1.games, v1.win, v1.loss, v1.draw, v1.rate], [3, 1, 1, 1, 33]);
  assert.equal(versionSummary(rows, 'a', 2).rate, 0);
  assert.equal(versionSummary(rows, 'a', 3), null);
});
