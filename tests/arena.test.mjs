// @needs-card-content (src/lib/arena.js → deckRules.validateDeck lit le catalogue)
// QG de l'univers Jeux (PLAN-jeux-arene.md § 5.3) : src/lib/arena.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog } from './helpers.mjs';

await loadCatalog();

const {
  deckOfTheMoment, form, legendRecords, matchupRecords, countdown,
  readNextEvent, writeNextEvent, nextEventLabel, tickerMessages, NEXT_EVENT_KEY,
} = await import('../src/lib/arena.js');

const NOW = new Date(2026, 10, 29, 20, 0, 0).getTime(); // 29 nov. 2026, 20 h (heure locale, comme les dates du app)
const DAY = 864e5;

const deck = (id, updatedAt, extra = {}) => ({ id, name: `Deck ${id}`, updatedAt, deleted: false, cards: [], ...extra });
const match = (deckId, date, extra = {}) => ({ date, deckId, mode: '1v1', result: 'win', myLegendId: 'ogn-001-298', oppLegendId: 'ogn-030-298', ...extra });

test('deckOfTheMoment : le plus joué sur 14 jours', () => {
  const decks = [deck('a', 1), deck('b', 2)];
  const matches = [match('a', NOW - DAY), match('b', NOW - 2 * DAY), match('b', NOW - 3 * DAY)];
  assert.equal(deckOfTheMoment(decks, matches, NOW).id, 'b');
});

test('deckOfTheMoment : égalité → le match le plus récent gagne', () => {
  const decks = [deck('a', 1), deck('b', 2)];
  const matches = [match('b', NOW - 5 * DAY), match('a', NOW - DAY)]; // 1 partout, 'a' plus récent
  assert.equal(deckOfTheMoment(decks, matches, NOW).id, 'a');
});

test('deckOfTheMoment : aucun match → le dernier deck modifié', () => {
  const decks = [deck('a', 100), deck('b', 200)];
  assert.equal(deckOfTheMoment(decks, [], NOW).id, 'b');
  assert.equal(deckOfTheMoment([], [], NOW), null);
});

test('deckOfTheMoment : deck supprimé ignoré, match hors fenêtre ignoré', () => {
  const decks = [deck('a', 1), deck('b', 2, { deleted: true })];
  const matches = [match('b', NOW - DAY), match('a', NOW - 30 * DAY)]; // 'a' hors 14 j
  assert.equal(deckOfTheMoment(decks, matches, NOW).id, 'a', 'retombe sur le dernier modifié');
  const decks2 = [deck('b', 2, { deleted: true })];
  assert.equal(deckOfTheMoment(decks2, matches, NOW), null, 'plus de deck vivant');
});

test('form : résultats récents d’abord, « w »/« l »/« d », moins de 10 matchs', () => {
  const matches = [
    match('a', NOW - DAY, { result: 'win' }),
    match('a', NOW - 2 * DAY, { result: 'loss' }),
    match('a', NOW - 3 * DAY, { result: 'draw' }),
    match('a', NOW - 4 * DAY, { deleted: true, result: 'win' }), // supprimé : ignoré
  ];
  assert.deepEqual(form(matches, 10), ['w', 'l', 'd']);
  // Bo3 sans champ result : dérivé des manches
  const bo3 = [{ date: NOW - DAY, deckId: 'a', games: [{ result: 'win' }, { result: 'loss' }, { result: 'win' }] }];
  assert.deepEqual(form(bo3, 10), ['w']);
  assert.deepEqual(form([], 10), []);
});

test('legendRecords / matchupRecords : top par nombre de parties (computeStats)', () => {
  const matches = [
    match('a', NOW - 1, { myLegendId: 'L1', oppLegendId: 'O1', result: 'win' }),
    match('a', NOW - 2, { myLegendId: 'L1', oppLegendId: 'O2', result: 'loss' }),
    match('a', NOW - 3, { myLegendId: 'L2', oppLegendId: 'O1', result: 'win' }),
  ];
  const legends = legendRecords(matches, (id) => id, 5);
  assert.equal(legends[0].key, 'L1');
  assert.equal(legends[0].n, 2);
  assert.equal(legends[0].winrate, 0.5);
  const opps = matchupRecords(matches, (id) => id, 5);
  assert.equal(opps[0].key, 'O1');
  assert.equal(opps[0].n, 2);
  assert.equal(opps[0].win, 2); // O1 a perdu les deux fois → victoire pour moi
  assert.deepEqual(legendRecords([], (id) => id), []);
});

