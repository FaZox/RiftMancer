// Boosters virtuels et tournoi scellé d'entraînement (fonctions pures).
import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.__BUILD_TIME__ = 'test';
const B = await import('../src/lib/boosters.js');
const L = await import('../src/lib/limitedDeck.js');
const { newHand } = await import('../src/lib/handSim.js');
const { seededRand } = await import('../src/lib/handStats.js');

const D = L.DOMAINS;
const cards = [];
const add = (set, n, o) => { const code = String(n).padStart(3, '0'); cards.push({ id: `${set.toLowerCase()}-${code}`, code: `${set}-${code}/200`, set, name: `${set} ${n}`, type: 'unit', superTypes: [], domains: [D[n % 6]], energy: n % 8, variant: null, ...o }); };
for (const set of Object.keys(B.BOOSTER_SETS)) {
  for (let i = 1; i <= 60; i++) add(set, i, { rarity: 'common', type: i % 4 ? 'unit' : 'spell' });
  for (let i = 61; i <= 100; i++) add(set, i, { rarity: 'uncommon', type: i % 9 ? 'unit' : 'battlefield', domains: i % 9 ? [D[i % 6]] : [] });
  for (let i = 101; i <= 140; i++) add(set, i, { rarity: 'rare', ...(i % 5 ? {} : { type: 'legend', domains: [D[i % 6], D[(i + 1) % 6]] }) });
  for (let i = 141; i <= 160; i++) add(set, i, { rarity: 'epic', superTypes: ['champion'] });
  for (let i = 201; i <= 206; i++) add(set, i, { rarity: 'showcase', variant: 'overnumbered', name: i === 206 ? 'Baron Nashor / Packed Amphitheater' : 'x' });
  add(set, 210, { rarity: 'showcase', variant: 'signature' });
  add(set, 211, { rarity: 'showcase', variant: 'alternate' });
  add(set, 212, { rarity: 'showcase', variant: 'promo' });
}
D.forEach((d, i) => cards.push({ id: `ogn-r${i}`, code: `OGN-${170 + i}/200`, set: 'OGN', name: d, type: 'rune', rarity: 'common', domains: [d], variant: null }));
cards.push({ id: 'ogn-t1', code: 'OGN-T01', set: 'OGN', name: 'Recruit', type: 'unit', superTypes: ['token'], rarity: 'common', domains: [] });
const byId = new Map(cards.map(c => [c.id, c]));
const get = (id) => byId.get(id) || null;

test('a booster holds 7 commons, 3 uncommons, a foil, 2 rares or better and a token or rune, from its own set', () => {
  for (const set of Object.keys(B.BOOSTER_SETS)) for (const pack of B.openBoosters(cards, set, 12, 40)) {
    const n = (slot) => pack.filter(c => c.slot === slot).length;
    assert.deepEqual([n('common'), n('uncommon'), n('foil'), n('rare'), n('rune')], [7, 3, 1, 2, 1]);
    assert.equal(new Set(pack.map(c => c.id)).size, 14);
    for (const c of pack.filter(x => x.slot === 'rare')) assert.ok(B.tierRank(c.tier) >= B.tierRank('rare') && get(c.id).set === set);
    assert.ok(pack.every(c => get(c.id).variant !== 'promo'));
  }
});

test('pools: runes and tokens never pass for commons, the ultimate leaves the overnumbered', () => {
  const p = B.boosterPools(cards, 'OGN');
  assert.equal(p.common.length, 60);
  assert.deepEqual([p.rune.length, p.token.length, p.over.length, p.ultimate.length], [6, 1, 6, 0]);
  const rad = B.boosterPools(cards, 'RAD');
  assert.deepEqual([rad.over.length, rad.ultimate.length, rad.rune.length], [5, 1, 6]);
  assert.deepEqual(B.openableSets(cards), ['RAD', 'VEN', 'UNL', 'SFD', 'OGN']);
  assert.deepEqual(B.openableSets(cards.slice(0, 3)), []);
});

test('measured rates match the displayed odds', () => {
  const N = 40000;
  for (const set of ['OGN', 'RAD']) {
    const packs = B.openBoosters(cards, set, 7, N).flat().filter(c => c.slot === 'rare');
    for (const r of B.oddsRows(set).filter(x => x.perPack > 0.005)) {
      const got = packs.filter(c => c.tier === r.tier).length / N;
      assert.ok(Math.abs(got - r.perPack) < r.perPack * 0.15, `${set} ${r.tier} ${got} / ${r.perPack}`);
    }
  }
  assert.equal(B.oddsRows('RAD').find(r => r.tier === 'ultimate').oneIn, 4000);
});

