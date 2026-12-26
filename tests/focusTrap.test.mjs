import test from 'node:test';
import assert from 'node:assert/strict';
import { nextIndex } from '../src/lib/focusTrap.js';

test('Tab boucle à la fin, Maj+Tab boucle au début', () => {
  assert.equal(nextIndex(2, 3, false), 0);
  assert.equal(nextIndex(0, 3, true), 2);
  assert.equal(nextIndex(-1, 3, true), 2);
});
test('Tab au milieu : navigateur', () => {
  assert.equal(nextIndex(1, 3, false), -1);
  assert.equal(nextIndex(1, 3, true), -1);
});
test('aucun élément', () => assert.equal(nextIndex(0, 0, false), -1));