test('countdown : { d, h, m, s, past }', () => {
  const in5d = new Date(2026, 11, 4, 20, 0, 0).toISOString(); // dans 5 jours pile (instant absolu)
  const c = countdown(in5d, NOW);
  assert.deepEqual([c.d, c.h, c.m, c.s, c.past], [5, 0, 0, 0, false]);
  const past = countdown(new Date(2026, 10, 20, 20, 0, 0).toISOString(), NOW);
  assert.equal(past.past, true);
  assert.deepEqual([past.d, past.h, past.m, past.s], [9, 0, 0, 0]);
  const soon = countdown(new Date(NOW + 65 * 1000).toISOString(), NOW); // dans 65 s
  assert.deepEqual([soon.d, soon.h, soon.m, soon.s, soon.past], [0, 0, 1, 5, false], 'moins d’une heure');
  const hour = countdown(new Date(NOW + 3600e3 + 2000).toISOString(), NOW);
  assert.equal(hour.h, 1, 'changement d’heure');
  assert.equal(hour.m, 0);
  assert.equal(countdown('pas une date', NOW).past, true);
});

test('nextEvent : stockage local rf_next_event, label « J-n · nom »', () => {
  const m = new Map();
  const s = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  assert.equal(readNextEvent(s), null);
  const ev = { name: 'Soirée #7', dateIso: new Date(2026, 11, 4, 20, 0, 0).toISOString(), place: 'chez Hugo', format: 'Suisse · 3 rondes · Bo1' };
  writeNextEvent(ev, s);
  assert.equal(s.getItem(NEXT_EVENT_KEY) != null, true);
  assert.deepEqual(readNextEvent(s), ev);
  assert.equal(nextEventLabel(readNextEvent(s), NOW), 'J-5 · Soirée #7');
  writeNextEvent(null, s);
  assert.equal(readNextEvent(s), null);
  assert.equal(nextEventLabel(null, NOW), null);
  // date passée : plus de label (la soirée est passée)
  writeNextEvent({ name: 'Soirée #6', dateIso: new Date(2026, 10, 20, 20, 0, 0).toISOString() }, s);
  assert.equal(nextEventLabel(readNextEvent(s), NOW), null);
  // invalide → null
  m.set(NEXT_EVENT_KEY, '{"name":"sans date"}');
  assert.equal(readNextEvent(s), null);
});

test('tickerMessages : BANLIST / CONTENU / VERSION / DECK / MATCH, sources locales', () => {
  const out = tickerMessages({
    ban: { updatedAt: '2026-11-17' },
    notices: { cartes: { added: 3 } },
    version: '2.4.3',
    decks: [deck('a', 1, { legendId: null, cards: [] })], // sans Légende → validateDeck en erreur
    matches: [match('a', NOW - DAY, { result: 'win', oppName: 'Hugo' })],
    now: NOW,
  });
  const tags = out.map((o) => o.tag);
  assert.ok(tags.includes('BANLIST') && tags.includes('CONTENU') && tags.includes('VERSION') && tags.includes('DECK') && tags.includes('MATCH'), tags.join(','));
  assert.match(out.find((o) => o.tag === 'BANLIST').text, /2026/);
  assert.match(out.find((o) => o.tag === 'MATCH').text, /Hugo/);
  assert.match(out.find((o) => o.tag === 'DECK').text, /à compléter/, 'un deck en construction n’est pas « plus légal »');
  // Légende inconnue du catalogue (pas encore chargé) → aucune fausse alerte
  assert.equal(tickerMessages({ decks: [deck('x', 1, { legendId: 'inconnue' })], now: NOW }).length, 0);
  // rien → bandeau masqué
  assert.deepEqual(tickerMessages({}), []);
});

// --- Écran d'ouverture « Le Seuil » : deck à afficher (PLAN-mobile-univers.md § 4.1) ---
const {
  readPinnedDeck, writePinnedDeck, openingDeck, openingDeckSession, PINNED_DECK_KEY,
} = await import('../src/lib/arena.js');

const legends = [{ id: 'ogn-001-298' }, { id: 'ogn-030-298' }, { id: 'ogn-050-298' }];
const mstore = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m }; };

test('openingDeck : deck épinglé existant → source pinned', () => {
  const r = openingDeck({ decks: [deck('a', 1, { legendId: 'ogn-001-298' })], matches: [], pinnedId: 'a', legends, seed: 's1' });
  assert.equal(r.source, 'pinned');
  assert.equal(r.deck.id, 'a');
  assert.equal(r.legendId, 'ogn-001-298');
  assert.equal(r.clearPin, false);
});

test('openingDeck : deck épinglé supprimé → source gone + clearPin', () => {
  const r = openingDeck({ decks: [deck('a', 1)], matches: [], pinnedId: 'zzz', legends, seed: 's1' });
  assert.equal(r.source, 'gone');
  assert.equal(r.clearPin, true);
});

