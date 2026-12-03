// Codex (PLAN-jeux-pages.md § 3) : src/lib/codex.js — fixtures fictives (pas besoin du catalogue).
import { test } from 'node:test';

import assert from 'node:assert/strict';

const {
  extractKeywords, searchKeywords, rulingsForPair, searchRulings, idsOfCard, foldText,
} = await import('../src/lib/codex.js');

const card = (id, text, extra = {}) => ({ id, name: `Carte ${id}`, nameEn: `Card ${id}`, text, oracle: `o-${id}`, ...extra });

test('extractKeywords : mots-clés avec rappel, variantes ignorées (une carte par oracle)', () => {
  const cards = [
    card('a-1', '[Shield] (This unit takes no damage from spells.) deals 2.'),
    { ...card('a-1b', '[Shield] autre impression'), oracle: 'o-a-1' }, // variante : même oracle → ignorée
    card('b-1', '[Shield] and [Hidden] (…).'),
    card('c-1', '[Hidden] only.'),
    card('d-1', '[Tap] untap.'), // Tap ignoré
    card('e-1', 'no keyword'),
  ];
  const kws = extractKeywords(cards, { min: 2 });
  const shield = kws.find(k => k.k === 'Shield');
  assert.equal(shield.n, 2, 'a-1 comptée une fois malgré la variante a-1b (sinon n vaudrait 3)');
  assert.equal(shield.rem, 'This unit takes no damage from spells.');
  assert.deepEqual(shield.cards.map(c => c.id), ['a-1', 'b-1']);
  assert.equal(kws.find(k => k.k === 'Hidden').n, 2);
  assert.ok(!kws.find(k => k.k === 'Tap'));
  assert.ok(kws.every(k => k.n >= 2), 'min filtré');
  assert.ok(kws[0].n >= kws[1].n, 'tri décroissant');
});

test('searchKeywords : insensible à la casse et aux accents', () => {
  const kws = extractKeywords([card('a-1', '[Spell Speed 2] (…).'), card('b-1', '[Spell Speed 2] x.')], { min: 2 });
  assert.equal(foldText('Épherémère'), 'epheremere');
  assert.equal(searchKeywords(kws, 'spell speed').length, 1);
  assert.equal(searchKeywords(kws, 'zzz').length, 0);
  assert.equal(searchKeywords(kws, '').length, kws.length);
});

test('idsOfCard / rulingsForPair : la variante (même oracle) retrouve les rulings de la carte', () => {
  const base = card('ogn-001-298', '[Shield] x');
  const variant = { ...card('ogn-001a-298', '[Shield] x'), oracle: base.oracle };
  const catalog = [base, variant];
  const rulingsData = {
    cards: [
      { name: 'Carte A', ids: ['ogn-001-298'], rulings: [{ id: '1', question: 'Q?', html: '<p>A</p>' }] },
      { name: 'Carte B', ids: ['ogn-099-298'], rulings: [{ id: '2', question: 'Q2', html: '<p>B</p>' }] },
    ],
  };
  assert.deepEqual([...idsOfCard(variant, catalog)].sort(), ['ogn-001-298', 'ogn-001a-298']);
  assert.deepEqual(rulingsForPair(variant, null, rulingsData, catalog).map(e => e.name), ['Carte A']);
  assert.deepEqual(rulingsForPair(base, card('ogn-099-298', 'y', { oracle: 'o-99' }), rulingsData, catalog).map(e => e.name).sort(), ['Carte A', 'Carte B']);
  assert.deepEqual(rulingsForPair(null, null, rulingsData, catalog), []);
});

test('searchRulings : plein texte dans les questions', () => {
  const rulingsData = { cards: [{ name: 'A', ids: ['x'], rulings: [{ id: '1', question: 'Does Shield protect from combat?', html: '<p>no</p>' }] }] };
  assert.equal(searchRulings(rulingsData, 'combat').length, 1);
  assert.equal(searchRulings(rulingsData, 'zzz').length, 0);
  assert.deepEqual(searchRulings(rulingsData, ''), []);
});
