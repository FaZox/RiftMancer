// Notification du téléphone : actus d'un catalogue reçu (src/lib/actusNotify.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const N = await import('../src/lib/actusNotify.js');
const B = await import('../src/hooks/useBoard.js');

test('notifyFromLayer : le premier catalogue est mémorisé, puis seule la nouveauté notifie une fois', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const now = Date.parse('2026-12-04T12:00:00Z');
  const ban = (id) => ({ id, flags: ['ban'], date: '2026-12-03', title: id });
  const sent = [];
  const opts = { storage, now, notify: (t, b) => sent.push(b) };
  assert.deepEqual(N.notifyFromLayer(undefined, opts), []);
  assert.deepEqual(N.notifyFromLayer([ban('a')], opts), []);
  assert.equal(N.notifyFromLayer([ban('a'), ban('b')], opts).length, 1);
  assert.deepEqual(N.notifyFromLayer([ban('a'), ban('b')], opts), []);
  assert.deepEqual(N.notifyFromLayer([ban('a')], opts), []); // ancien catalogue puis retour
  assert.deepEqual(N.notifyFromLayer([ban('a'), ban('b')], opts), []);
  assert.deepEqual(sent, ['b']);
});

test('boardRef : deck, tournoi, liste type du Cercle', () => {
  assert.deepEqual(B.boardRef('deck:d1'), { kind: 'deck', id: 'd1' });
  assert.deepEqual(B.boardRef('world:deck-1'), { kind: 'world', slug: 'deck-1' });
  assert.deepEqual(B.boardRef('meta:ogn-001'), { kind: 'meta', id: 'ogn-001' });
});
