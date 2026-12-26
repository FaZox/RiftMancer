// Codex (PLAN-jeux-pages.md § 3) : src/lib/codex.js — fixtures fictives (pas besoin du catalogue).
import { test } from 'node:test';

import assert from 'node:assert/strict';

const {
  extractKeywords, keywordReminders, searchKeywords, rulingsForPair, searchRulings, idsOfCard, foldText,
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

test('keywordReminders : premier rappel lu dans la langue donnée, clé en majuscules', () => {
  const cards = [card('a-1', '[Shield] sans rappel.'), card('b-1', '[Shield 2] (Ignore les dégâts.)'), card('c-1', '[Tap] (Pivoter.)')];
  const r = keywordReminders(cards, c => c.text);
  assert.equal(r.get('SHIELD'), 'Ignore les dégâts.');
  assert.ok(!r.has('TAP'));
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

test('la recherche d’une carte accepte ses noms anglais et français', async () => {
  const { nameMatches, foldText } = await import('../src/lib/codex.js');
  const card = { name: 'Pyromancers', nameEn: 'Pyromancers' };
  for (const typed of ['pyrom', 'Pyromâcheurs', 'pyromacheurs']) assert.ok(nameMatches(card, foldText(typed), 'Pyromâcheurs'), typed);
  assert.ok(nameMatches({ name: 'Brute', nameFr: 'Brute chimtech' }, foldText('chimtech')));
  assert.ok(!nameMatches(card, foldText('brute'), 'Pyromâcheurs'));
  assert.ok(!nameMatches(card, foldText('pyromacheurs')));
});

test('searchRulings retains the answer reference and distinguishes missing sources', () => {
  const cards=[{name:'A',url:'https://www.riftboundfaq.com/card/a',rulings:[{id:'q',question:'combat',html:'<p>Answer</p>'}]},{name:'B',rulings:[{id:'b',question:'combat',html:'<p>Answer</p>'}]}];
  const rows=searchRulings({cards},'combat');
  assert.equal(rows[0].url,cards[0].url);
  assert.equal(rows[1].url,null);
});

test('officialKeywordText : définition trouvée par le titre, sous-règle après « : », second titre identique', async () => {
  const { officialKeywordText } = await import('../src/lib/codex.js');
  const rules = [
    { n: '400', t: 'Mur', l: 2 }, { n: '400.1', t: 'Un autre chapitre.', l: 0 }, { n: '900', t: 'Mots-clés', l: 2 },
    { n: '901', t: 'Mur', l: 2 }, { n: '901.1', t: 'Mur est un mot-clé.', l: 0 },
    { n: '901.1.a', t: "C'est la version condensée de « J'ai +X [M]. » Voir règle 12. Autre pour plus d'informations.", l: 0 },
    { n: '902', t: 'Vite', l: 2 }, { n: '902.1', t: 'Le terme Vite est la version condensée de :', l: 0 }, { n: '902.1.1', t: 'Sur les cartes : « Jouez vite. »', l: 0 },
    { n: '903', t: 'Mur', l: 2 }, { n: '903.1', t: 'Second sens.', l: 0 },
  ];
  assert.equal(officialKeywordText(rules, 'Mur'), "J'ai +X :rb_might:.");
  assert.equal(officialKeywordText(rules, 'Vite'), 'Jouez vite.');
  assert.equal(officialKeywordText(rules, 'Mur', 1), 'Second sens.');
  assert.equal(officialKeywordText(rules, 'Absent'), '');
  assert.equal(officialKeywordText(undefined, 'Mur'), '');
});
