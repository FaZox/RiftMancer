// @ts-check
/**
 * Pure logic of the « Souhaits · Grand livre » page (PC and phone): the wish
 * rows with their status, the five statuses of the filter panel, the filters,
 * the sorts, the basket of what is left to buy, the geometry of the price-alert
 * gauge, and the text copied / sent to Cardmarket. Tested under Node
 * (tests/wishlistView.test.mjs).
 *
 * A row is one wish record enriched: { id, cardId, cardData, want, owned,
 * missing, done, unit, cost, maxPrice, hit, near, ratio, priority, createdAt,
 * ch7 }.
 */

import { t } from './i18n.js';
import { priceEstimate, unitPrice, priceChange, priceRef } from './prices.js';
import { compareCollector, setRank } from './catalogOrder.js';
import { cardmarketName } from './cardmarket.js';
import { normText } from './valueView.js';

/** Priority of a wish record: 1 | 2 | 3, absent = 2 (« Bientôt »). */
export const priorityOf = (item) => (item?.priority === 1 || item?.priority === 3 ? item.priority : 2);

/**
 * The wish records → rows. Cards missing from the catalogue are ignored.
 * `unit` (Cardmarket reference price), `ch7` (7-day change, %): null without
 * prices. `hit`: left to buy, alert set and price at or below the alert.
 */
export function wishRows(items, { copies = [], ownedByCard = null, prices = null, getCardData } = /** @type {any} */ ({})) {
  const purchases = new Map();
  for (const c of copies) {
    if (c.deleted) continue;
    if (!purchases.has(c.cardId)) purchases.set(c.cardId, []);
    purchases.get(c.cardId).push(c);
  }
  const out = [];
  for (const it of items || []) {
    if (it.deleted) continue;
    const cardData = getCardData?.(it.cardId);
    if (!cardData) continue;
    const want = Math.max(0, it.quantity | 0);
    const owned = ownedByCard?.get(it.cardId) || 0;
    const missing = Math.max(0, want - owned);
    const done = want > 0 && missing === 0;
    const unit = prices ? unitPrice(prices, it.cardId, false, priceRef()) : null;
    const ch7 = prices ? priceChange(prices, it.cardId, 7, priceRef()) : null;
    const maxPrice = it.maxPrice > 0 ? it.maxPrice : null;
    const ratio = unit != null && maxPrice != null ? unit / maxPrice : null;
    const hit = !done && maxPrice != null && unit != null && unit <= maxPrice;
    const near = !done && !hit && ratio != null && ratio <= 1.15;
    out.push({
      id: it.id, cardId: it.cardId, cardData, want, owned, missing, done,
      unit, cost: unit != null ? unit * missing : null,
      maxPrice, hit, near, ratio, priority: priorityOf(it),
      createdAt: it.createdAt || 0, ch7,
      savings: wishSavings(purchases.get(it.cardId), it.createdAt, maxPrice, Math.min(owned, want)),
    });
  }
  return out;
}

/** The five statuses of the filter panel (one active at a time). */
export const WISH_STATUSES = [
  { id: 'todo', label: t('souhaits.a_obtenir'), color: '#ff8a80', match: (r) => r.missing > 0 },
  { id: 'hit', label: t('souhaits.sous_mon_prix'), color: 'var(--ok)', match: (r) => r.hit },
  { id: 'noal', label: t('souhaits.sans_alerte'), color: 'var(--r5)', match: (r) => r.missing > 0 && r.maxPrice == null },
  { id: 'done', label: t('souhaits.obtenues'), color: 'var(--g4)', match: (r) => r.done },
  { id: 'all', label: t('meta.tout'), color: 'var(--r4)', match: () => true },
];

export const matchStatus = (row, id) => (WISH_STATUSES.find(s => s.id === id) || WISH_STATUSES[0]).match(row);

/** The counts shown next to each status. */
export function statusCounts(rows) {
  const out = {};
  for (const s of WISH_STATUSES) out[s.id] = (rows || []).filter(r => s.match(r)).length;
  return out;
}

const defaultNameOf = (r) => r.cardData?.name || '';

/**
 * The full filter: one status, the set and domain toggles, the priority, and
 * the search on the full name (FR and EN), the set and the collector number,
 * without accents.
 */