test('openingDeckSession : épinglé supprimé → efface rf_seuil_deck et retombe sur le deck du moment', () => {
  const s = mstore();
  writePinnedDeck('zzz', s);
  const r = openingDeckSession({ decks: [deck('a', 1, { legendId: 'ogn-001-298' })], matches: [], legends, seed: 's1', storage: s });
  assert.equal(r.source, 'moment');
  assert.equal(r.deck.id, 'a');
  assert.equal(s.getItem(PINNED_DECK_KEY), null);
});

test('openingDeck : pas d’épinglé, des decks → deck du moment', () => {
  const r = openingDeck({ decks: [deck('a', 1), deck('b', 2)], matches: [match('a', NOW - DAY)], pinnedId: null, legends, seed: 's1', now: NOW });
  assert.equal(r.source, 'moment');
  assert.equal(r.deck.id, 'a');
});

test('openingDeck : épinglé "random" avec des decks → légenda au hasard quand même', () => {
  const r = openingDeck({ decks: [deck('a', 1)], matches: [], pinnedId: 'random', legends, seed: 's1' });
  assert.equal(r.source, 'random');
  assert.equal(r.deck, null);
  assert.ok(legends.some(l => l.id === r.legendId));
});

test('openingDeck : aucun deck → légenda au hasard, même seed = même légenda', () => {
  const r1 = openingDeck({ decks: [], matches: [], pinnedId: null, legends, seed: '2026-11-29-20' });
  const r2 = openingDeck({ decks: [], matches: [], pinnedId: null, legends, seed: '2026-11-29-20' });
  assert.equal(r1.source, 'random');
  assert.equal(r1.legendId, r2.legendId);
  assert.ok(legends.some(l => l.id === r1.legendId));
  // sans legends → rien à afficher
  assert.equal(openingDeck({ decks: [], matches: [], legends: [], seed: 'x' }).legendId, null);
});

test('readPinnedDeck / writePinnedDeck', () => {
  const s = mstore();
  assert.equal(readPinnedDeck(s), null);
  writePinnedDeck('d1', s);
  assert.equal(readPinnedDeck(s), 'd1');
  writePinnedDeck(null, s);
  assert.equal(readPinnedDeck(s), null);
});


test('tickerMessages avec news (PLAN-actus.md § 6.9) : ≤ 3 actus main ≤ 14 j, une par thème, banlist récente en tête', () => {
  const NOW = Date.now();
  const DAY = 864e5;
  const news = [
    { id: 'b', theme: 'rules', level: 'main', flags: ['ban'], title: 'Liste de bannissements Radiance (en vigueur dès le 23 novembre 2026)', date: NOW - 2 * DAY },
    { id: 'c', theme: 'comp', level: 'main', flags: [], title: 'World Showcase', date: NOW - 3 * DAY },
    { id: 'n', theme: 'next', level: 'main', flags: [], title: 'Legacy : ce que l’on sait', date: NOW - 4 * DAY },
    { id: 'f', theme: 'fr', level: 'main', flags: [], title: 'Best of Ningbo', date: NOW - 5 * DAY },
    { id: 'r2', theme: 'rules', level: 'main', flags: [], title: 'FAQ', date: NOW - 6 * DAY },   // 2e rules → ignoré (une par thème)
    { id: 's', theme: 'comp', level: 'secondary', flags: [], title: 'Secondaire', date: NOW - DAY }, // secondaire → ignoré
    { id: 'old', theme: 'comp', level: 'main', flags: [], title: 'Vieille', date: NOW - 20 * DAY },    // > 14 j → ignoré
  ];
  const out = tickerMessages({ ban: { updatedAt: '2026-11-13' }, news, now: NOW });
  const banMsg = out.find(m => m.tag === 'BANLIST');
  assert.match(banMsg.text, /Liste de bannissements Radiance/, 'la banlist récente remplace le texte générique');
  const tags = out.slice(1, 4).map(m => m.tag);
  assert.deepEqual(tags, ['COMPÉTITIF', 'SORTIES', 'FR'], '≤ 3 messages, un par thème, après BANLIST');
  assert.ok(!out.some(m => /FAQ|Secondaire|Vieille/.test(m.text)));
  // sans news : sortie inchangée
  const plain = tickerMessages({ ban: { updatedAt: '2026-11-13' }, now: NOW });
  assert.match(plain.find(m => m.tag === 'BANLIST').text, /à jour du/);
});

test('latestEvening selects stable archive ID even with identical names; planned event is not history', async () => {
  const {latestEvening} = await import('../src/lib/arena.js');
  const a = {id:'soir-a',name:'Soirée',date:1,players:[],results:[]};
  const b = {...a,id:'soir-b',date:2};
  assert.equal(latestEvening([b,a], []).archive.id, 'soir-b');
  assert.deepEqual(latestEvening([],[]), {archive:null,match:null});
  assert.equal(latestEvening([], [{eventName:'Sans archive',date:3},{eventName:'Supprimé',date:4,deleted:true}]).match.eventName,'Sans archive');
});
