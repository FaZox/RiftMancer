import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

import {
  parseRules, indexRules, searchRules, chapterOf, depthOf, excerpt, segments, ruleText,
  rulesLayer, coreRulesLink, readPins, togglePin, relatedCards, rulingsOfCards, foldKeep,
} from '../src/lib/regles.js';

const { pdfLines } = createRequire(import.meta.url)('../electron/pdfText.cjs');

/** Un petit PDF à la manière d'un export Word : une page, une police, un flux compressé. */
function tinyPdf(ops) {
  const stream = zlib.deflateSync(Buffer.from(ops, 'latin1'));
  return Buffer.concat([
    Buffer.from('%PDF-1.7\n1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n2 0 obj\n<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n'
      + '3 0 obj\n<</Type/Page/Parent 2 0 R/Contents 5 0 R/Resources<</Font<</F1 4 0 R>>>>>>\nendobj\n'
      + '4 0 obj\n<</Type/Font/Subtype/TrueType/BaseFont/Arial,Bold/FirstChar 32/Widths[250 250]>>\nendobj\n'
      + `5 0 obj\n<</Filter/FlateDecode/Length ${stream.length}>>\nstream\n`, 'latin1'),
    stream,
    Buffer.from('\nendstream\nendobj\ntrailer\n<</Root 1 0 R>>\n%%EOF', 'latin1'),
  ]);
}

test('pdfLines : les lignes de haut en bas, la colonne des numéros séparée du texte', () => {
  const lines = pdfLines(tinyPdf('BT /F1 8 Tf 1 0 0 1 128 500 Tm (R\\350gle d\\222or) Tj ET BT /F1 8 Tf 1 0 0 1 44 500 Tm (001.) Tj ET BT /F1 8 Tf 1 0 0 1 128 480 Tm [(sui) -20 (te)] TJ ET'));
  assert.deepEqual(lines.map(l => l.text), ['001. Règle d’or', 'suite']);
  assert.deepEqual([lines[0].x, lines[0].size, lines[0].bold, lines[0].page], [44, 8, true, 0]);
});

const line = (text, over = {}) => ({ page: 0, x: 44, y: 700, size: 8, bold: false, text, ...over });
const LINES = [
  line('Règles du jeu'),
  line('Dernière mise à jour : 09/10/2026'),
  line('400. Actions de jeu', { size: 26, bold: true }),
  line('424. Étourdissement', { y: 600 }),
  line('424.1. Étourdir est l’action de rendre une unité étourdie .', { y: 580 }),
  line('Voir règle 424.1.a. Un état.', { x: 200, y: 569 }),
  line('424.1.a. L’étourdissement est un état binaire.', { y: 540 }),
  line('425. Révéler', { y: 500, size: 11, bold: true }),
  line('425.1. Révéler montre une carte.', { y: 480 }),
];
const parsed = parseRules(LINES);
const index = indexRules(parsed.rules);

test('parseRules : date, numéros, titres, suites de ligne', () => {
  assert.equal(parsed.updatedAt, '2026-10-09');
  assert.deepEqual(parsed.rules.map(r => [r.n, r.l]), [['400', 1], ['424', 2], ['424.1', 0], ['424.1.a', 0], ['425', 2], ['425.1', 0]]);
  assert.equal(parsed.rules[2].t, 'Étourdir est l’action de rendre une unité étourdie. Voir règle 424.1.a. Un état.');
});

test('searchRules : par numéro avec les sous-règles, par mots sans accents, titres d’abord', () => {
  assert.deepEqual(searchRules(index, '424.1').list.map(r => r.n), ['424.1', '424.1.a']);
  assert.deepEqual(searchRules(index, 'etourdi').list.map(r => r.n), ['424', '424.1', '424.1.a']);
  assert.deepEqual(searchRules(index, 'révéler carte').list.map(r => r.n), ['425.1']);
  assert.equal(searchRules(index, 'zzz').total, 0);
  assert.equal(searchRules(index, '').total, 0);
});

test('chapterOf, profondeur, renvois et surlignage', () => {
  const c = chapterOf(index, '424.1.a');
  assert.deepEqual([c.head.n, c.part.n, c.rules.map(r => r.n)], ['424', '400', ['424.1', '424.1.a']]);
  assert.equal(chapterOf(index, '999'), null);
  assert.deepEqual(['424.1', '424.1.a', '424.1.a.1'].map(depthOf), [0, 1, 2]);
  const s = segments(parsed.rules[2].t, 'unite', index);
  assert.equal(s.find(x => x.ref).ref, '424.1.a');
  assert.equal(s.find(x => x.mark).s, 'unité');
  assert.equal(s.map(x => x.s).join(''), parsed.rules[2].t);
  assert.equal(foldKeep('Éàç ’').length, 5);
  assert.ok(excerpt(`${'abc '.repeat(100)}étourdi fin`, 'etourdi').includes('étourdi'));
  assert.equal(ruleText(index, '425'), '425. Révéler\n425.1. Révéler montre une carte.');
});

test('couche, lien du PDF français, épingles', () => {
  const layer = rulesLayer(parsed, 'https://cmsassets.rgpub.io/x.pdf', new Date(0));
  assert.equal(layer.kind, 'regles');
  assert.equal(layer.data.rules.length, 6);
  const url = 'https://cmsassets.rgpub.io/a.pdf';
  assert.equal(coreRulesLink([{ title: 'Règles de tournoi', links: [{ url: 'x.pdf' }] }, { title: 'Règles de base', links: [{ url }] }]), url);
  assert.equal(coreRulesLink([]), null);
  const m = new Map();
  const storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.deepEqual(togglePin('424', storage), ['424']);
  assert.deepEqual(togglePin('424', storage), []);
  assert.deepEqual(readPins(storage), []);
});

test('cartes liées à une section et leurs rulings', () => {
  const cards = [{ id: 'a', text: '[Stun] x', fr: '[Étourdissement] une unité' }, { id: 'b', text: '[Stun 2]', fr: 'Étourdissez-la' }, { id: 'c', text: '', fr: 'rien' }];
  const found = relatedCards(cards, 'Étourdissement', c => c.fr);
  assert.deepEqual(found.map(c => c.id), ['a', 'b']);
  assert.deepEqual(rulingsOfCards(found, { cards: [{ name: 'B', ids: ['b'] }, { name: 'C', ids: ['c'] }] }).map(e => e.name), ['B']);
  assert.deepEqual(relatedCards(cards, 'Tour', () => ''), []);
});
