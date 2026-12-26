/** « Quel deck jouer samedi ? » (lot 5) : terrain attendu et chance de gagner. */
import assert from 'node:assert';
import { test } from 'node:test';
import { circleField, worldField, worldRates, expectedScore, rankDecks } from '../src/lib/expectedScore.js';
import { computeStats } from '../src/lib/matchStats.js';

const NOW = Date.parse('2026-12-04T12:00:00Z');
const DAY = 864e5;
const field = [{ legendId: 'riven', share: 60 }, { legendId: 'vex', share: 40 }];
const match = (deckId, opp, result, extra = {}) => ({ deckId, myLegendId: 'jinx', oppLegendId: opp, result, date: NOW - DAY, ...extra });
const matrixOf = (matches) => computeStats(matches).matrix;

test('sans matchs : 50 %, ni point faible ni taux du monde', () => {
  const r = expectedScore({ legendId: 'jinx' }, field, matrixOf([]));
  assert.equal(r.score, 0.5);
  assert.equal(r.n, 0);
  assert.equal(r.small, true);
  assert.equal(r.weak, null);
  assert.equal(r.worldUsed, false);
});

test('sans terrain ou sans Légende : pas de résultat', () => {
  assert.equal(expectedScore({ legendId: 'jinx' }, [], matrixOf([])), null);
  assert.equal(expectedScore({}, field, matrixOf([])), null);
});

test('peu de matchs : ramenés vers 50 %', () => {
  const r = expectedScore({ legendId: 'jinx' }, field, matrixOf([match('d', 'riven', 'loss')]));
  const p = 2.5 / 6;
  assert.ok(Math.abs(r.score - (0.6 * p + 0.4 * 0.5)) < 1e-9);
  assert.equal(r.weak.legendId, 'riven');
  assert.equal(r.weak.n, 1);
  assert.equal(r.small, true);
});

test('beaucoup de matchs : mes résultats dominent', () => {
  const ms = Array.from({ length: 20 }, () => match('d', 'riven', 'win'));
  const r = expectedScore({ legendId: 'jinx' }, [{ legendId: 'riven', share: 100 }], matrixOf(ms));
  assert.ok(Math.abs(r.score - 22.5 / 25) < 1e-9);
  assert.equal(r.small, false);
  assert.equal(r.weak, null);
});

test('le taux du monde sert de point de départ ; la part non listée compte pour 50 %', () => {
  const r = expectedScore({ legendId: 'jinx' }, [{ legendId: 'riven', share: 50 }], matrixOf([]), (id) => (id === 'riven' ? 0.6 : null));
  assert.ok(Math.abs(r.score - 0.45) < 1e-9);
  assert.equal(r.worldUsed, true);
  assert.equal(r.weak.legendId, 'riven');
});

test('terrain du Cercle : les Légendes des autres joueurs, sur 30 jours', () => {
  const f = circleField([
    { me: 'me', opp: 'bob', myLegendId: 'jinx', oppLegendId: 'riven', date: NOW - DAY },
    { me: 'bob', opp: 'ana', myLegendId: 'riven', oppLegendId: 'vex', date: NOW - 2 * DAY },
    { me: 'ana', opp: 'me', myLegendId: 'vex', oppLegendId: 'jinx', date: NOW - 3 * DAY },
    { me: 'me', opp: 'bob', myLegendId: 'jinx', oppLegendId: 'kennen', date: NOW - 40 * DAY },
  ], { now: NOW });
  assert.deepEqual(f.map(r => r.legendId).sort(), ['riven', 'vex']);
  assert.equal(f.find(r => r.legendId === 'riven').share, 50);
});

test('données du monde : terrain et taux, vides sans la couche', () => {
  const idOf = (n) => ({ 'Riven, The Exile': 'riven' }[n] || null);
  assert.deepEqual(worldField(undefined, idOf), []);
  assert.equal(worldRates(undefined, idOf).size, 0);
  const byZone = { ALL: { legends: [{ name: 'Inconnue', share: 0.05 }, { name: 'Riven, The Exile', share: 0.2 }] } };
  assert.deepEqual(worldField(byZone, idOf).map(f => [f.legendId, f.share]), [['riven', 20], [null, 5]]);
  // seule dans l'échantillon : son taux est la moyenne, donc 50 %
  const alone = worldRates({ EU: { legends: [{ name: 'Riven, The Exile', n: 12, w: 36, l: 24, d: 0 }] } }, idOf);
  assert.ok(Math.abs(alone.get('riven') - 0.5) < 1e-9);
  // au-dessus de la moyenne de l'échantillon : au-dessus de 50 %, mais ramené vers le centre
  const rates = worldRates({ EU: { legends: [{ name: 'Riven, The Exile', n: 12, w: 36, l: 24, d: 0 }, { name: 'Vex', n: 12, w: 24, l: 36, d: 0 }] } }, idOf);
  assert.ok(rates.get('riven') > 0.5 && rates.get('riven') < 0.6);
});

test('classement : chaque deck sur ses propres matchs', () => {
  const decks = [{ id: 'a', name: 'A', legendId: 'jinx' }, { id: 'b', name: 'B', legendId: 'jinx' }, { id: 'c', name: 'C' }];
  const ranked = rankDecks({ decks, matches: [match('a', 'riven', 'loss'), match('b', 'riven', 'win')], field });
  assert.deepEqual(ranked.map(r => r.deck.id), ['b', 'a']);
  const legal = rankDecks({ decks, matches: [match('b', 'riven', 'win')], field, playable: d => d.id !== 'b' });
  assert.deepEqual(legal.map(r => r.deck.id), ['a'], 'un deck non jouable n’est pas classé');
});
