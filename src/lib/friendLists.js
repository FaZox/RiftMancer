// @ts-check
import { t, locale } from './i18n.js';
import { groupKey } from './cardsBrowser.js';
/**
 * Between friends, without a server (lot 10). Each one exports a small file
 * with his doubles and his wishes — card ids and quantities only: no purchase
 * prices, no locations, no notes — and drops it where he likes (Drive,
 * message…). The friend imports it in « Amis »: one entry per person (a
 * `people` record, synced like the others), replaced at each new import.
 * Nothing is ever sent by the app.
 */
export const LIST_FORMAT = 'riftbound-liste';
export const LIST_VERSION = 1;
const MAX_ENTRIES = 5000;
const MAX_QTY = 99;
const CARD_ID = /^[a-z0-9]{2,5}-[a-z0-9*]{1,6}(-[a-z0-9*-]{1,20})?$/;

// « Garder N exemplaires par carte, le reste est échangeable » (shared with Mes doubles)
export const KEEP_KEY = 'riftbound_trade_threshold';
export function readKeep(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(KEEP_KEY);
    const keep = Number(raw);
    return raw != null && Number.isInteger(keep) && keep >= 0 ? keep : 3;
  } catch { return 3; }
}
// A stable random id of this collection, so that a friend's new list replaces the old one
const MY_ID_KEY = 'rb.friends.myId';
export function myListId(storage = globalThis.localStorage) {
  let id = null;
  try { id = storage?.getItem(MY_ID_KEY); } catch { /* ignore */ }
  if (!id) {
    id = Array.from({ length: 16 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
    try { storage?.setItem(MY_ID_KEY, id); } catch { /* ignore */ }
  }
  return id;
}

/** Copies owned per card (all languages, finishes, places). */
export function ownedByCard(stacks) {
  const m = new Map();
  for (const s of stacks) m.set(s.cardData.id, (m.get(s.cardData.id) || 0) + s.quantity);
  return m;
}

/**
 * Copies owned per card, ALL its printings together (the oracle link, like the
 * variants grouping — PLAN-tournois-monde § 5.3, décision § 11 Q1 : a card
 * owned as an alternative art / promo printing counts as owned).
 * → Map<groupKey, n> (groupKey = src/lib/cardsBrowser.js).
 */
export function ownedByOracle(stacks) {
  const m = new Map();
  for (const s of stacks) {
    const k = groupKey(s.cardData);
    m.set(k, (m.get(k) || 0) + s.quantity);
  }
  return m;
}

/** Copies in my hands per card: owned, minus those lent to someone (`loanId`). */
export function inHandByCard(stacks) {
  return ownedByCard(stacks.filter(s => !s.loanId));
}

/**
 * My doubles: what is above `keep` copies of a card, but only copies in my
 * hands — a card lent to a friend can't be traded away, but it still counts
 * in the kept copies since it comes back (keep 3 : 5 owned, 2 lent → 2 ;
 * 5 owned, 4 lent → 1 ; all lent → 0).
 */
export function spareCards(stacks, keep = 3) {
  const inHand = inHandByCard(stacks.filter(s => !s.deckId));
  return [...ownedByCard(stacks)]
    .map(([cardId, n]) => ({ cardId, quantity: Math.min(n - keep, inHand.get(cardId) || 0) }))
    .filter(s => s.quantity > 0);
}

/** My wishes still missing: wanted minus owned. */
export function missingWishes(wishItems, owned) {
  return wishItems
    .map(w => ({ cardId: w.cardId, quantity: (w.quantity || 1) - (owned.get(w.cardId) || 0) }))
    .filter(w => w.quantity > 0);
}

/** The file content I give to my friends. */
export function buildMyList({ name, stacks, wishItems, keep = 3, id, now = Date.now() }) {
  const sorted = (l) => [...l].sort((a, b) => a.cardId.localeCompare(b.cardId));
  return {
    format: LIST_FORMAT, version: LIST_VERSION, id, name: (name || '').trim().slice(0, 40), exportedAt: now,
    haves: sorted(spareCards(stacks, keep)),
    wants: sorted(missingWishes(wishItems, ownedByCard(stacks))),
  };
}

export function listFileName(name, now = Date.now()) {
  const slug = (name || 'ami').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ami';
  return `liste-riftbound-${slug}-${new Date(now).toISOString().slice(0, 10)}.json`;
}

const fail = (msg) => { throw new Error(msg); };
function entries(raw, what) {
  if (!Array.isArray(raw)) fail(t('cercle.fichier_incomplet_manquants', { what }));
  if (raw.length > MAX_ENTRIES) fail(t('cercle.fichier_trop_grand'));
  const byCard = new Map();
  for (const e of raw) {
    const q = Math.floor(Number(e?.quantity));
    if (typeof e?.cardId !== 'string' || !CARD_ID.test(e.cardId) || !(q >= 1)) continue; // a bad line is skipped
    byCard.set(e.cardId, Math.min(MAX_QTY, (byCard.get(e.cardId) || 0) + q));
  }
  return [...byCard].map(([cardId, quantity]) => ({ cardId, quantity }));
}

/** A friend's file → { id, name, exportedAt, haves, wants }; throws a French message when it is not one. */
export function parseFriendList(text) {
  let o;
  try { o = JSON.parse(text); } catch { fail(t('cercle.ce_fichier_n_est_pas_une')); }
  if (o?.format !== LIST_FORMAT) fail(t('cercle.ce_fichier_n_est_pas_une'));
  if (!(o.version >= 1)) fail(t('cercle.version_de_liste_inconnue'));
  if (o.version > LIST_VERSION) fail(t('cercle.cette_liste_vient_d_une_version'));
  const name = typeof o.name === 'string' ? o.name.trim().slice(0, 40) : '';
  return {
    id: typeof o.id === 'string' ? o.id.slice(0, 40) : null,
    name,
    exportedAt: Number.isFinite(o.exportedAt) ? o.exportedAt : null,
    haves: entries(o.haves, 'doubles'),
    wants: entries(o.wants, 'souhaits'),
  };
}

/**
 * Where a list goes: the person who sent the same list id before, else the
 * person of the same name (ignoring case and accents), else a new person.
 * Returns the fields to save (an update keeps the person's id and note).
 */
export function personForList(people, list, fallbackName = 'Ami') {
  const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
  const found = (list.id && people.find(p => p.list?.id === list.id))
    || (list.name && people.find(p => norm(p.name) === norm(list.name)));
  const stored = { id: list.id, at: list.exportedAt, importedAt: Date.now(), haves: list.haves, wants: list.wants };
  return found
    ? { record: { ...found, list: stored }, created: false }
    : { record: { name: list.name || fallbackName, note: '', list: stored }, created: true };
}

const normName = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/**
 * One « latest list » per friend, whatever the file: the list imported in
 * Échanges (`people[].list`) or the sceau received in the Cercle (doubles +
 * wishes), the newer of the two. A sceau goes to the person whose list has
 * the same id (both files carry the sender's myListId), else the same name.
 * Sceaux matching nobody come last, without personId.
 * → [{ kind: 'liste' | 'sceau', id, name, personId, exportedAt, doubles, wishes }]
 * (`id` / `name` / `exportedAt` / `doubles` : the shape lendersFor reads).
 */
export function friendSources(people = [], sceaux = []) {
  const used = new Set();
  const out = [];
  for (const p of people) {
    const seal = sceaux.find(s => !used.has(s) && ((s.id && p.list?.id === s.id) || (s.name && normName(s.name) === normName(p.name))));
    if (seal) used.add(seal);
    const a = seal && { kind: 'sceau', id: seal.id, exportedAt: seal.exportedAt || 0, doubles: seal.doubles || [], wishes: seal.wishes || [] };
    const b = p.list && { kind: 'liste', id: p.list.id, exportedAt: p.list.at || 0, doubles: p.list.haves || [], wishes: p.list.wants || [] };
    const best = a && b ? (a.exportedAt >= b.exportedAt ? a : b) : (a || b);
    if (best) out.push({ ...best, id: best.id || p.id, name: p.name, personId: p.id });
  }
  for (const s of sceaux) {
    if (!used.has(s)) out.push({ kind: 'sceau', id: s.id, name: s.name || '', personId: null, exportedAt: s.exportedAt || 0, doubles: s.doubles || [], wishes: s.wishes || [] });
  }
  return out;
}

/** A source of friendSources in the list shape tradeMatches reads. */
export const asList = (src) => ({ haves: src?.doubles || [], wants: src?.wishes || [] });

/**
 * What can be traded with a friend:
 *   forMe   his doubles that are on my wish list (up to what I still miss)
 *   forThem my doubles that are on his wish list (up to what he wants)
 */
export function tradeMatches(friendList, myStacks, myWishItems, keep = 3, spares = spareCards(myStacks, keep)) {
  const owned = ownedByCard(myStacks);
  const myWants = new Map(missingWishes(myWishItems, owned).map(w => [w.cardId, w.quantity]));
  const meet = (offer, want) => {
    const found = new Map();
    for (const { cardId, quantity } of offer) {
      const current = found.get(cardId) ?? 0;
      const canMove = Math.min(quantity, (want.get(cardId) ?? 0) - current);
      if (canMove > 0) found.set(cardId, current + canMove);
    }
    return [...found].map(([cardId, quantity]) => ({ cardId, quantity }));
  };
  return {
    forMe: meet(friendList?.haves || [], myWants),
    forThem: meet(spares, new Map((friendList?.wants || []).map(w => [w.cardId, w.quantity]))),
  };
}

export const count = (items) => items.reduce((n, i) => n + i.quantity, 0);
export const itemsValue = (items, priceOf) => items.reduce((v, i) => v + (priceOf(i.cardId) || 0) * i.quantity, 0);

/** Calculator: the gap between both sides; fair under 10 % of the bigger side. */
export function tradeGap(give, get) {
  const diff = get - give;
  const big = Math.max(give, get);
  const share = big > 0 ? Math.abs(diff) / big : 0;
  return { diff, share, fair: share < 0.1 };
}

/** « liste du 12 nov. » */
export function listDate(at, kind = 'liste') {
  const date = at && new Date(at).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  if (kind === 'sceau') return date ? t('cercle.sceau_du', { date }) : t('cercle.sceau_sans_date');
  return date ? t('cercle.liste_du', { date }) : t('cercle.liste_sans_date');
}
