import test from 'node:test';
import assert from 'node:assert/strict';
import { fulfilledWishes } from '../src/lib/wishFulfil.js';

test('un ajout qui atteint la quantité voulue comble le souhait', () => {
  const wishes = [{ cardId: 'a', quantity: 2 }, { cardId: 'b', quantity: 3 }, { cardId: 'c', quantity: 1, deleted: true }];
  const owned = new Map([['a', 1], ['b', 0]]);
  assert.deepEqual(fulfilledWishes([{ cardId: 'a', quantity: 1 }, { cardId: 'b', quantity: 2 }, { cardId: 'c' }], owned, wishes), ['a']);
});
