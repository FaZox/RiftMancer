import test from 'node:test';
import assert from 'node:assert/strict';
import { toggleTag, tagFrequencies } from '../src/lib/matchTags.js';

test('une étiquette se coche puis se décoche', () => {
  assert.deepEqual(toggleTag(undefined, 'runes'), ['runes']);
  assert.deepEqual(toggleTag(['runes', 'tempo'], 'runes'), ['tempo']);
});

test('fréquences : les plus notées d’abord, avec les défaites, sans les matchs supprimés ni les inconnues', () => {
  const list = [
    { tags: ['tempo'], result: 'loss' }, { tags: ['tempo', 'runes'], result: 'win' },
    { tags: ['runes'], result: 'loss', deleted: true }, { tags: ['inconnue'] }, {},
  ];
  assert.deepEqual(tagFrequencies(list), [{ tag: 'tempo', n: 2, losses: 1 }, { tag: 'runes', n: 1, losses: 0 }]);
});
