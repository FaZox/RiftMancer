import test from 'node:test';
import assert from 'node:assert/strict';

import { newTournoi, addScore } from '../src/lib/tournoi.js';
import { readSoirees, saveSoiree, soireeFromTournoi, soireeFromSalle, readLegendPicks, writeLegendPicks } from '../src/lib/soirees.js';
import { soireeChronicle, seasonChronicle, personalChronicle, previousGames, guessLegends, knownMatches, circleIds, chronicleFileName } from '../src/lib/chronique.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};

const NAMES = { me: 'Hugo', nina: 'Nina', alex: 'Alex', leo: 'Léo', mia: 'Mia', tom: 'Tom' };
const players = Object.entries(NAMES).map(([id, name]) => ({ id, name }));
const evening = (over = {}) => ({
  id: 't:1', name: 'Soirée #7', date: Date.UTC(2026, 11, 4, 20), rounds: 3, meId: 'me', players,
  results: [
    { round: 0, a: 'nina', b: 'tom', score: '2-0' }, { round: 0, a: 'alex', b: 'mia', score: '2-0' }, { round: 0, a: 'leo', b: 'me', score: '2-0' },
    { round: 1, a: 'nina', b: 'alex', score: '2-1' }, { round: 1, a: 'leo', b: 'mia', score: '2-1' }, { round: 1, a: 'tom', b: 'me', score: '0-2' },
    { round: 2, a: 'nina', b: 'leo', score: '2-1' }, { round: 2, a: 'alex', b: 'me', score: '2-1' }, { round: 2, a: 'mia', b: 'tom', score: '2-1' },
  ],
  ...over,
});

test('archive des soirées : plus récente d’abord, une clôture relue garde sa date', () => {
  const storage = memory();
  saveSoiree(evening(), storage);
  saveSoiree(evening({ id: 't:2', date: Date.UTC(2026, 11, 11) }), storage);
  saveSoiree(evening({ date: Date.UTC(2027, 0, 1) }), storage);
  assert.deepEqual(readSoirees(storage).map(s => s.id), ['t:2', 't:1']);
  assert.equal(readSoirees(storage)[1].date, Date.UTC(2026, 11, 4, 20));
  writeLegendPicks('t:1', { tom: 'ogn-265-298' }, storage);
  assert.deepEqual(readLegendPicks('t:1', storage), { tom: 'ogn-265-298' });
  assert.deepEqual(readLegendPicks('t:2', storage), {});
});

test('soirée à archiver : depuis la table locale ou la salle close, jamais vide', () => {
  let t = newTournoi({ name: 'x', players: players.slice(0, 4), now: 5 });
  assert.equal(soireeFromTournoi(t), null);
  t = addScore(t, 0, '2-0');
  assert.equal(soireeFromTournoi(t, 10).results.length, 1);
  assert.equal(soireeFromTournoi(t, 10).id, 't:5');
  const snap = { status: 'done', code: 'ABC', name: 'Salle', rounds: 2, players: players.slice(0, 2), results: [{ i: 0, round: 0, a: 'me', b: 'nina', score: '2-0' }] };
  assert.equal(soireeFromSalle(snap, 'nina', 10).meId, 'nina');
  assert.equal(soireeFromSalle({ ...snap, status: 'running' }, 'nina'), null);
});

test('affiche de soirée : podium, un titre par joueur, tous différents', () => {
  const c = soireeChronicle(evening(), { players, legends: { nina: 'jinx', tom: 'jinx', me: 'viktor' } });
  assert.equal(c.podium[0].name, 'Nina');
  assert.equal(c.podium.length, 3);
  assert.equal(c.people.length, 6);
  assert.equal(c.people[0].key, 'unbeaten');
  assert.equal(new Set(c.people.map(p => p.key)).size, 6);
  assert.deepEqual(c.facts.map(f => f.key), ['legend', 'streak', 'evening']);
  assert.equal(c.facts[0].big, 'jinx');
  assert.equal(c.facts[1].big, 'Nina ×3');
});

test('aucun texte ne montre un bilan sans victoire', () => {
  const c = soireeChronicle(evening(), { players });
  const tom = personalChronicle(c, 'tom');
  const text = JSON.stringify([c.people.map(p => [p.title, p.line]), c.facts, tom.cells, tom.best, tom.heading]);
  assert.doesNotMatch(text, /0-[23]\b/);
  assert.ok(tom.cells.every(x => x.big !== '0'));
});

test('Ma soirée : manches, rondes, progrès sur la fois d’avant', () => {
  const before = evening({ id: 't:0', date: Date.UTC(2026, 10, 27), results: [{ round: 0, a: 'me', b: 'nina', score: '1-2' }] });
  const now = evening();
  assert.equal(previousGames(now, [now, before], null), 1);
  assert.equal(previousGames(now, [now, before], 'Mia'), null);
  const c = soireeChronicle(now, { players });
  const me = personalChronicle(c, 'me', { previous: 1 });
  assert.deepEqual(me.cells.map(x => x.big), ['3', '3/3', '+2']);
  assert.match(me.best, /Tom/);
  assert.equal(personalChronicle(c, 'inconnu'), null);
  const lost = soireeChronicle(evening({ results: [{ round: 0, a: 'nina', b: 'tom', score: '2-0' }] }), { players });
  assert.deepEqual(personalChronicle(lost, 'tom').cells.map(x => x.big), ['1', '1/1', '2']);
});

test('première victoire : il faut avoir déjà joué un tournoi sans gagner', () => {
  const before = evening({ id: 't:0', date: Date.UTC(2026, 10, 27), results: [{ round: 0, a: 'nina', b: 'mia', score: '2-0' }] });
  const matches = knownMatches([], [before], players);
  const c = soireeChronicle(evening(), { players, matches });
  assert.equal(c.people.find(p => p.id === 'mia').key, 'first');
  assert.ok(!soireeChronicle(evening(), { players }).people.some(p => p.key === 'first'));
});

test('Légendes proposées : choix à la main, puis soirée, puis dernière connue', () => {
  const soiree = evening();
  const ids = circleIds(soiree, players, 'Hugo');
  const matches = [
    { date: Date.UTC(2026, 10, 1), me: 'me', opp: 'nina', result: 'win', myLegendId: 'old', oppLegendId: 'jinx' },
    { date: soiree.date, me: 'me', opp: 'leo', result: 'loss', myLegendId: 'viktor', eventName: soiree.name },
  ];
  const found = guessLegends(ids, matches, { soiree, picks: { tom: 'teemo' }, fallback: new Map([['mia', 'sett']]) });
  assert.deepEqual(found, { me: 'viktor', nina: 'jinx', mia: 'sett', tom: 'teemo' });
});

test('affiche de saison : podium du mois, version personnelle', () => {
  const day = (d, me, opp, result) => ({ id: `${d}${opp}`, date: Date.UTC(2026, 11, d), me, opp, result });
  const matches = [day(1, 'me', 'nina', 'loss'), day(2, 'me', 'alex', 'win'), day(3, 'nina', 'alex', 'win')];
  const c = seasonChronicle('2026-12', { players, matches });
  assert.equal(c.podium[0].name, 'Nina');
  assert.equal(c.people.length, 3);
  assert.equal(personalChronicle(c).cells[0].big, '1');
  assert.equal(seasonChronicle('2026-11', { players, matches }), null);
  assert.equal(chronicleFileName(c, Date.UTC(2026, 11, 4)), 'chronique-2026-12-2026-12-04.png');
});
