import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';
import { gameNavigation, GAME_GROUPS, gameTabOf } from '../src/lib/gameNavigation.js';
import { TABS_PC } from '../src/lib/universe.js';
import { resolveStartIntent } from '../src/lib/startIntent.js';
import { indexDeckStock, deckAvailability, exchangeableCopies } from '../src/lib/deckAvailability.js';
import { rankBuildable } from '../src/lib/buildableDecks.js';
import { newQuickEvening, quickEveningSummary } from '../src/lib/quickEvening.js';
import { readSoirees, saveSoiree } from '../src/lib/soirees.js';
import { tournamentPrep } from '../src/lib/tournamentPrep.js';
import { saveVersion } from '../src/lib/deckVersions.js';
import { performanceInsights } from '../src/lib/performanceInsights.js';
import { duplicatePlan, planFor, setPlan } from '../src/lib/opponentNotes.js';
import { validateSidePlan } from '../src/lib/sidePlan.js';
import { decodeDeck, encodeDeck } from '../src/lib/deckShare.js';
import { encounterMeta, publishedMeta } from '../src/lib/metaComparison.js';
import { proposeBasket } from '../src/lib/purchasePlan.js';
import { tradeMatches } from '../src/lib/friendLists.js';
import { eveningChallenges, eveningHighlights } from '../src/lib/eveningHighlights.js';

test('RM02/04: all routes are reachable in either style; counter and start intentions retain their targets', () => {
  for (const style of ['amis', 'compet']) {
    for (const mobile of [false, true]) {
      for (const capacity of [4, 5, 6]) {
        const nav = gameNavigation(style, 'codex', capacity, { mobile });
        // chaque ancienne page reste accessible : onglet direct, sous-onglet d'un hub ou « Plus »
        const covered = [...new Set([...nav.primary, ...nav.more].flatMap(id => GAME_GROUPS[id] || [id]))];
        assert.deepEqual(covered.filter(id => id !== 'table').sort(), [...TABS_PC.jeux].sort());
        assert.equal(nav.moreActive, nav.more.includes('codex'));
        assert.ok(!mobile || nav.primary.includes('table'));
      }
    }
  }
  assert.deepEqual(gameNavigation('amis', 'qg').primary, gameNavigation('compet', 'qg').primary);
  assert.equal(gameTabOf('tournois'), 'jouer');
  assert.equal(gameTabOf('actus'), 'meta');
  assert.deepEqual(resolveStartIntent('collection'), { universe: 'collection', page: 'collection', style: 'amis' });
  assert.deepEqual(resolveStartIntent('deck'), { universe: 'jeux', page: 'decks', style: 'amis' });
  assert.equal(resolveStartIntent('friends').style, 'amis');
  assert.equal(resolveStartIntent('tournament').style, 'compet');
  assert.equal(resolveStartIntent(null), null);
});

const cards = new Map([
  ['ogn-001-298', { id: 'ogn-001-298', oracle: 'legend' }],
  ['ogn-002-298', { id: 'ogn-002-298', oracle: 'unit' }],
  ['ogn-002a-298', { id: 'ogn-002a-298', oracle: 'unit' }],
]);
const getCard = id => cards.get(id);
const copies = [
  { id: 'loan', cardId: 'ogn-002-298', deckId: 'here' },
  { id: 'other-1', cardId: 'ogn-002-298', deckId: 'else' },
  { id: 'other-2', cardId: 'ogn-002-298', deckId: 'else' },
  { id: 'here', cardId: 'ogn-002a-298', deckId: 'here' },
  { id: 'free', cardId: 'ogn-002-298' },
  { id: 'removed', cardId: 'ogn-002-298', deleted: true },
  { id: 'legend', cardId: 'ogn-001-298' },
];
const stock = indexDeckStock(copies, { getCard, loans: [{ id: 'l', cardIds: ['loan'] }] });
const main = { cardId: 'ogn-002-298', zone: 'main', quantity: 2 };
const side = { ...main, zone: 'side', quantity: 1 };
const deck = { id: 'here', legendId: 'ogn-001-298', format: 'standard', cards: [main, side] };

