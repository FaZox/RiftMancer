// Visite de la collection : salles, ordre des cartes, boucle et voisines (fonctions pures).
import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.__BUILD_TIME__ = 'test';
const { tourRooms, tourIndex, neighbours } = await import('../src/lib/cardTour.js');

const cards = Object.fromEntries([
  { id: 'a', set: 'OGN', setName: 'Origins', rarity: 'common', illustrator: 'Ana', domains: ['fury'], oracle: 'x' },
  { id: 'a2', set: 'OGN', setName: 'Origins', rarity: 'showcase', illustrator: 'Ana', domains: ['fury'], oracle: 'x' },
  { id: 'b', set: 'OGN', setName: 'Origins', rarity: 'rare', illustrator: '', domains: ['fury', 'calm'] },
  { id: 'c', set: 'SFD', setName: 'Spiritforged', rarity: 'epic', domains: [] },
  { id: 'a3', set: 'VEN', setName: 'Vendetta', rarity: 'common', illustrator: 'Bo', domains: ['fury'], oracle: 'x' },
].map((c) => [c.id, c]));
const get = (id) => cards[id];
const copy = (cardId, o = {}) => ({ cardId, ...o });
const rooms = (copies, by) => tourRooms(copies, get, { by });

test('collection vide, carte supprimée ou inconnue : aucune salle', () => {
  assert.deepEqual(rooms([], 'set'), []);
  assert.deepEqual(rooms([copy('a', { deleted: true }), copy('zzz')], 'set'), []);
});

test('variantes regroupées : la plus rare possédée en image, total en count', () => {
  assert.deepEqual(rooms([copy('a'), copy('a'), copy('a2')], 'set'), [{ key: 'OGN', label: 'Origins', cards: [{ id: 'a2', count: 3 }] }]);
});

test('même carte dans deux extensions ou par deux artistes : présente dans chaque salle', () => {
  const owned = [copy('a'), copy('a2'), copy('a3')];
  assert.deepEqual(rooms(owned, 'set').map((x) => [x.key, x.cards]), [['OGN', [{ id: 'a2', count: 2 }]], ['VEN', [{ id: 'a3', count: 1 }]]]);
  assert.deepEqual(rooms(owned, 'illustrator').map((x) => x.key), ['Ana', 'Bo']);
  assert.deepEqual(rooms(owned, 'domain').map((x) => x.cards), [[{ id: 'a2', count: 3 }]]);
});

test('salles de la plus remplie à la plus petite, cartes de la commune à la rare', () => {
  const r = rooms([copy('c'), copy('b'), copy('a')], 'set');
  assert.deepEqual(r.map((x) => x.key), ['OGN', 'SFD']);
  assert.deepEqual(r[0].cards.map((c) => c.id), ['a', 'b']);
});

test('illustrateur manquant : salle sans nom, en dernier', () => {
  const r = rooms([copy('b'), copy('c'), copy('a')], 'illustrator');
  assert.deepEqual(r.map((x) => [x.key, x.cards.length]), [['Ana', 1], ['', 2]]);
});

test('deux domaines : dans les deux salles ; sans domaine : incolore', () => {
  const r = rooms([copy('b'), copy('c'), copy('a')], 'domain');
  assert.deepEqual(r.map((x) => [x.key, x.cards.map((c) => c.id)]), [['fury', ['a', 'b']], ['calm', ['b']], ['colorless', ['c']]]);
});

test('boucle aux deux bouts et voisines', () => {
  assert.equal(tourIndex(0, -1, 3), 2);
  assert.equal(tourIndex(2, 1, 3), 0);
  assert.equal(tourIndex(0, 1, 0), 0);
  assert.deepEqual(neighbours(0, 5), [4, 1]);
  assert.deepEqual(neighbours(0, 2), [1]);
  assert.deepEqual(neighbours(0, 1), []);
});