export function filterWishRows(rows, { status = 'todo', sets = [], domains = [], priority = 0, query = '', nameOf = defaultNameOf } = /** @type {any} */ ({})) {
  const q = normText(query).trim();
  const setSel = sets?.length ? new Set(sets) : null;
  const domSel = domains?.length ? new Set(domains) : null;
  return (rows || []).filter((r) => {
    if (!matchStatus(r, status)) return false;
    const c = r.cardData || {};
    if (setSel && !setSel.has(c.set)) return false;
    if (domSel) {
      const ds = (c.domains?.length ? c.domains : (c.domain ? [c.domain] : [])).filter(Boolean);
      if (!ds.some(d => domSel.has(d))) return false;
    }
    if (priority && r.priority !== priority) return false;
    if (q) {
      const num = String(c.collectorNumber ?? c.code ?? '').replace('/', ' ');
      const hay = `${normText(nameOf(r))} ${normText(c.nameEn)} ${normText(c.name)} ${normText(c.setName)} ${normText(c.set)} ${normText(num)}`;
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

/** The sorts of the results bar (« sans valeur » at the end). */
export const WISH_SORTS = [
  { id: 'prio', label: t('souhaits.priorite'), cmp: (a, b) => (b.priority - a.priority) || ((b.unit ?? -1) - (a.unit ?? -1)) },
  { id: 'near', label: t('souhaits.plus_proche_de_l_alerte'), cmp: (a, b) => (a.ratio ?? Infinity) - (b.ratio ?? Infinity) },
  { id: 'price', label: t('souhaits.prix_decroissant'), cmp: (a, b) => (b.unit ?? -1) - (a.unit ?? -1) },
  { id: 'num', label: t('cartes.numero'), cmp: (a, b) => compareCollector(a.cardData, b.cardData) },
  { id: 'added', label: t('cartes.ajout_recent'), cmp: (a, b) => (b.createdAt - a.createdAt) },
];

export function sortWishRows(rows, id = 'prio') {
  const s = WISH_SORTS.find(x => x.id === id) || WISH_SORTS[0];
  return [...(rows || [])].sort(s.cmp);
}

/** The sets present in the wishes, in catalogue order (filter panel). */
export function wishSets(rows) {
  return [...new Set((rows || []).map(r => r.cardData?.set).filter(Boolean))]
    .sort((a, b) => (setRank(a) - setRank(b)) || String(a).localeCompare(String(b)));
}

/** The basket of the visible rows: what is left to buy ({ count, total, items }). */
export function wishBasket(rows) {
  const items = [];
  let count = 0;
  for (const r of rows || []) {
    if (r.done || r.missing <= 0) continue;
    count += r.missing;

    items.push({ cardData: r.cardData, quantity: r.missing });
  }
  const estimate = priceEstimate(rows, r => r.unit, r => r.missing);
  return { count, total: estimate.value, items, ...estimate };
}

/**
 * Geometry of the price-alert gauge: { max, targetPct, curPct, hit, gap }, or
 * null without an alert. Scale max = max(price, alert) × 1,35 ; green zone from
 * 0 to the alert, 2 px green mark at the alert, hexagonal cursor at the price.
 */
export function gaugeGeometry(unit, maxPrice) {
  if (!(maxPrice > 0)) return null;
  const max = Math.max(unit ?? 0, maxPrice) * 1.35;
  return {
    max,
    targetPct: (maxPrice / max) * 100,
    curPct: ((unit ?? 0) / max) * 100,
    hit: unit != null && unit <= maxPrice,
    gap: unit != null ? unit - maxPrice : null,
  };
}

/** Alert price from a discount on the current price (« −10 % »…), rounded to the cent, ≥ 0,01 €. */
export function alertFromDiscount(unit, pct) {
  if (unit == null || !(unit > 0)) return null;
  return Math.max(0.01, Math.round(unit * (1 - pct) * 100) / 100);
}

/** The copied / Cardmarket list: one « 2 Jinx, Demolitionist » line per name. */
export function wishText(items) {
  const byName = new Map();
  for (const { cardData, quantity } of items || []) {
    if (!cardData || !(quantity > 0)) continue;
    const n = cardmarketName(cardData);
    byName.set(n, (byName.get(n) || 0) + quantity);
  }
  return [...byName].map(([n, q]) => `${q} ${n}`).join('\n');
}

/** localStorage key of the remembered status / filters / sort. */
export const WISH_VIEW_KEY = 'riftmancer.wishView';
export const DEFAULT_WISH_VIEW = { status: 'todo', sets: [], domains: [], priority: 0, query: '', sort: 'prio' };

export function loadWishView() {
  try {
    const v = JSON.parse(localStorage.getItem(WISH_VIEW_KEY) || 'null');
    if (!v || typeof v !== 'object') return { ...DEFAULT_WISH_VIEW };
    return {
      status: WISH_STATUSES.some(s => s.id === v.status) ? v.status : DEFAULT_WISH_VIEW.status,
      sets: Array.isArray(v.sets) ? v.sets.filter(s => typeof s === 'string') : [],
      domains: Array.isArray(v.domains) ? v.domains.filter(s => typeof s === 'string') : [],
      priority: v.priority === 1 || v.priority === 3 ? v.priority : 0,
      query: typeof v.query === 'string' ? v.query : '',
      sort: WISH_SORTS.some(s => s.id === v.sort) ? v.sort : DEFAULT_WISH_VIEW.sort,
    };
  } catch { return { ...DEFAULT_WISH_VIEW }; }
}

export function saveWishView(v) {
  try {
    localStorage.setItem(WISH_VIEW_KEY, JSON.stringify({
      status: v.status, sets: v.sets, domains: v.domains, priority: v.priority, query: v.query, sort: v.sort,
    }));
  } catch { /* private mode */ }
}

export function wishSavings(copies, since, target, limit) {
  if (!copies?.length || !since || !(target > 0) || !limit) return null;
  const start = new Date(since);
  const day = new Date(start).setHours(0, 0, 0, 0);
  const entries = copies.map(c => ({
    time: c.paidAt ? Date.parse(c.paidAt + 'T00:00:00') : +new Date(c.createdAt || 0),
    dated: !!c.paidAt, paid: c.paid,
  })).sort((a, b) => a.time - b.time).slice(0, limit);
  let cents = 0;
  for (const e of entries) {
    if (e.time >= (e.dated ? day : +start) && e.paid > 0) cents += Math.round(target * 100) - Math.round(e.paid * 100);
  }
  return cents > 0 ? cents / 100 : null;
}
