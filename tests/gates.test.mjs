// L18 — barrières de version : régression des évaluations IA et liste des contrôles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evalRegressions, perfRegressions, makeBaseline, gateSteps, matcherFigures, detectorFigures, MAX_DROP } from '../scripts/lib/gates.mjs';

const matcher = (r, w) => ({ calibrated: { acceptedRight: r, acceptedWrong: w } });
const detector = (i, w, ri = 0.9, rw = 0) => ({ models: [{ sim: { identified: i, wrong: w }, real: { identified: ri, wrong: rw } }] });
const baseline = { matcher: { acceptedRight: 0.7, acceptedWrong: 0.002 }, detector: { identified: 0.8, wrong: 0.001, realIdentified: 0.9, realWrong: 0 } };

test('aucune régression : résultats égaux ou meilleurs', () => {
  assert.deepEqual(evalRegressions({ baseline, matcher: matcher(0.71, 0.001), detector: detector(0.8, 0.001) }), []);
});

test('« acceptée juste » : −0,5 point toléré, au-delà refusé', () => {
  assert.deepEqual(evalRegressions({ baseline, matcher: matcher(0.7 - MAX_DROP, 0.002), detector: detector(0.8, 0) }), []);
  const p = evalRegressions({ baseline, matcher: matcher(0.69, 0.002), detector: detector(0.8, 0) });
  assert.equal(p.length, 1);
  assert.match(p[0], /acceptedRight/);
});

test('fausses acceptations : jamais au-dessus du plafond', () => {
  const p = evalRegressions({ baseline, matcher: matcher(0.7, 0.003), detector: detector(0.8, 0.002, 0.9, 0.01) });
  assert.equal(p.length, 3);
});

test('rapport ou référence absents : refusé', () => {
  assert.equal(evalRegressions({ baseline: null }).length, 1);
  assert.equal(evalRegressions({ baseline, matcher: null, detector: null }).length, 2);
  assert.equal(evalRegressions({ baseline: { matcher: baseline.matcher }, matcher: matcher(0.7, 0), detector: detector(1, 0) }).length, 1);
});

test('makeBaseline relit les chiffres des rapports', () => {
  const b = makeBaseline({ matcher: matcher(0.7, 0), detector: detector(0.8, 0.001) }, '2026-12-19');
  assert.deepEqual(b.matcher, { acceptedRight: 0.7, acceptedWrong: 0 });
  assert.equal(b.detector.identified, 0.8);
  assert.equal(matcherFigures({}), null);
  assert.equal(detectorFigures({ models: [] }), null);
});

test('contrôles exigés : E2E, axe, budget, évaluations ; Android sur demande', () => {
  const ids = gateSteps().map(s => s.id);
  assert.deepEqual(ids, ['e2e', 'a11y', 'perf', 'build', 'budget', 'matcher', 'detector']);
  assert.equal(gateSteps({ android: true }).at(-1).id, 'android');
});

test('docs/baseline-ia.json est lisible et a une référence du matcher', async () => {
  const { readFileSync } = await import('node:fs');
  const b = JSON.parse(readFileSync(new URL('../docs/baseline-ia.json', import.meta.url), 'utf8'));
  assert.ok(b.matcher.acceptedRight > 0.5);
});

test('performance : au plus +20 % (plancher 10 ms) sur la référence', () => {
  const baseline = { startupMs: 2000, collectionOpenMs: 4 };
  assert.deepEqual(perfRegressions({ baseline, current: { startupMs: 2390, collectionOpenMs: 12 } }), []);
  assert.equal(perfRegressions({ baseline, current: { startupMs: 2500, collectionOpenMs: 4 } }).length, 1);
  assert.equal(perfRegressions({ baseline: null, current: {} }).length, 1);
});
