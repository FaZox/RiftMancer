// Endless animations paused off screen and in a hidden window (src/lib/idleAnimations.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pauseIdleAnimations } from '../src/lib/idleAnimations.js';

const element = () => {
  const attrs = new Set();
  return { attrs, isConnected: true, toggleAttribute: (n, on) => (on ? attrs.add(n) : attrs.delete(n)) };
};

test('hidden window and off-screen parent pause, both resume', () => {
  const on = {};
  const root = element();
  const doc = { documentElement: root, visibilityState: 'visible', addEventListener: (n, f) => { on[n] = f; } };
  let seen; const watched = [];
  class Observer { constructor(f) { seen = f; } observe(el) { watched.push(el); } unobserve() {} }
  pauseIdleAnimations(doc, Observer);

  doc.visibilityState = 'hidden'; on.visibilitychange();
  assert.ok(root.attrs.has('data-rb-hidden'));
  doc.visibilityState = 'visible'; on.visibilitychange();
  assert.ok(!root.attrs.has('data-rb-hidden'));

  const parent = element();
  const target = { ...element(), parentElement: parent, getAnimations: () => [{ animationName: 'spin', effect: { getTiming: () => ({ iterations: Infinity }) } }] };
  on.animationstart({ target, animationName: 'fade', pseudoElement: '' });
  assert.equal(watched.length, 0, 'a finite animation is left alone');
  on.animationstart({ target, animationName: 'spin', pseudoElement: '' });
  assert.deepEqual(watched, [parent]);
  seen([{ target: parent, isIntersecting: false }]);
  assert.ok(parent.attrs.has('data-rb-off'));
  seen([{ target: parent, isIntersecting: true }]);
  assert.ok(!parent.attrs.has('data-rb-off'));
});
