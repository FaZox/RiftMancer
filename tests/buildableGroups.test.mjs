import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
const { buildableGroup } = await import('../src/lib/buildableDecks.js');

const row = (missing, extra = {}) => ({ partial: false, unknown: 0, legalState: 'legal', total: 66, missing, available: missing === 0, ...extra });

test('seuils 0, 1, 5, 6, 63', () => {
  assert.deepEqual([0, 1, 5, 6, 63].map(n => buildableGroup(row(n))), ['ready', 'near', 'near', 'inspiration', 'inspiration']);
});

test('illégale ou partielle : jamais jouable, même sans manque', () => {
  assert.equal(buildableGroup(row(0, { legalState: 'illegal' })), 'inspiration');
  assert.equal(buildableGroup(row(0, { partial: true })), 'inspiration');
});
