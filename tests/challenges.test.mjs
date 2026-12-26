// Défis du Cercle (archive/maquettes/PLAN-saisons-defis.md) : src/lib/challenges.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { challengesFor, badgesBySeason, matchesOf } from '../src/lib/challenges.js';

const at = (d, h = 20) => Date.UTC(2026, 11, d, h);
const m = (date, opp, result, extra = {}) => ({ id: `${date}-${opp}`, date, me: 'me', opp, result, ...extra });
const state = (matches, season = '2026-12') => Object.fromEntries(challengesFor(matches, 'me', season).map(c => [c.id, `${c.progress}/${c.total}`]));

test('un match noté par l’adversaire compte de mon côté', () => {
  const [x] = matchesOf([{ date: 1, me: 'leo', opp: 'me', result: 'win', myLegendId: 'a', oppLegendId: 'b' }], 'me');
  assert.deepEqual([x.opp, x.result, x.legend], ['leo', 'loss', 'b']);
});

test('saison vide : tout à zéro', () => {
  assert.ok(challengesFor([], 'me', '2026-12').every(c => !c.done && c.progress === 0));
});

test('présence : jours, adversaires, Légende nouvelle', () => {
  const old = m(Date.UTC(2026, 10, 5), 'a', 'loss', { myLegendId: 'jinx' });
  const list = [old, m(at(4), 'a', 'loss', { myLegendId: 'jinx' }), m(at(4, 21), 'b', 'loss'), m(at(11), 'c', 'loss', { myLegendId: 'vi' })];
  const s = state(list);
  assert.equal(s.regular, '2/3');
  assert.equal(s.table, '3/5');
  assert.equal(s.discover, '1/1');
  assert.equal(state(list.slice(0, 3)).discover, '0/1', 'une Légende déjà jouée n’est pas nouvelle');
});

test('tournoi : toutes les rondes notées, 3 à défaut', () => {
  const round = (r, extra) => m(at(4, 18 + r), `o${r}`, 'loss', { eventName: 'Soirée', round: r, ...extra });
  assert.equal(state([round(1, { rounds: 2 }), round(2, { rounds: 2 })]).finish, '2/2');
  assert.equal(state([round(1), round(2)]).finish, '2/3');
  assert.equal(state([round(1, { rounds: 4 })]).finish, '1/4');
});

test('performance : Légendes gagnantes, série, revanche sur la némésis du moment', () => {
  const past = [1, 2, 3].map(d => m(Date.UTC(2026, 10, d), 'leo', 'loss'));
  const wins = ['a', 'b', 'c'].map((l, i) => m(at(i + 1), `p${i}`, 'win', { myLegendId: l }));
  const s = state([...past, ...wins, m(at(8), 'leo', 'win'), m(at(9), 'x', 'win'), m(at(10), 'y', 'loss')]);
  assert.equal(s.faces, '3/3');
  assert.equal(s.streak, '5/5');
  assert.equal(s.revenge, '1/1');
  assert.equal(state(wins).revenge, '0/1');
});

test('badges par saison pour le sceau', () => {
  const list = [m(Date.UTC(2026, 10, 1), 'a', 'loss', { myLegendId: 'jinx' }), m(at(1), 'a', 'loss', { myLegendId: 'jinx' })];
  assert.deepEqual(badgesBySeason(list, 'me'), { '2026-11': ['discover'] });
});
