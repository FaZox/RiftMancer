import test from 'node:test';
import assert from 'node:assert/strict';
import { notify, onNotify, normalizeType, TOAST_MS } from '../src/lib/notify.js';
import { onUndo } from '../src/lib/undo.js';

test('notify : success / error / info émettent un toast typé', () => {
  const got = [];
  const off = onNotify(t => got.push(t));
  notify.success('a'); notify.error('b'); notify.info('c'); notify.legacy('d', 'warn');
  off(); notify.info('perdu');
  assert.deepEqual(got.map(t => [t.message, t.type]), [['a', 'success'], ['b', 'error'], ['c', 'info'], ['d', 'error']]);
  assert.equal(new Set(got.map(t => t.id)).size, 4);
});
test('notify : durée unique de 4 s, anciens types normalisés', () => {
  assert.equal(TOAST_MS, 4000);
  assert.equal(normalizeType('ok'), 'success');
  assert.equal(normalizeType('bad'), 'error');
  assert.equal(normalizeType(undefined), 'info');
});
test('notify.undo passe par la barre Annuler', () => {
  let u = null; const off = onUndo(x => { u = x; });
  const fn = () => {};
  notify.undo('1 carte supprimée', fn); off();
  assert.equal(u.message, '1 carte supprimée'); assert.equal(u.run, fn);
});
