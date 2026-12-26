import test from 'node:test';
import assert from 'node:assert/strict';
import { prepChecklist } from '../src/lib/prepChecklist.js';

test('prepChecklist : que des paires [texte, booléen], avec ou sans deck', () => {
  for (const [deck, legal] of [[null, false], [{ name: 'Jinx' }, true], [{ name: 'Jinx' }, false]]) {
    const checks = prepChecklist(deck, legal);
    assert.equal(checks.length, 4);
    for (const row of checks) {
      assert.ok(Array.isArray(row) && row.length === 2);
      assert.equal(typeof row[0], 'string');
      assert.equal(typeof row[1], 'boolean');
    }
    assert.equal(checks[0][1], Boolean(deck && legal));
  }
});
