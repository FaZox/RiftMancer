import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldVirtualize, scrollMarginOf, VIRTUAL_THRESHOLD } from '../src/lib/virtualList.js';

test('virtualise seulement au-delà de 100 éléments', () => {
  assert.equal(VIRTUAL_THRESHOLD, 100);
  assert.equal(shouldVirtualize(100), false);
  assert.equal(shouldVirtualize(101), true);
  assert.equal(shouldVirtualize(2000), true);
  assert.equal(shouldVirtualize(5, 3), true);
});

test('marge de défilement', () => {
  assert.equal(scrollMarginOf(300, 100, 50), 250);
  assert.equal(scrollMarginOf(0, 100, 0), 0);
});

import { gridCols, chunkRows } from '../src/lib/virtualList.js';
test('colonnes et lignes de grille', () => {
  assert.equal(gridCols(400, 90, 10), 4);
  assert.equal(gridCols(0, 90, 10), 1);
  assert.equal(gridCols(400, 90, 10, 3), 3);
  assert.deepEqual(chunkRows([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});
