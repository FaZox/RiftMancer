import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
const { parseStarters, starterToDeck, starterCopyEntries, rankTonight } = await import('../src/lib/starterDecks.js');
const { indexDeckStock } = await import('../src/lib/deckAvailability.js');

const cards = { L: { id: 'L', name: 'Leg', type: 'Legend' }, A: { id: 'A', name: 'A' }, R: { id: 'R', name: 'R' } };
const getCard = id => cards[id] ?? null;
const raw = [{ id: 's1', name: 'Starter', legend: 'L', main: [['A', 3]], runes: [['R', 2]], battlefields: [] },
  { id: 'bad', name: 'Bad', legend: 'L', main: [['ZZ', 1]] }, { name: 'sans id' }];

test('parseStarters écarte les entrées invalides ou inconnues', () => {
  assert.deepEqual(parseStarters(raw, getCard).map(s => s.id), ['s1']);
  assert.deepEqual(parseStarters(null), []);
});

test('starterToDeck et starterCopyEntries', () => {
  const [s] = parseStarters(raw, getCard);
  const deck = starterToDeck(s);
  assert.equal(deck.legendId, 'L');
  assert.deepEqual(deck.cards.map(c => c.zone), ['main', 'rune']);
  const entries = starterCopyEntries(s, 'd1');
  assert.equal(entries.reduce((n, e) => n + e.quantity, 0), 6);
  assert.ok(entries.every(e => e.deckId === 'd1'));
});

test('rankTonight : le starter possédé (0 manquante) passe en premier', () => {
  const [s] = parseStarters(raw, getCard);
  const copies = starterCopyEntries(s, null).flatMap(e => Array.from({ length: e.quantity }, (_, i) => ({ id: `${e.cardId}${i}`, cardId: e.cardId })));
  const stock = indexDeckStock(copies, { getCard });
  const rows = rankTonight({ myDecks: [{ id: 'd', name: 'Vide', legendId: 'L', cards: [{ cardId: 'A', quantity: 9 }] }], starters: [s] },
    { stock, getCard, validate: () => ({ ok: true }) });
  assert.equal(rows[0].kind, 'starter');
  assert.equal(rows[0].missing, 0);
  assert.ok(rows[1].missing > 0);
});

test('startersFromSealed : une Légende, zones et champion trouvés ; coffret à deux Légendes et carte inconnue écartés', async () => {
  const { startersFromSealed } = await import('../src/lib/starterDecks.js');
  const cat = {
    leg: { type: 'legend', tags: ['Jinx'] }, leg2: { type: 'legend', tags: ['Vi'] }, champ: { type: 'unit', name: 'Jinx' },
    spell: { type: 'spell', name: 'S' }, rune: { type: 'rune' }, field: { type: 'battlefield' },
  };
  const deck = (...ids) => ({ kind: 'deck', name: 'Deck', set: 'OGN', contents: { decklist: ids.map(cardId => ({ cardId, n: 2 })) } });
  const out = startersFromSealed({
    1: deck('leg', 'spell', 'champ', 'rune', 'field'), 2: deck('leg', 'leg2', 'spell'), 3: deck('leg', 'zz'),
    4: { ...deck('leg', 'spell'), kind: 'booster' }, 5: { kind: 'deck', name: 'Sans liste' },
  }, id => cat[id] ?? null);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].main, [['spell', 2], ['champ', 2]]);
  assert.deepEqual([out[0].legend, out[0].champion, out[0].runes, out[0].battlefields], ['leg', 'champ', [['rune', 2]], [['field', 2]]]);
});
