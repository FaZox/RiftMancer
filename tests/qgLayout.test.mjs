import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readQgLayout, qgBlocks, toggleQgBlock, moveQgBlock, resetQgLayout, QG_BLOCKS } from '../src/lib/qgLayout.js';

const store = () => { const d = new Map(); return { getItem: k => d.get(k) ?? null, setItem: (k, v) => d.set(k, String(v)) }; };

test('S15: hide, reorder and reset the secondary QG blocks, per style', () => {
  const s = store();
  let l = readQgLayout(s);
  assert.deepEqual(qgBlocks('amis', l).visible, QG_BLOCKS.amis);
  assert.equal(qgBlocks('amis', l).custom, false);
  l = toggleQgBlock(l, 'amis', 'rival', s);
  l = moveQgBlock(l, 'amis', 'history', -1, s);
  assert.deepEqual(qgBlocks('amis', l).visible, ['discovery', 'history', 'mycards']);
  assert.equal(qgBlocks('amis', l).custom, true);
  assert.deepEqual(qgBlocks('compet', l).visible, QG_BLOCKS.compet);   // the other style is untouched
  assert.deepEqual(qgBlocks('amis', readQgLayout(s)).visible, ['discovery', 'history', 'mycards']); // persisted
  l = toggleQgBlock(l, 'amis', 'rival', s);
  assert.ok(qgBlocks('amis', l).visible.includes('rival'));
  l = resetQgLayout(l, 'amis', s);
  assert.deepEqual(qgBlocks('amis', l).visible, QG_BLOCKS.amis);
  assert.equal(qgBlocks('amis', { amis: { order: ['gone', 'form'], hidden: ['x'] } }).order.length, 4);
});
