import test from 'node:test';
import assert from 'node:assert/strict';
import { competBoard, periodFrom, versionsOf } from '../src/lib/competBoard.js';
import { metaFreshness } from '../src/lib/worldMeta.js';
globalThis.__BUILD_TIME__ = 'test';
const { prepWizardSteps } = await import('../src/lib/tournamentPrep.js');

const NOW = Date.UTC(2026, 11, 19);
const D = 864e5;
const m = (i, over = {}) => ({ id: `m${i}`, deckId: 'd1', deckVersion: 1, myLegendId: 'A', oppLegendId: 'B', result: 'win', wentFirst: true, date: NOW - i * D, ...over });
const matches = [
  ...Array.from({ length: 6 }, (_, i) => m(i + 1)),
  ...Array.from({ length: 3 }, (_, i) => m(i + 40, { deckVersion: 2, oppLegendId: 'C', result: 'loss', wentFirst: false })),
];

test('competBoard : périodes et version filtrent le journal', () => {
  assert.equal(periodFrom('all', NOW), -Infinity);
  assert.equal(competBoard(matches, { period: 'all' }, { now: NOW }).n, 9);
  assert.equal(competBoard(matches, { period: '30' }, { now: NOW }).n, 6);
  assert.equal(competBoard(matches, { deckId: 'd1', version: 2 }, { now: NOW }).n, 3);
  assert.deepEqual(versionsOf(matches, 'd1'), [2, 1]);
});

test('competBoard : matrice, premier / second, échantillons petits grisés', () => {
  const b = competBoard(matches, {}, { now: NOW });
  assert.equal(b.matrix.cell('A', 'B').n, 6);
  assert.equal(b.matrix.cell('A', 'B').small, false);
  assert.equal(b.matrix.cell('A', 'C').small, true);
  assert.equal(b.first.winrate, 1);
  assert.equal(b.second.winrate, 0);
  assert.ok(b.training.some(t => t.legendId === 'C'));
});

test('metaFreshness : orange après 7 jours ou source en erreur', () => {
  const fresh = { fetchedAt: new Date(NOW - D).toISOString(), meta: { sourceState: { rfr: { error: null }, ort: { error: null } } } };
  const f = metaFreshness(fresh, NOW);
  assert.equal(f.warn, false);
  assert.equal(f.ok, 2);
  const old = metaFreshness({ ...fresh, fetchedAt: new Date(NOW - 8 * D).toISOString() }, NOW);
  assert.equal(old.warn, true);
  const bad = metaFreshness({ ...fresh, meta: { sourceState: { rfr: { error: 'format', okAt: null }, ort: { error: null } } } }, NOW);
  assert.equal(bad.warn, true);
  assert.equal(bad.errors[0].name, 'Riftbound France');
  assert.equal(metaFreshness(null, NOW).fetchedAt, null);
});

test('prepWizardSteps : le jour J exige un deck légal', () => {
  assert.equal(prepWizardSteps({})[1].blocked, true);
  const deck = { id: 'd1' };
  const illegal = prepWizardSteps({ deck, validation: { ok: false } });
  assert.equal(illegal[1].done, false);
  assert.equal(illegal[2].blocked, true);
  const legal = prepWizardSteps({ deck, validation: { ok: true } });
  assert.equal(legal[1].done, true);
  assert.equal(legal[2].blocked, false);
});
