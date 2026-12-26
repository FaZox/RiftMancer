// @needs-private-files (scripts/run-tests.mjs: set aside in a public copy of the repository)
// PLAN-conseils-legende.md § 5 : fiche « Conseils » d'une Légende et ses textes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';

const { legendBrief, legendKeysOfCard } = await import('../src/lib/legendBrief.js');
const { legendSources, tipsProblems, tipsFor, generatedPlan } = await import('../src/lib/legendTips.js');
const { legendDeckAnalysis, comparedCardRows } = await import('../src/lib/legendDeckAnalysis.js');
const W = await import('../src/lib/worldSources.js');
const { legendKey } = await import('../src/lib/worldMeta.js');
const { loadCatalog } = await import('./helpers.mjs');
const m = await loadCatalog();
const getCard = (id) => m.getCardData(id);
const tips = JSON.parse(readFileSync(new URL('../public/legend-tips-fr.json', import.meta.url), 'utf8'));
const fixture = readFileSync(new URL('./fixtures/monde/rfr-deck-345106-2026-11-30.html', import.meta.url), 'utf8');

test('legend-tips-fr.json : format valide, et chaque clé est une Légende du catalogue', () => {
  assert.deepEqual(tipsProblems(tips, { getCard }), []);
  assert.ok(Object.keys(tips).length >= 10);
  const known = new Set(m.cards.filter(c => /legend/i.test(c.type || '')).flatMap(legendKeysOfCard));
  assert.deepEqual(Object.keys(tips).filter(k => !known.has(k)), []);
});

test('chaque Légende dispose de son propre plan et de ses propres conseils', () => {
  for (const field of ['plan', 'play', 'tips']) {
    const owners = new Map();
    for (const [legend, guide] of Object.entries(tips)) {
      if (!guide[field]?.length) continue;
      const content = JSON.stringify(guide[field]);
      assert.ok(!owners.has(content), `${legend} reprend le champ ${field} de ${owners.get(content)}`);
      owners.set(content, legend);
    }
  }
});

test('tipsProblems signale un texte incomplet', () => {
  assert.ok(tipsProblems({ 'riven the exile': { plan: '', tips: ['a', 'b', 'c', 'd'], updatedAt: 'hier' } }).length >= 3);
});

test('tipsProblems rejette les identifiants de cartes absents du catalogue', () => {
  const invalid = { 'riven the exile': { plan:'plan', tips:['a'], updatedAt:'2026-12-05', phases:{debut:{text:'',cards:['inconnue']},milieu:{text:'',cards:[]},fin:{text:'',cards:[]}}, signatures:[{card:'inconnue',role:'x'}] } };
  assert.ok(tipsProblems(invalid, { getCard }).some(x => /cartes debut invalides/.test(x)));
  assert.ok(tipsProblems(invalid, { getCard }).some(x => /signatures invalides/.test(x)));
});

test('les liens des listes étudiées restent facultatifs et utilisent HTTPS', () => {
  const entry = { plan: 'plan', tips: ['conseil'], updatedAt: '2026-12-06' };
  const valid = { label: 'Manille · top 8', url: 'https://example.com/results#deck' };
  const sources = [valid, { label: 'Autre', url: 'file:///deck.json' }, null];
  assert.deepEqual(legendSources(entry), []);
  assert.deepEqual(legendSources({ sources }), [valid]);
  assert.deepEqual(tipsProblems({ vex: entry }), []);
  assert.deepEqual(tipsProblems({ vex: { ...entry, sources } }), ['vex : sources invalides']);
});

test('les 19 fiches rédigées comparent chacune trois decks principaux valides', () => {
  const compared = Object.values(tips).map(guide => legendDeckAnalysis(guide, { getCard })).filter(Boolean);
  assert.ok(compared.length >= 19);
  for (const { decks } of compared) {
    const rows = comparedCardRows(decks, getCard);
    assert.deepEqual(decks.map((_, index) => rows.reduce((sum, row) => sum + row.quantities[index], 0)), [40, 40, 40]);
    assert.equal(new Set(decks.map((_, index) => rows.map(row => row.quantities[index]).join(','))).size, 3);
  }
});

