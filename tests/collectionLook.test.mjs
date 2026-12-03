// Célébration à 100 % (PLAN-collection-ecrin.md § 4.9) : newlyCompleted / completedCodes (collectionStats.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { newlyCompleted, completedCodes } = await import('../src/lib/collectionStats.js');

test('newlyCompleted : seulement les extensions qui passent à 100 %', () => {
  const before = completedCodes([{ code: 'OGS', owned: 24, total: 24 }, { code: 'OGN', owned: 351, total: 352 }]);
  assert.deepEqual([...before], ['OGS']);
  const after = [{ code: 'OGS', owned: 24, total: 24 }, { code: 'OGN', owned: 352, total: 352 }, { code: 'RAD', owned: 0, total: 0 }];
  assert.deepEqual(newlyCompleted(before, after).map(s => s.code), ['OGN']);
  assert.deepEqual(newlyCompleted(completedCodes(after), after), []);
  assert.deepEqual(newlyCompleted(new Set(), []), []);
});
