// « Quêtes » of the collection: goals, what is missing, what to buy with a budget (pure functions).
import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.__BUILD_TIME__ = 'test';
const {
  printKind, questSets, setQuests, championQuests, champions, illustrators, illustratorQuest, freeQuest, budgetPlan, pendingOrders, orderKeys, orderedThisMonth, keptOrders,
  questState, purchasePlan, deals, spentThisMonth, budgetLeft, forCards, cleanQuestPrefs, questCovers, ownedTotals, questTotal,
} = await import('../src/lib/quests.js');

const card = (n, o = {}) => ({ id: `ogn-${n}`, set: 'OGN', setName: 'Origins', code: `OGN-${n}/024`, collectorNumber: `${n}/024`, name: `C${n}`, oracle: `o${n}`, type: 'unit', rarity: 'common', domains: ['fury'], tags: [], variant: 'base', ...o });
const pad = (i) => String(i).padStart(3, '0');
const base = Array.from({ length: 24 }, (_, i) => card(pad(i + 1)));
Object.assign(base[20], { type: 'legend', name: 'Loose Cannon', nameEn: 'Jinx, Loose Cannon', tags: ['Jinx'] });
Object.assign(base[21], { type: 'spell', signature: true, tags: ['Jinx'], rarity: 'epic' });
Object.assign(base[22], { type: 'battlefield', illustrator: 'Ann' });
const alt = card('021a', { oracle: 'o021', variant: 'alternate', type: 'legend', tags: ['Jinx'], illustrator: 'Ann' });
const over = card('025', { variant: null, illustrator: 'Ann' });
const catalog = [...base, alt, over];
const PRICES = { 'ogn-022': 5, 'ogn-024': null };
const priceOf = (c) => (c.id in PRICES ? PRICES[c.id] : 0.1);
const none = { owned: new Map(), ownedFoil: new Map(), priceOf };
const find = (list, id) => list.find(q => q.id === id);

test('printKind: variant field, else the code', () => {
  assert.equal(printKind(base[0]), 'base');
  assert.equal(printKind(alt), 'alternate');
  assert.equal(printKind(over), 'overnumbered');
  assert.equal(printKind({ code: 'OGN-299*/298' }), 'signature');
  assert.equal(printKind(card('001', { variant: 'promo' })), 'promo');
});

test('set quests: path, types, finishes; promo sets left out', () => {
  assert.deepEqual(questSets([...catalog, card('001', { set: 'PR', variant: 'promo' })]).map(s => s.code), ['OGN']);
  const q = setQuests(catalog, { hasFoil: c => c.id !== 'ogn-001' });
  assert.deepEqual(q.path.map(x => [x.id, x.target, x.items.length]), [['start', 2, 2], ['base75', 18, 24], ['base', 24, 24]]);
  assert.equal(find(q.types, 'signatures').items.length, 2);
  assert.equal(find(q.types, 'd:fury').items.length, 24);
  assert.equal(find(q.types, 'd:calm'), undefined);
  assert.equal(find(q.finishes, 'foil').items.length, 23);
  assert.equal(find(q.finishes, 'alternate').items.length, 1);
});

test('questState and purchasePlan: cheapest first, budget, cards without a price', () => {
  const full = find(setQuests(catalog).path, 'base');
  const s = questState(full, { ...none, owned: new Map([['ogn-001', 1]]) });
  assert.equal(s.need, 23); assert.equal(s.unpriced, 1);
  assert.equal(s.missing.at(-1).card.id, 'ogn-024');
  assert.ok(Math.abs(s.cost - (21 * 0.1 + 5)) < 1e-6);
  const p = purchasePlan(s, 1);
  assert.equal(p.buy.length, 10); assert.equal(p.owned, 11);
  assert.equal(purchasePlan(s, null).buy.length, 22);
  assert.equal(purchasePlan(s, 0).buy.length, 0);
  const b75 = questState(find(setQuests(catalog).path, 'base75'), none);
  assert.equal(purchasePlan(b75, null).buy.length, 18, 'stops at the goal');
  assert.equal(purchasePlan(b75, null).done, true);
});

test('foil quest: only foil copies count', () => {
  const foil = find(setQuests(catalog).finishes, 'foil');
  assert.equal(questState(foil, { ...none, owned: new Map([['ogn-001', 3]]) }).owned, 0);
  assert.equal(questState(foil, { ...none, ownedFoil: new Map([['ogn-001', 1]]) }).owned, 1);
});