test('RM05: loans take precedence, alternate prints count, main and side consume one stock pool', () => {
  const { byCard } = deckAvailability(deck, stock, getCard);
  assert.deepEqual(byCard.get('o:unit'), {
    cardId: main.cardId, need: 3, owned: 5, loaned: 1, assignedHere: 1, assignedElsewhere: 2, free: 1, usable: 2, missing: 1,
  });
  const theory = deckAvailability({ ...deck, id: undefined }, stock, getCard);
  assert.equal(theory.byCard.get('o:unit').usable, 1);
  assert.equal(theory.missing, 2);
  assert.ok(indexDeckStock([...copies, copies[0]], { getCard }).conflicts.has('loan'));
});

test('RM06: physical availability differs from possession; partial lists and prices remain unknown', () => {
  const full = { id: 'a', title: 'A', code: 'L:ogn-001-298|M:ogn-002-298.3' };
  const empty = { id: 'b', title: 'B', code: '' };
  const rows = rankBuildable([empty, full], { stock, getCard, validate: () => ({ ok: false }) });
  assert.equal(rows[0].id, 'a');
  assert.equal(rows[0].ownedCount, rows[0].total);
  assert.ok(rows[0].usableCount < rows[0].ownedCount);
  assert.equal(rows[0].costKnown, false);
  assert.equal(rows[0].legalState, 'illegal');
  assert.equal(rows[1].partial, true);
});

test('RM08/15: two matches in one archive, duplicate and removed results excluded, optional challenges require a deck', () => {
  const evening = newQuickEvening('one', 'Soirée', 10);
  const storage = new Map();
  const store = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) };
  saveSoiree(evening, store);
  saveSoiree({ ...evening, date: 20 }, store);
  assert.deepEqual(readSoirees(store), [evening]);
  const a = { id: 'match-a', date: 1, result: 'win', eventId: evening.id, deckId: deck.id, myLegendId: deck.legendId };
  const b = { id: 'match-b', date: 2, result: 'draw', eventId: evening.id };
  const matches = [a, a, b, { ...b, id: 'removed', deleted: true }, { ...a, id: 'extra', eventId: 'other' }];
  const sum = quickEveningSummary(evening, matches);
  assert.deepEqual([sum.n, sum.win, sum.draw], [2, 1, 1]);
  assert.equal(eveningHighlights(evening, matches).legendId, deck.legendId);
  assert.equal(eveningHighlights(null, matches), null);
  assert.deepEqual(eveningChallenges([deck], [], () => false), []);
  assert.deepEqual(eveningChallenges([deck, { ...deck, deleted: true }], [], () => true).map(x => x.key), ['unplayed']);
});

test('RM09: dated legality, optional sideboard, stock and matchup version', () => {
  const event = { dateIso: '2027-01-03T08:00:00Z' };
  const v1 = saveVersion({ ...deck, cards: [main] }, 'V1', 1);
  const ban = { updatedAt: '2026-12-01', formats: { standard: {} } };
  const run = (input) => tournamentPrep({
    now: Date.parse('2027-01-01'), ban, event, deck: v1,
    validate: (_deck, opts) => { assert.equal(opts.date, '2027-01-03'); return { ok: false, counts: { side: 0 } }; },
    opponents: ['a'], matches: [{ deckId: v1.id, deckVersion: 1, oppLegendId: 'a' }, { deckId: v1.id, oppLegendId: 'a' }],
    availability: { missing: 1 }, ...input,
  });
  const rows = new Map(run().map(row => [row.id, row]));
  assert.equal(rows.get('rules').status, 'blocked');
  assert.equal(rows.get('side').status, 'ok');
  assert.equal(rows.get('stock').status, 'attention');
  assert.equal(rows.get('pdf').status, 'attention');
  assert.equal(rows.get('tests').tests[0].count, 1);
  assert.equal(run({ event: null })[0].id, 'event');
  assert.equal(run({ deck: { ...v1, deleted: true } })[0].status, 'blocked');
  assert.equal(run({ ban: null })[0].status, 'unknown');
});

