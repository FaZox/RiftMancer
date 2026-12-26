// PLAN-10-SUR-10 L2 : « Premiers pas » en 3 étapes par intention.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const { firstStepsFor, resolveStartIntent, START_INTENTS } = await import('../src/lib/startIntent.js');

test('chaque intention a 3 étapes dont les boutons mènent à une destination connue', () => {
  for (const intent of Object.keys(START_INTENTS)) {
    const steps = firstStepsFor(intent);
    assert.equal(steps.length, 3, intent);
    for (const st of steps) for (const a of st.actions) assert.ok(resolveStartIntent(a.intent), a.intent);
  }
  assert.deepEqual(firstStepsFor('collection')[0].actions.map(a => a.intent), ['scan', 'import', 'search']);
  assert.equal(resolveStartIntent('collection').action, undefined, 'plus de palette ouverte d’office');
  assert.equal(resolveStartIntent('search').action, 'add');
});

test('téléphone : pas d’import CSV, Boîtes et Échanges mènent à Collection', () => {
  const intents = firstStepsFor('collection', true).flatMap(s => s.actions.map(a => a.intent));
  assert.ok(!intents.includes('import') && !intents.includes('boxes') && !intents.includes('trades'));
});