test('champion: a reprint counts once and the cheapest is bought; luxury printings apart', () => {
  const reprint = card('021', { id: 'ogs-1', set: 'OGS', type: 'legend', tags: ['Jinx'], oracle: 'o021' });
  const all = [...catalog, reprint];
  assert.deepEqual(champions(all).map(c => c.name), ['Jinx']);
  const [q, luxe] = championQuests(all, 'Jinx', c => (c.id === 'ogs-1' ? 0.05 : 1));
  assert.equal(q.items.length, 2);
  assert.equal(q.items[0].card.id, 'ogs-1');
  assert.equal(questState(q, { ...none, owned: new Map([['ogn-021', 1]]) }).owned, 1);
  assert.deepEqual(luxe.items.map(i => i.card.id), ['ogn-021a']);
  assert.deepEqual(championQuests(all, null), []);
});

test('illustrator and free quest', () => {
  assert.deepEqual(illustrators(catalog), [{ name: 'Ann', n: 3 }]);
  assert.equal(illustratorQuest(catalog, 'Ann').items.length, 3);
  assert.equal(illustratorQuest(catalog, 'Bob'), null);
  const f = (o) => freeQuest(catalog, { id: 'x', name: 'X', baseOnly: true, ...o }).items.length;
  assert.equal(f({}), 24);
  assert.equal(f({ baseOnly: false }), 26);
  assert.equal(f({ t: ['legend', 'battlefield'] }), 2);
  assert.equal(f({ r: ['epic'], sets: ['OGN'] }), 1);
  assert.equal(f({ text: 'jinx' }), 1);
});

test('deals: missing cards that fell, not the cents', () => {
  const list = deals([base[0], base[1], base[2]], { owned: new Map([['ogn-001', 1]]), priceOf: (c) => (c.id === 'ogn-003' ? 0.05 : 2), changeOf: () => -20 });
  assert.deepEqual(list.map(d => d.card.id), ['ogn-002']);
});

test('monthly budget: purchases of the month deducted', () => {
  const now = new Date(2026, 11, 23).getTime();
  const copies = [{ paid: 3, createdAt: now }, { paid: 9, createdAt: new Date(2026, 10, 2).getTime() }, { paid: 5, createdAt: now, deleted: true }];
  assert.equal(spentThisMonth(copies, now), 3);
  assert.equal(budgetLeft({ budget: 10, monthly: true }, copies, now), 7);
  assert.equal(budgetLeft({ budget: 10, monthly: false }, copies, now), 10);
  assert.equal(budgetLeft({ budget: null, monthly: true }, copies, now), null);
});

test('stored choices are cleaned', () => {
  assert.equal(cleanQuestPrefs(null).budget, 10);
  assert.equal(cleanQuestPrefs({ budget: null }).budget, null);
  assert.equal(cleanQuestPrefs({ budget: 'x', free: [{}, { id: 'a' }] }).free.length, 1);
});

test('covers: a card of the quest and of the set, not twice while there is a choice', () => {
  const g = setQuests(catalog);
  const list = [...g.path, ...g.types, ...g.finishes];
  const covers = questCovers(list, 'OGN');
  for (const q of list) assert.ok(q.items.some(i => i.card.id === covers.get(q.id).id), q.id);
  assert.equal(covers.get('legends').type, 'legend');
  assert.equal(covers.get('battlefields').type, 'battlefield');
  assert.equal(covers.get('signatures').id, 'ogn-022');
  assert.equal(covers.get('alternate').id, 'ogn-021a');
  assert.notEqual(covers.get('base75').id, covers.get('base').id);
  const sfd = card('021', { id: 'sfd-1', set: 'SFD', type: 'unit' });
  const both = { id: 'champion', items: [{ card: base[0] }, { card: sfd }] };
  assert.equal(questCovers([both], 'SFD').get('champion').id, 'sfd-1');
  assert.equal(questCovers([both], 'OGN').get('champion').id, 'ogn-001');
});

test('overall completion once a quest is done', () => {
  const owned = new Map([['ogn-001', 1]]);
  const sfd = Array.from({ length: 24 }, (_, i) => card(pad(i + 1), { id: `sfd-${i}`, set: 'SFD', setName: 'Spiritforged' }));
  const totals = ownedTotals([...catalog, ...sfd], owned);
  const ctx = { ...none, owned };
  const of = (q) => questTotal(q, questState(q, ctx), totals, owned);
  const g = setQuests(catalog);
  assert.deepEqual(of(find(g.path, 'base75')), { name: 'Origins', from: 1 / 26, to: 18 / 26 }); // up to its target only
  assert.equal(of(find(g.finishes, 'foil')).to, 24 / 26); // already owned without foil: not a new card
  const q = (cards) => ({ id: 'x', items: cards.map(c => ({ card: c, ids: [c.id] })), foil: false, target: cards.length });
  assert.deepEqual(of(q([base[1], sfd[0]])), { name: null, from: 1 / 50, to: 3 / 50 });
  assert.equal(of(q([base[0]])), null);
});