test('le comparatif Vex compte le champion choisi et montre le duo absent à Budapest', () => {
  const { decks } = legendDeckAnalysis(tips['vex gloomist'], { getCard });
  const rows = comparedCardRows(decks, getCard);
  assert.deepEqual(rows.find(row => row.card === 'unl-150-219').quantities, [1, 1, 3]);
  assert.deepEqual(rows.find(row => row.card === 'ven-043-166').quantities, [3, 3, 0]);
  assert.deepEqual(rows.find(row => row.card === 'ven-114-166').quantities, [0, 1, 0]);
  assert.equal(legendDeckAnalysis({ analysis: { summary: 'incomplet', decks: decks.slice(0, 2) } }), null);
});

test('legendKeysOfCard : le champion n’est pas toujours la première étiquette', () => {
  assert.ok(legendKeysOfCard({ name: 'Heart of the Tempest', tags: ['Yordle', 'Kennen'] }).includes('kennen heart of the tempest'));
});

test('legendKeysOfCard : nom anglais entier d’un catalogue mis à jour (« Master Yi - Wuju Bladesman »)', () => {
  const card = { name: 'Wuju Bladesman', nameEn: 'Master Yi - Wuju Bladesman', tags: ['Master Yi'] };
  assert.deepEqual(legendKeysOfCard(card), [legendKey('Master Yi, Wuju Bladesman')]);
});

test('legendBrief : cartes clés sans runes ni Légende, sur une liste réelle', () => {
  const deck = W.parseFrDeck(fixture);
  const b = legendBrief(legendKey(deck.legendName), { decks: { x: deck } }, getCard);
  assert.equal(b.n, 1);
  assert.ok(b.keyCards.length > 0 && b.keyCards.length <= 4);
  for (const c of b.keyCards) {
    assert.doesNotMatch(getCard(c.cardId).type, /rune|legend/i);
    assert.equal(c.share, 1);
    assert.ok(c.avgQty >= 1);
  }
  assert.ok(b.avgCost > 0);
});

test('legendBrief : présence, tendance et taux de victoire', () => {
  const zone = (share) => ({ n: 100, legends: [{ name: 'Riven, The Exile', count: share * 100, share }] });
  const b = legendBrief('riven the exile', {
    byZone: { ALL: zone(0.1) }, byZonePrev: { ALL: zone(0.04) },
    winRates: { EU: { legends: [{ name: 'Riven, The Exile', n: 20, w: 40, l: 20, d: 0 }] } },
  }, getCard);
  assert.equal(b.share, 0.1);
  assert.ok(Math.abs(b.trend - 0.06) < 1e-9);
  assert.ok(Math.abs(b.winRate - 2 / 3) < 1e-9);
  const empty = legendBrief('riven the exile', {}, getCard);
  assert.deepEqual([empty.n, empty.share, empty.trend, empty.winRate, empty.keyCards.length], [0, null, null, null, 0]);
});

test('tipsFor : texte rédigé, « Comment la jouer », et phrase générée en repli', () => {
  const brief = { n: 3, avgCost: 2.5, keywords: ['Hidden'] };
  assert.equal(tipsFor(tips, 'riven the exile', brief).written, true);
  assert.deepEqual(tipsFor(tips, 'riven the exile', brief, { mine: true }).tips, tips['riven the exile'].play);
  const none = tipsFor(tips, 'inconnue', brief);
  assert.equal(none.written, false);
  assert.equal(none.plan, generatedPlan(brief));
  assert.match(none.plan, /2,5.*Hidden/);
  assert.equal(tipsFor(tips, 'inconnue', { n: 0 }).plan, null);
});
