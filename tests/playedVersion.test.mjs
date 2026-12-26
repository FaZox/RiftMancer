import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { resolvePlayedVersion, saveVersion, versionStats, withDeckVersion } from '../src/lib/deckVersions.js';
import { computeStats } from '../src/lib/matchStats.js';

const v1 = saveVersion({ id: 'a', cards: [{ cardId: 'c', zone: 'main', quantity: 1 }] });
const dirty = { ...v1, cards: [{ ...v1.cards[0], quantity: 2 }] };
const v2 = saveVersion(dirty);
const store = (...decks) => ({ byId: new Map(decks.map(d => [d.id, d])) });

test('the counter keeps the version decision captured for its list', () => {
  const match = { deckId: 'a', result: 'win' };
  assert.equal(withDeckVersion(match, store(v2), { played: resolvePlayedVersion(v1) }).deckVersion, 1);
  assert.equal(withDeckVersion(match, store(v2), { played: resolvePlayedVersion(dirty) }).deckVersion, undefined);
  assert.equal(withDeckVersion(match, store(v2)).deckVersion, 2);
  assert.equal(withDeckVersion(match, store()).deckVersion, undefined);
});

test('edits preserve historical attribution and retrospective entries require an explicit version', () => {
  const decks = store(v2, { ...v1, id: 'b' });
  const original = { id: 'm', deckId: 'a' };
  assert.equal(withDeckVersion({ ...original, result: 'draw' }, decks, { original }).deckVersion, undefined);
  assert.equal(withDeckVersion(original, decks, { retrospective: true }).deckVersion, undefined);
  assert.equal(withDeckVersion(original, decks, { retrospective: true, selectedVersion: 1 }).deckVersion, 1);
  const attributed = { ...original, deckVersion: 2 };
  assert.equal(withDeckVersion({ ...attributed, deckId: 'b', deckVersion: 1 }, decks, { original: attributed }).deckVersion, undefined);
  assert.equal(withDeckVersion({ ...attributed, deckId: 'b' }, decks, { original: attributed, selectedVersion: 1 }).deckVersion, 1);
});

test('draws count once and deleted or unversioned results never enter version totals', () => {
  const matches = [
    { deckId: 'a', deckVersion: 1, result: 'draw' },
    { deckId: 'a', deckVersion: 1, games: [{ result: 'win' }, { result: 'win' }] },
    { deckId: 'a', result: 'win' },
    { deckId: 'a', deckVersion: 2, result: 'win', deleted: true },
  ];
  assert.deepEqual([...versionStats(matches, 'a')], [[1, { games: 2, wins: 1, rate: 50 }]]);
  const stats = computeStats(matches);
  assert.equal(stats.byDeck[0].n, 3);
  assert.deepEqual(stats.byDeckVersion.map(({ key, n, draw }) => [key, n, draw]), [['a|1', 2, 1]]);
});