test('budget plan: one basket for every quest it finishes, path first', () => {
  const g = setQuests(catalog);
  const others = [...g.types, ...g.finishes];
  const p = budgetPlan(g.path, others, none, 2); // 18 cards at 0,10 for the first two steps
  assert.deepEqual(p.quests.slice(0, 2).map(q => q.id), ['start', 'base75']);
  assert.ok(p.cost <= 2 + 1e-9);
  assert.equal(new Set(p.buy.map(m => m.card.id)).size, p.buy.length, 'a card is bought once');
  assert.ok(p.quests.some(q => q.id === 'legends'), 'completed by the same basket');
  assert.ok(!p.quests.some(q => q.foil));
  assert.equal(p.next, null, 'a card of the full set has no price');
  const low = budgetPlan(g.path, [], none, 0.15);
  assert.deepEqual([low.quests.length, low.next.quest.id, low.next.ahead], [0, 'start', 1]);
  assert.ok(Math.abs(low.next.short - 0.05) < 1e-9);
});

test('share of the budget kept for postage', () => {
  assert.equal(forCards(50, 0.2), 40);
  assert.equal(forCards(10, 0), 10);
  assert.equal(forCards(null, 0.2), null);
  assert.equal(cleanQuestPrefs({ budget: 25 }).shipping, 0.2, 'choices stored before it existed');
  assert.equal(cleanQuestPrefs({ shipping: 0 }).shipping, 0);
});

test('budget plans of six full sets stay fast', () => {
  const big = Array.from({ length: 350 }, (_, i) => card(pad(i + 1), { rarity: ['common', 'uncommon', 'rare', 'epic'][i % 4], domains: [['fury', 'calm', 'mind', 'body', 'chaos', 'order'][i % 6]] }));
  const g = setQuests(big); const t0 = performance.now();
  for (let i = 0; i < 6; i++) budgetPlan(g.path, [...g.types, ...g.finishes], { ...none, priceOf: (c) => (Number(c.collectorNumber.slice(0, 3)) % 97) / 10 }, 500);
  const ms = performance.now() - t0; console.log(`six plans: ${ms.toFixed(0)} ms`);
  assert.ok(ms < 1500, `${ms} ms`);
});

test('orders: neither owned nor to buy, gone once in the collection', () => {
  const g = setQuests(catalog); const at = new Date(2026, 11, 24).getTime();
  const orders = [{ id: 'ogn-021', foil: false, price: 0.1, at }];
  const ctx = { ...none, ordered: orderKeys(orders) };
  const s = questState(find(g.path, 'start'), ctx);
  assert.deepEqual([s.owned, s.coming.length, s.need, s.done, s.missing.length], [0, 1, 1, false, 1]);
  assert.ok(!budgetPlan(g.path, g.types, ctx, null).buy.some(m => m.card.id === 'ogn-021'));
  assert.equal(questState(find(g.finishes, 'foil'), ctx).coming.length, 0, 'a normal copy is not the foil');
  const got = { owned: new Map([['ogn-021', 1]]), ownedFoil: new Map() };
  assert.equal(pendingOrders(orders, got).length, 0);
  assert.equal(keptOrders(orders, got, at).length, 1);
  assert.equal(keptOrders(orders, got, new Date(2027, 0, 2).getTime()).length, 0);
  assert.equal(budgetLeft({ budget: 10, monthly: true, orders: [{ id: 'a', price: 4, at }] }, [], at), 6);
  assert.equal(orderedThisMonth([{ id: 'a', price: 4, at }], [{ cardId: 'a', paid: 3 }], at), 0);
});

test('cards at most in one purchase', () => {
  const g = setQuests(catalog);
  const p = budgetPlan(g.path, [], none, 50, 5);
  assert.deepEqual(p.quests.map(q => q.id), ['start']);
  assert.deepEqual([p.next.quest.id, p.next.ahead, p.next.rest, p.buy.length], ['base75', 3, 13, 5], 'the room left goes to the next step');
  assert.equal(purchasePlan(questState(find(g.path, 'base75'), none), 50, 5).buy.length, 5);
  assert.deepEqual([cleanQuestPrefs({}).maxCards, cleanQuestPrefs({ maxCards: null }).maxCards], [60, null]);
});
