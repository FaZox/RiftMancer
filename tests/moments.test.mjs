// « Moments » : carte mystère du jour et rétrospective de l'année (fonctions pures).
import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.__BUILD_TIME__ = 'test';
const {
  mysteryPool, cardOfDay, compareCards, readMystery, writeMystery, playGuess, currentStreak, suggest, shareText, MAX_TRIES, REVEAL,
} = await import('../src/lib/mysteryCard.js');
const { buildRetrospective, retroYear, retroYears, bestStreak, retroTitle } = await import('../src/lib/retrospective.js');

const card = (id, o = {}) => ({ id, name: `Carte ${id}`, set: 'OGN', type: 'unit', domains: ['fury'], rarity: 'common', energy: 2, might: 2, ...o });
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const at = (y, m, d) => new Date(y, m - 1, d, 12).getTime();

test('pool: units, spells and gear, one printing per card, stable order', () => {
  const list = [card('b'), card('a'), card('a2', { name: 'Carte a' }), card('l', { type: 'legend' }), card('r', { type: 'rune' }), card('s', { type: 'spell' })];
  assert.deepEqual(mysteryPool(list).map(c => c.id), ['a', 'b', 's']);
  assert.deepEqual(mysteryPool([...list].reverse()).map(c => c.name), ['Carte a', 'Carte b', 'Carte s']);
});

test('card of the day: same day same card, days spread over the pool', () => {
  const pool = Array.from({ length: 50 }, (_, i) => card(`c${i}`));
  assert.equal(cardOfDay(pool, '2026-12-24'), cardOfDay(pool, '2026-12-24'));
  const days = new Set(Array.from({ length: 40 }, (_, i) => cardOfDay(pool, `2026-11-${i}`).id));
  assert.ok(days.size > 20);
  assert.equal(cardOfDay([], '2026-12-24'), null);
});

test('hints: same, shared domain, higher and lower', () => {
  const h = compareCards(card('a', { domains: ['fury', 'calm'], energy: 1, might: null }), card('b', { domains: ['fury'], energy: 3, might: 2, set: 'SFD' }));
  assert.deepEqual(h, { correct: false, set: 'no', type: 'same', domain: 'part', rarity: 'same', energy: 'up', might: 'no' });
  assert.ok(compareCards(card('a', { oracle: 'x' }), card('b', { oracle: 'x' })).correct);
});

test('a game: kept during the day, new card the next day, streak and stats', () => {
  const pool = Array.from({ length: 12 }, (_, i) => card(`c${i}`));
  const store = memory();
  let s = readMystery(pool, at(2026, 12, 24), store);
  const answer = pool.find(c => c.id === s.cardId);
  const wrong = pool.filter(c => c !== answer);
  s = playGuess(s, wrong[0], answer);
  assert.equal(playGuess(s, wrong[0], answer), s, 'the same card twice does not count');
  s = playGuess(s, answer, answer);
  assert.equal(s.done, 'won');
  assert.equal(playGuess(s, wrong[1], answer), s, 'finished');
  writeMystery(s, store);
  assert.deepEqual(readMystery(pool, at(2026, 12, 24), store).guesses, s.guesses);
  let next = readMystery(pool, at(2026, 12, 25), store);
  assert.deepEqual([next.guesses, next.done, currentStreak(next)], [[], null, 1]);
  assert.equal(currentStreak(readMystery(pool, at(2026, 12, 27), store)), 0, 'a missed day ends the streak');
  const a2 = pool.find(c => c.id === next.cardId);
  for (const c of pool.filter(x => x !== a2).slice(0, MAX_TRIES)) next = playGuess(next, c, a2);
  assert.deepEqual([next.done, next.stats.played, next.stats.won, next.stats.streak, next.stats.best], ['lost', 2, 1, 0, 1]);
  assert.equal(REVEAL.length, MAX_TRIES);
});

test('suggestions: accents ignored, start of the name first; shared text hides the card', () => {
  const pool = [card('1', { name: 'Ténébreuse lame' }), card('2', { name: 'Lame du matin' }), card('3', { name: 'Poro' })];
  assert.deepEqual(suggest(pool, 'lame').map(c => c.id), ['2', '1']);
  assert.deepEqual(suggest(pool, 'tene').map(c => c.id), ['1']);
  assert.deepEqual(suggest(pool, 'l'), []);
  const txt = shareText({ day: '2026-12-24', done: 'won' }, [pool[2], pool[0]], pool[0], 'Carte mystère');
  assert.match(txt, /2\/6/);
  assert.doesNotMatch(txt, /lame/);
});

test('retrospective: only the year, first copies, best day, treasure, favourite domain', () => {
  const cards = new Map([card('a'), card('b', { domains: ['calm'], set: 'SFD' }), card('c')].map(c => [c.id, c]));
  const copies = [
    { cardId: 'a', createdAt: at(2025, 5, 1) }, { cardId: 'a', createdAt: at(2026, 3, 1) }, { cardId: 'c', createdAt: at(2026, 3, 1) },
    { cardId: 'b', createdAt: at(2026, 7, 9) }, { cardId: 'b', createdAt: at(2026, 7, 9), deleted: true }, { cardId: 'zz', createdAt: at(2026, 7, 9) },
  ];
  const r = buildRetrospective({ copies, year: 2026, cardOf: id => cards.get(id), priceOf: c => ({ a: 1, b: 9 }[c.cardId] ?? null) });
  assert.deepEqual([r.collection.added, r.collection.different, r.collection.discovered], [3, 3, 2]);
  assert.deepEqual(r.collection.bestDay, { day: '2026-03-01', count: 2 });
  assert.deepEqual(r.collection.treasure, { cardId: 'b', price: 9 });
  assert.equal(r.collection.domain.id, 'fury');
  assert.equal(r.collection.months[2], 2);
  assert.deepEqual(r.slides, ['cover', 'collection', 'treasure', 'taste', 'finale']);
});

test('retrospective: matches, streak, rival, value; nothing at all → no slide', () => {
  const m = (d, result, o = {}) => ({ date: at(2026, 6, d), result, myLegendId: 'L', oppName: 'Alex', ...o });
  const matches = [m(3, 'win'), m(1, 'loss'), m(2, 'win'), m(4, 'loss', { oppName: 'Sam' }), m(5, 'win', { deleted: true })];
  const r = buildRetrospective({ matches, year: 2026, cardOf: () => null, points: [{ d: '2025-12-31', v: 1 }, { d: '2026-01-02', v: 10 }, { d: '2026-12-01', v: 25 }] });
  assert.deepEqual([r.games.n, r.games.win, r.games.streak, r.games.rival.name, r.games.legend.id], [4, 2, 2, 'Alex', 'L']);
  assert.equal(r.value.change, 15);
  assert.deepEqual(r.slides, ['cover', 'games', 'value', 'finale']);
  assert.deepEqual(buildRetrospective({ year: 2026, cardOf: () => null }).slides, []);
  assert.equal(bestStreak([]), 0);
  assert.equal(retroTitle(null, { n: 12, winrate: 0.75 }), 'champion');
  assert.deepEqual([retroYear(at(2027, 1, 5)), retroYear(at(2026, 12, 24))], [2026, 2026]);
  assert.deepEqual(retroYears([{ createdAt: at(2025, 2, 2) }], matches, at(2026, 12, 24)), [2026, 2025]);
});