test('Radiance: at most one special card per booster', () => {
  const special = new Set(['alt', 'over', 'signed', 'ultimate']);
  for (const p of B.openBoosters(cards, 'RAD', 3, 5000)) assert.ok(p.filter(c => special.has(c.tier)).length <= 1);
});

test('draw code: same code, same boosters', () => {
  const seed = B.newSeed(() => 0.42);
  const code = B.drawCode('VEN', seed);
  assert.deepEqual(B.parseDrawCode(` ${code.toLowerCase()} `), { set: 'VEN', seed });
  assert.equal(B.parseDrawCode('XXX-123456'), null);
  assert.equal(B.parseDrawCode('VEN-12'), null);
  assert.deepEqual(B.openBoosters(cards, 'VEN', seed, 6), B.openBoosters(cards, 'VEN', seed, 6));
  assert.notDeepEqual(B.openBoosters(cards, 'VEN', seed, 1), B.openBoosters(cards, 'VEN', seed + 1, 1));
});

test('reveal: ten cards, then four from the most common to the rarest', () => {
  const { plain, special } = B.revealOrder(B.openBoosters(cards, 'OGN', 5, 1)[0]);
  assert.deepEqual([plain.length, special.length], [10, 4]);
  const ranks = special.map(c => B.tierRank(c.tier));
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
});

test('suggested deck: legal, within the pool, for many draws', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const pool = L.poolOf(B.openBoosters(cards, 'OGN', seed, 6), get);
    const deck = L.suggestDeck(pool, get);
    const check = L.checkLimited(deck, get);
    assert.ok(check.ok, JSON.stringify(check));
    assert.equal(check.main, 25);
    for (const s of deck.cards) assert.ok(s.quantity <= pool.get(s.cardId));
    assert.ok([...pool.keys()].every(id => get(id).type !== 'rune' && id !== 'ogn-t1'));
  }
});

test('rules: 25 cards, three domains, 12 runes of the deck domains', () => {
  const deck = { legendId: null, championId: null, runes: { fury: 11, calm: 2 }, cards: [0, 1, 2, 3].map(i => ({ cardId: `ogn-00${i + 1}`, zone: 'main', quantity: 5 })) };
  const codes = L.checkLimited(deck, get).issues.map(i => i.code);
  assert.deepEqual(codes, ['main', 'domains', 'runes', 'runeOut']);
  assert.equal(L.checkLimited(deck, get).blanks, 3);
});

test('count: bounded by the pool, three battlefields, champion dropped with its card', () => {
  const champ = get('ogn-141');
  let deck = L.setCount(L.emptyDeck(), champ, 5, 2);
  assert.equal(L.countIn(deck, champ.id), 2);
  deck = L.setCount({ ...deck, championId: champ.id }, champ, 0, 2);
  assert.deepEqual([deck.cards.length, deck.championId], [0, null]);
  for (const id of ['ogn-063', 'ogn-072', 'ogn-081', 'ogn-090']) deck = L.setCount(deck, get(id), 1, 1);
  assert.equal(deck.cards.length, 3);
});

test('first turn: one more card without a Legend', () => {
  const deck = { championId: null, cards: [{ cardId: 'ogn-001', zone: 'main', quantity: 25 }] };
  const hand = newHand(deck, { rand: seededRand(1) });
  const a = L.nextTurn(hand, false); const b = L.nextTurn(hand, true);
  assert.deepEqual([a.hand.length, a.turn, b.hand.length, b.turn], [6, 1, 5, 1]);
  assert.equal(L.nextTurn(a, false).hand.length, 7);
  assert.equal(L.energyAt(9), 12);
});

test('saved run: read back, dropped when a card left the catalog', () => {
  const m = new Map(); const store = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const packs = B.openBoosters(cards, 'OGN', 5, 6);
  L.writeRun({ set: 'OGN', seed: 5, packs, opened: 2, deck: L.emptyDeck() }, store);
  assert.equal(L.readRun(get, store).opened, 2);
  assert.equal(L.readRun((id) => (id === packs[0][0].id ? null : get(id)), store), null);
  m.set(L.RUN_KEY, '{oops'); assert.equal(L.readRun(get, store), null);
});

test('the booster card shows the three newest sets', async () => {
  const { LATEST_BOOSTERS } = await import('../src/lib/setImages.js');
  assert.deepEqual(LATEST_BOOSTERS, Object.keys(B.BOOSTER_SETS).slice(-3));
});