test('RM10: enough matches are necessary, earlier results and Bo3 are counted once', () => {
  const make = i => ({ id: String(i), date: i, deckId: 'here', deckVersion: 2, games: [{ result: 'win' }, { result: 'win' }] });
  const matches = Array.from({ length: 10 }, (_, i) => make(i));
  assert.equal(performanceInsights([])[0].confidence, 'insufficient');
  assert.equal(performanceInsights(matches.slice(0, 4))[0].confidence, 'insufficient');
  assert.equal(performanceInsights(matches.slice(0, 5))[0].stats.win, 5);
  const rows = performanceInsights([...matches, { ...make(10), deleted: true }, { ...make(11), deckVersion: undefined }], { version: 2, from: 0, to: 10 });
  assert.deepEqual(rows.map(row => row.stats.n), [10, 5, 5]);
  assert.equal(rows[0].rows.length, 10);
});

test('RM11: immutable side swaps, legacy notes, duplicate history and public codes', () => {
  const alt = { ...side, cardId: 'ogn-002a-298' };
  const d = { ...deck, cards: [main, alt] };
  assert.equal(planFor(d, 'legend').basis, null);
  const out = [{ cardId: main.cardId, quantity: 1 }];
  const inn = [{ cardId: alt.cardId, quantity: 1 }];
  const saved = setPlan(d, 'legend', { out, in: inn, note: 'private' }, 1);
  const original = JSON.stringify(d.cards);
  const simulation = validateSidePlan(saved, planFor(saved, 'legend'), () => ({ ok: true }));
  assert.equal(simulation.stale, false);
  assert.ok(simulation.simulated.cards.some(row => row.zone === 'main' && row.cardId === alt.cardId));
  assert.equal(JSON.stringify(d.cards), original);
  assert.deepEqual(validateSidePlan(d, { out: [out[0], out[0]], in: [{ ...inn[0], quantity: 4 }] }).issues, ['duplicate', 'stock']);
  const changed = { ...saved, cards: [main] };
  assert.equal(validateSidePlan(changed, planFor(changed, 'legend')).stale, true);
  const duplicated = duplicatePlan(changed, 'legend', 2);
  assert.equal(planFor(duplicated, 'legend').history[0].note, 'private');
  assert.equal(decodeDeck(encodeDeck(duplicated)).deck.opponents, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(duplicated)).opponents, duplicated.opponents);
});

test('RM12: imported duplicates, unknown legends and world units stay distinguishable', () => {
  const one = { id: 'one', date: 1, oppLegend: 'l', gameFormat: 'standard' };
  const rows = encounterMeta('circle', [one, one, { ...one, id: 'two', oppLegend: null }], { period: { from: 0, to: 10 } });
  assert.equal(rows.total, 2);
  assert.equal(rows.unknown, 1);
  assert.equal(encounterMeta('mine', [one], { format: '2v2' }).total, 0);
  assert.equal(publishedMeta({ fetchedAt: '2026-12-11' }).unit, 'published');
  assert.equal(publishedMeta({ fetchedAt: '2026-12-11' }).fetchedAt, '2026-12-11');
});

test('RM13/14: one shared reserve, exact prints and a capped trade proposal', () => {
  const targets = ['a', 'b'].map(id => ({ id, needs: new Map([['card', 3]]) }));
  const context = { targets, stock: new Map([['card', 2]]), prices: new Map([['card', 100]]), budgetCents: 400 };
  assert.equal(proposeBasket(context).totalCents, 100);
  assert.equal(proposeBasket({ ...context, mode: 'simultaneous' }).totalCents, 400);
  assert.deepEqual(proposeBasket({ ...context, budgetCents: 0 }).partialIds, ['a', 'b']);
  assert.equal(proposeBasket({ ...context, prices: new Map() }).unpriced.length, 1);
  assert.deepEqual(proposeBasket({ ...context, targets: [...targets].reverse() }).completedIds.slice().sort(), ['a', 'b']);
  const spares = exchangeableCopies(stock, 3);
  assert.deepEqual(spares, [{ cardId: main.cardId, quantity: 1 }]);
  const f = { wants: [{ cardId: main.cardId, quantity: 2 }], haves: [{ cardId: 'x', quantity: 2 }, { cardId: 'x', quantity: 2 }] };
  assert.deepEqual(tradeMatches(f, [], [{ cardId: 'x', quantity: 3 }], 3, spares), {
    forMe: [{ cardId: 'x', quantity: 3 }], forThem: [{ cardId: main.cardId, quantity: 1 }],
  });
});
