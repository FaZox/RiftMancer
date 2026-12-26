// @ts-check
/**
 * « Quêtes » of the collection: goals to start or go further in a collection
 * (path of a set, types, finishes, champion, illustrator, trophy,
 * free quest), what is missing and what to buy first with a budget. Pure
 * logic, shared by the PC and the phone — tests/quests.test.mjs.
 *
 * A quest: { id, title, items: [{ card, ids }], foil, target }
 *   ids     printings that count for this card (one is enough)
 *   foil    only the foil copies count
 *   target  number of cards that completes the quest (≤ items.length)
 */
import { t } from './i18n.js';
import { isBaseCard } from './catalog.js';
import { compareCollector } from './catalogOrder.js';
import { groupKey } from './cardsBrowser.js';
import { cardValues, compileQuery, parseQuery, OPTIONS, VALUE_LABEL } from './cardQuery.js';
import { isSignature } from './deckRules.js';
import { legendCatalog } from './legendGallery.js';

const RARITY_RANK = Object.fromEntries(OPTIONS.r.map((r, i) => [r, i]));
const fold = (s) => String(s || '').toLowerCase().replace(/[’']/g, "'").trim();
const EPS = 1e-9;

/** 'base' | 'alternate' | 'overnumbered' | 'signature' | 'showcase' | 'promo'. */
export function printKind(card) {
  if (card.variant && card.variant !== 'base') return card.variant;
  if (isBaseCard(card)) return 'base';
  const m = /^[A-Z]+-(\d+)([a-z]?)(\*?)\/(\d+)$/i.exec(card.code || '');
  if (!m) return 'promo';
  if (m[3]) return 'signature';
  return Number(m[1]) > Number(m[4]) ? 'overnumbered' : 'alternate';
}

const single = (cards) => cards.map(card => ({ card, ids: [card.id] }));
const quest = (id, title, items, extra = {}) => ({ id, title, items, foil: false, target: items.length, ...extra });

/** Sets that can be started: [{ code, name, cards }], those with a real numbered list. */
export function questSets(cards) {
  const by = new Map();
  for (const c of cards) {
    if (!by.has(c.set)) by.set(c.set, { code: c.set, name: c.setName || c.set, cards: [], base: 0 });
    const s = by.get(c.set);
    s.cards.push(c);
    if (printKind(c) === 'base') s.base++;
  }
  return [...by.values()].filter(s => s.base >= 20).sort((a, b) => compareCollector(a.cards[0], b.cards[0]));
}

/**
 * Every quest of a set: { path, types, finishes }. `hasFoil(card)`: false for
 * a card never sold in foil (it would make the foil quest impossible).
 */
export function setQuests(cards, { hasFoil = (_card) => true } = {}) {
  const sorted = [...cards].sort(compareCollector);
  const base = sorted.filter(c => printKind(c) === 'base');
  const kind = (k) => sorted.filter(c => printKind(c) === k);
  const legends = base.filter(c => c.type === 'legend');
  const fields = base.filter(c => c.type === 'battlefield');
  const path = [
    quest('start', t('collection.q_premiers_pas'), single([...legends, ...fields])),
    quest('base75', t('collection.q_la_base'), single(base), { target: Math.ceil(base.length * 0.75 - EPS) }),
    quest('base', t('collection.q_extension_complete'), single(base)),
  ];
  const types = [
    quest('legends', t('collection.q_toutes_les_legendes'), single(legends)),
    quest('battlefields', t('collection.q_tous_les_champs'), single(fields)),
    quest('signatures', t('collection.q_legendes_et_signatures'), single([...legends, ...base.filter(c => c.type !== 'legend' && isSignature(c))])),
    ...OPTIONS.r.map(r => quest(`r:${r}`, t('collection.q_rarete', { name: VALUE_LABEL.r[r] }), single(base.filter(c => c.rarity === r)))),
    ...OPTIONS.d.map(d => quest(`d:${d}`, t('collection.q_domaine', { name: VALUE_LABEL.d[d] }), single(base.filter(c => cardValues(c, 'd').includes(d))))),
  ];
  const finishes = [
    quest('foil', t('collection.q_tout_en_foil'), single(base.filter(hasFoil)), { foil: true }),
    quest('alternate', t('collection.q_illustrations_alternatives'), single(kind('alternate'))),
    quest('overnumbered', t('collection.q_surnumerotees'), single(kind('overnumbered'))),
    quest('showcase', t('collection.q_showcase'), single(kind('showcase'))),
    quest('signed', t('collection.q_signatures'), single(kind('signature'))),
  ];
  const real = (list) => list.filter(q => q.items.length);
  return { path: real(path), types: real(types), finishes: real(finishes) };
}

/** Champions that have a Legend: [{ name, card }], by name. */
export function champions(cards) {
  const seen = new Map();
  for (const l of legendCatalog(cards)) if (l.name && !seen.has(l.name)) seen.set(l.name, { name: l.name, card: l.card });
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Illustrators, the most present first: [{ name, n }]. */
export function illustrators(cards, min = 3) {
  const n = new Map();
  for (const c of cards) { const a = String(c.illustrator || '').trim(); if (a) n.set(a, (n.get(a) || 0) + 1); }
  return [...n].filter(([, k]) => k >= min).map(([name, k]) => ({ name, n: k })).sort((a, b) => a.name.localeCompare(b.name));
}

/** One item per game card: any of its normal printings counts, the cheapest is the one to buy. */
function byGameCard(cards, priceOf) {
  const groups = new Map();
  for (const c of cards) { const k = groupKey(c); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
  return [...groups.values()].map(list => {
    const card = [...list].sort((a, b) => (priceOf(a) ?? Infinity) - (priceOf(b) ?? Infinity) || compareCollector(a, b))[0];
    return { card, ids: list.map(c => c.id) };
  });
}

/** « Mon champion » and its luxury printings, over every set. */
export function championQuests(cards, name, priceOf = (_card) => null) {
  if (!name) return [];
  const mine = cards.filter(c => (c.tags || []).some(x => fold(x) === fold(name)));
  const base = mine.filter(c => printKind(c) === 'base');
  const luxe = mine.filter(c => !['base', 'promo'].includes(printKind(c))).sort(compareCollector);
  return [
    quest('champion', t('collection.q_tout_champion', { name }), byGameCard(base, priceOf)),
    quest('championLuxe', t('collection.q_champion_luxe', { name }), single(luxe)),
  ].filter(q => q.items.length);
}

/** Every printing signed by one illustrator. */
export function illustratorQuest(cards, name) {
  if (!name) return null;
  const list = cards.filter(c => fold(c.illustrator) === fold(name)).sort(compareCollector);
  return list.length ? quest('artist', t('collection.q_illustre_par', { name }), single(list)) : null;
}

/** Quest made by the user: { id, name, sets, d, t, r, text, foil, baseOnly }. */
export function freeQuest(cards, def, { hasFoil = (_card) => true, extra = (_card) => ({}) } = {}) {
  const text = compileQuery(parseQuery(def.text || ''), { extra });
  const any = (wanted, values) => !wanted?.length || values.some(v => wanted.includes(v));
  const list = cards.filter(c => (!def.baseOnly || printKind(c) === 'base') && any(def.sets, [c.set])
    && any(def.d, cardValues(c, 'd')) && any(def.t, cardValues(c, 't')) && any(def.r, cardValues(c, 'r'))
    && (!def.foil || hasFoil(c)) && text(c)).sort(compareCollector);
  return quest(`free:${def.id}`, def.name || t('collection.q_quete_libre'), single(list), { foil: !!def.foil });
}

/** Quest of a fixed list of cards (shopping list, trophy). Unknown ids are ignored. */
export function listQuest(id, title, ids, cards) {
  const by = new Map(cards.map(c => [c.id, c]));
  return quest(id, title, single((ids || []).map(x => by.get(x)).filter(Boolean)));
}

/**
 * Where a quest stands: { total, target, owned, pct, done, have, coming, missing, need, cost, unpriced }.
 * `coming` : cards ordered and not received yet (`ordered`, see orderKeys), neither owned nor to buy;
 * `missing` : [{ card, price }], cheapest first, cards without a price last;
 * `need` : cards still to get; `cost` : of the cheapest `need` ones; `unpriced`: those of them without a price.
 */
export function questState(q, { owned, ownedFoil, priceOf, ordered = null }) {
  const from = q.foil ? ownedFoil : owned;
  const have = []; const missing = []; const coming = [];
  for (const it of q.items) {
    if (it.ids.some(id => (from?.get?.(id) || 0) > 0)) have.push(it.card);
    else if (ordered && it.ids.some(id => ordered.has(`${id}|foil`) || (!q.foil && ordered.has(id)))) coming.push(it.card);
    else missing.push({ card: it.card, price: priceOf(it.card, q.foil) ?? null });
  }
  missing.sort((a, b) => (a.price == null ? 1 : 0) - (b.price == null ? 1 : 0) || (a.price ?? 0) - (b.price ?? 0) || compareCollector(a.card, b.card));
  const need = Math.max(0, q.target - have.length - coming.length);
  const todo = missing.slice(0, need);
  return {
    total: q.items.length, target: q.target, owned: have.length,
    pct: q.target ? Math.min(1, have.length / q.target) : 0, done: q.target > 0 && have.length >= q.target,
    have, coming, missing, need,
    cost: todo.reduce((s, m) => s + (m.price || 0), 0), unpriced: todo.filter(m => m.price == null).length,
  };
}

/** Different cards owned and existing, per set and for the whole catalog (variants included, as on the set pages). */
export function ownedTotals(cards, owned) {
  const all = { name: null, owned: 0, total: 0 }; const sets = new Map();
  for (const c of cards) {
    if (!sets.has(c.set)) sets.set(c.set, { name: c.setName || c.set, owned: 0, total: 0 });
    const has = (owned?.get?.(c.id) || 0) > 0 ? 1 : 0;
    for (const x of [all, sets.get(c.set)]) { x.total++; x.owned += has; }
  }
  return { all, sets };
}

/**
 * Overall completion before and after a finished quest: of its set, or of the whole collection when it spans several
 * (`name` null). Only cards not owned in any finish count. → { name, from, to } or null when nothing changes.
 */
export function questTotal(q, state, totals, owned) {
  const add = [...state.missing.slice(0, state.need).map(m => m.card), ...state.coming].filter(c => !((owned?.get?.(c.id) || 0) > 0)).length;
  if (!add) return null;
  const codes = new Set(q.items.map(i => i.card.set));
  const base = (codes.size === 1 && totals.sets.get([...codes][0])) || totals.all;
  return { name: base.name, from: base.owned / base.total, to: (base.owned + add) / base.total };
}

/** What to buy now: the cheapest useful cards within the budget and the number of cards (null = no limit). → { buy, cost, owned, pct, done } */
export function purchasePlan(state, budget = null, max = null) {
  const buy = []; let cost = 0;
  for (const m of state.missing) {
    if (buy.length >= state.need || m.price == null || (max != null && buy.length >= max)) break;
    if (budget != null && cost + m.price > budget + EPS) break;
    buy.push(m); cost += m.price;
  }
  const owned = state.owned + state.coming.length + buy.length;
  return { buy, cost, owned, pct: state.target ? Math.min(1, owned / state.target) : 0, done: state.target > 0 && owned >= state.target };
}

/** Missing cards whose price fell over 7 days, the biggest fall first: [{ card, price, change }]. */
export function deals(cards, { owned, priceOf, changeOf, min = 0.3, drop = 10, limit = 40 }) {
  const out = [];
  for (const card of cards) {
    if ((owned.get(card.id) || 0) > 0) continue;
    const price = priceOf(card, false);
    if (price == null || price < min) continue;
    const change = changeOf(card);
    if (change != null && change <= -drop) out.push({ card, price, change });
  }
  return out.sort((a, b) => a.change - b.change).slice(0, limit);
}

/** Purchase prices noted on the copies of this month (€). */
export function spentThisMonth(copies, now = Date.now()) {
  const d = new Date(now);
  let sum = 0;
  for (const c of copies || []) {
    if (c.deleted || !(c.paid > 0)) continue;
    const at = new Date(c.paidAt || c.createdAt || 0);
    if (at.getFullYear() === d.getFullYear() && at.getMonth() === d.getMonth()) sum += c.paid;
  }
  return sum;
}

/** Budget left to spend now, postage included (null = no limit). */
export const budgetLeft = (prefs, copies, now) => (prefs.budget == null ? null
  : prefs.monthly ? Math.max(0, prefs.budget - spentThisMonth(copies, now) - orderedThisMonth(prefs.orders || [], copies, now)) : prefs.budget);
/** Of an amount, what goes to the cards once the share kept for postage is set aside (`shipping`: 0–0.9). */
export const forCards = (amount, shipping = 0) => (amount == null ? null : Math.floor(amount * (1 - shipping) * 100 + EPS) / 100);

/**
 * Picture of each quest: a card of the quest itself (a legend for the legends, an epic for the epics…), of the chosen
 * set when it has one, never twice on the page while there is a choice. → Map(quest id → card)
 */
export function questCovers(quests, set = null) {
  const used = new Set();
  const out = new Map();
  const look = (c) => { // the most telling pictures first: champions, units, spells…
    const kinds = cardValues(c, 't');
    return kinds.includes('champion') ? 0 : ({ unit: 1, legend: 2, spell: 3, gear: 4, battlefield: 5 }[c.type] ?? 6);
  };
  const subject = { start: 'legend', legends: 'legend', battlefields: 'battlefield' };
  const pick = (q) => {
    const cards = q.items.map(i => i.card);
    const rank = (c) => [
      used.has(c.id) ? 1 : 0,
      set && c.set !== set ? 1 : 0,
      subject[q.id] ? (c.type === subject[q.id] ? 0 : 1) : q.id === 'signatures' ? (isSignature(c) ? 0 : 1) : 0,
      q.id.startsWith('d:') ? cardValues(c, 'd').length : 0,
      look(c),
      -(RARITY_RANK[c.rarity] ?? -1),
    ];
    const cmp = (a, b) => { const x = rank(a); const y = rank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return compareCollector(a, b); };
    return [...cards].sort(cmp)[0];
  };
  // The quests with the fewest cards choose first
  for (const q of [...quests].sort((a, b) => a.items.length - b.items.length)) {
    const c = pick(q);
    if (c) { used.add(c.id); out.set(q.id, c); }
  }
  return out;
}

/**
 * Every quest one budget finishes together (null = no limit): the steps of the path first, in order, then the quest that
 * costs least on top of what is already in the basket, a card counting for all its quests. Foil quests are left out
 * (another copy of the same card), and so are those with a card without a price.
 * `max`: cards at most in the basket, as nobody buys hundreds of one-cent cards from one seller.
 * → { quests, buy: [{ card, price }], cost, left, next: { quest, ahead, rest, short, more } | null }: `next`, first step out of
 * reach, for the euros it lacks (`short`) or the cards over `max` (`more`);
 * `ahead`: its cards that fill the room left in the basket, `rest`: those to get afterwards.
 */
export function budgetPlan(path, others, ctx, budget = null, max = null) {
  const owned = new Map(ctx.owned); const buy = []; let cost = 0; const quests = [];
  const stateOf = (q) => questState(q, { ...ctx, owned });
  const fits = (s) => !s.unpriced && (max == null || buy.length + s.need <= max) && (budget == null || cost + s.cost <= budget + EPS);
  const take = (q, s) => {
    for (const m of s.missing.slice(0, s.need)) { buy.push(m); owned.set(m.card.id, 1); }
    cost += s.cost; quests.push(q);
  };
  const open = (list) => list.filter(q => !q.foil && q.items.length && questState(q, ctx).need > 0);
  let next = null;
  for (const q of open(path)) {
    const s = stateOf(q);
    if (!fits(s)) { next = { quest: q, state: s }; break; }
    take(q, s);
  }
  let rest = open(others); // those the basket already completes cost nothing: they come out first
  while (rest.length) {
    const best = rest.map(q => ({ q, s: stateOf(q) })).filter(x => fits(x.s)).sort((x, y) => x.s.cost - y.s.cost)[0];
    if (!best) break;
    take(best.q, best.s);
    rest = rest.filter(q => q !== best.q);
  }
  // Room left in the basket: a head start on the next step
  let ahead = 0;
  if (next) {
    const s = stateOf(next.quest);
    for (const m of s.missing.slice(0, s.need)) {
      if (m.price == null || (max != null && buy.length >= max) || (budget != null && cost + m.price > budget + EPS)) break;
      buy.push(m); owned.set(m.card.id, 1); cost += m.price; ahead++;
    }
  }
  const left = budget == null ? null : Math.max(0, budget - cost);
  const after = next && stateOf(next.quest);
  return { quests, buy, cost, left, next: after?.need > 0 && !after.unpriced
    ? { quest: next.quest, ahead, rest: after.need, short: budget == null ? 0 : Math.max(0, after.cost - left), more: max == null ? 0 : Math.max(0, buy.length + after.need - max) } : null };
}

// ─── Orders: [{ id, foil, price, at }], kept with the choices ─────────────
const arrived = (o, { owned, ownedFoil }) => ((o.foil ? ownedFoil : owned)?.get?.(o.id) || 0) > 0;
const sameMonth = (a, b) => { const x = new Date(a); const y = new Date(b); return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth(); };
/** Orders still on their way: a card that reached the collection, scanned or added by hand, leaves the list by itself. */
export const pendingOrders = (orders, ctx) => orders.filter(o => !arrived(o, ctx));
/** Orders worth keeping: on their way, or of this month (they count in the monthly budget). */
export const keptOrders = (orders, ctx, now = Date.now()) => orders.filter(o => !arrived(o, ctx) || sameMonth(o.at, now));
/** `ordered` of questState. */
export const orderKeys = (orders) => new Set(orders.map(o => (o.foil ? `${o.id}|foil` : o.id)));
/** Estimated price of this month's orders; a card whose purchase price is noted already counts in spentThisMonth. */
export function orderedThisMonth(orders, copies, now = Date.now()) {
  const noted = new Set((copies || []).filter(c => !c.deleted && c.paid > 0).map(c => c.cardId));
  return orders.reduce((s, o) => s + (sameMonth(o.at, now) && !noted.has(o.id) ? o.price || 0 : 0), 0);
}

// ─── Choices kept on this device ───────────────────────────────────────────
export const QUESTS_KEY = 'riftmancer.quests';
export const BUDGETS = [5, 10, 25, 50];
/** Shares of the budget that can be kept for postage: a guess the user sets, no seller's fees are known. */
export const SHIPPING_SHARES = [0, 0.2, 0.4];
/** Cards at most in one purchase (null = no limit), and the least a card is counted: cent cards are not worth it alone. */
export const MAX_CARDS = [30, 60, 120, null];
export const PRICE_FLOORS = [0, 0.05, 0.1, 0.2];
export const DEFAULT_QUEST_PREFS = { set: null, budget: 10, monthly: false, shipping: 0.2, maxCards: 60, floor: 0.1, orders: [], champion: null, artist: null, trophy: null, free: [] };

export function cleanQuestPrefs(v) {
  if (!v || typeof v !== 'object') return { ...DEFAULT_QUEST_PREFS, orders: [], free: [] };
  const str = (x) => (typeof x === 'string' && x ? x : null);
  const arr = (x) => (Array.isArray(x) ? x.filter(s => typeof s === 'string') : []);
  return {
    set: str(v.set),
    budget: v.budget === null ? null : Number(v.budget) > 0 ? Number(v.budget) : DEFAULT_QUEST_PREFS.budget,
    monthly: v.monthly === true,
    shipping: SHIPPING_SHARES.includes(v.shipping) ? v.shipping : DEFAULT_QUEST_PREFS.shipping,
    maxCards: MAX_CARDS.includes(v.maxCards) ? v.maxCards : DEFAULT_QUEST_PREFS.maxCards,
    floor: PRICE_FLOORS.includes(v.floor) ? v.floor : DEFAULT_QUEST_PREFS.floor,
    orders: (Array.isArray(v.orders) ? v.orders : []).filter(o => o && str(o.id)).map(o => ({ id: o.id, foil: o.foil === true, price: Number(o.price) || 0, at: Number(o.at) || 0 })),
    champion: str(v.champion), artist: str(v.artist), trophy: str(v.trophy),
    free: (Array.isArray(v.free) ? v.free : []).filter(f => f && str(f.id)).map(f => ({
      id: f.id, name: String(f.name || ''), sets: arr(f.sets), d: arr(f.d), t: arr(f.t), r: arr(f.r), text: String(f.text || ''), foil: f.foil === true, baseOnly: f.baseOnly !== false,
    })),
  };
}

export function loadQuestPrefs() {
  try { return cleanQuestPrefs(JSON.parse(localStorage.getItem(QUESTS_KEY) || 'null')); } catch { return cleanQuestPrefs(null); }
}
export function saveQuestPrefs(v) {
  try { localStorage.setItem(QUESTS_KEY, JSON.stringify(v)); } catch { /* private mode */ }
}
