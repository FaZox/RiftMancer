// @ts-check
/**
 * Catalog of the sealed products (public/data/sealed-catalog.json, built by
 * scripts/build-sealed-catalog.mjs) and their Cardmarket prices (prices.sealed /
 * prices.sealedHist, built in priceBuilder.js and electron/prices.cjs).
 * Pure functions + one hook; see docs/dev/stockage-prix.md.
 */
import { useEffect, useState } from 'react';
import { priceRef } from './prices.js';
import { setColor } from './setColors.js';
import { initSealedImages } from './sealedImages.js';

/** @typedef {{ kind: string, set: string|null, name: string, nameFr: string|null, msrp: number|null, badges: string[], lang: string|null, dateAdded: string|null, contents: any }} SealedProduct */

/** Row of prices.sealed: [trend, low, avg7, avg30]. */
const REF_COL = { trend: 0, low: 1, avg7: 2 };

/** Box color per set (the ones the app has no color for in setColors.js, and the gold/cyan of the Vault). */
export const SEALED_SET_COLORS = {
  OGN: 'rgb(var(--p-gold-400))',
  SFD: 'rgb(var(--p-cyan-400))',
  ARC: '#7aa2ff',
};
export function sealedSetColor(set) {
  return SEALED_SET_COLORS[String(set || '').toUpperCase()] || setColor(set);
}

/** @type {Promise<Record<string, SealedProduct>>|null} */
let cache = null;

/** { <idProduct>: product } — fetched once, kept in memory ({} when unreachable). */
export function loadSealedCatalog() {
  cache ??= fetch('data/sealed-catalog.json')
    .then(r => (r.ok ? r.json() : { products: {} }))
    .then(j => j?.products || {})
    .then(p => { initSealedImages(p); return p; }) // photos present (public/sealed), probed once
    .catch(() => ({}));
  return cache;
}

/** The `products` map of a catalog, whether given whole ({ version, products }) or already unwrapped. */
function productsOf(catalog) {
  return catalog?.products && typeof catalog.products === 'object' ? catalog.products : (catalog || {});
}

/** Price of a sealed product in the reference price (trend, low, avg7), null when it has none. */
export function sealedPrice(prices, idProduct, ref = priceRef()) {
  const row = prices?.sealed?.[idProduct];
  if (!row) return null;
  return row[REF_COL[ref] ?? 0] ?? row[0] ?? null;
}

/** [{ d: 'YYYY-MM-DD', v }] — the trend history of a product, for PriceChart. */
export function sealedHistory(prices, idProduct) {
  const h = prices?.sealedHist;
  const row = h?.sealed?.[idProduct];
  if (!row) return [];
  return h.days.map((d, i) => ({ d, v: row[i] })).filter(p => p.v != null);
}

/**
 * Movement over `days` days, in % (trend vs the app's own history); null when the
 * history does not go back far enough (one day of tolerance), like priceChange.
 */
export function sealedChange(prices, idProduct, days = 7, today = Date.now()) {
  const now = sealedPrice(prices, idProduct, 'trend');
  if (!now) return null;
  const hist = sealedHistory(prices, idProduct);
  if (!hist.length) return null;
  const limit = new Date(today - (days - 1) * 86400000).toISOString().slice(0, 10);
  let base = null;
  for (const x of hist) if (x.d <= limit) base = x;
  if (!base?.v) return null;
  return ((now - base.v) / base.v) * 100;
}

const LANG_WORD = /^(french|chinese|japanese|german|spanish|italian|korean|portuguese|russian)$/i;
const flat = (n) => String(n).replace(/:/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const LANG_SUFFIX = /\s*\(([^)]*)\)\s*$/;
const productsMap = (catalog) => (catalog?.products && typeof catalog.products === 'object' ? catalog.products : (catalog || {}));

/**
 * Language versions (« Origins Booster Box (French) », « … (Chinese, Jumbo) ») grouped under the English product
 * of the same set and kind. → { baseOf: { <variant id>: <base id> }, variantsOf: { <base id>: [{ id, lang, label }] } }.
 * A language version without an English equivalent is not a variant (it stays a product of its own).
 */
export function sealedLangGroups(catalog) {
  const products = productsMap(catalog);
  const bases = new Map();
  const parts = (p) => {
    const m = String(p.name || '').match(LANG_SUFFIX);
    const bits = m ? m[1].split(',').map(x => x.trim()) : [];
    return m && bits.some(b => LANG_WORD.test(b)) ? { base: flat(String(p.name).replace(LANG_SUFFIX, '')), extra: bits.filter(b => !LANG_WORD.test(b)) } : null;
  };
  for (const [id, p] of Object.entries(products)) if (p && !p.lang && !parts(p)) bases.set(`${p.set}|${p.kind}|${flat(p.name)}`, id);
  const baseOf = {}; const variantsOf = {};
  for (const [id, p] of Object.entries(products)) {
    if (!p?.lang) continue;
    const x = parts(p);
    let base = x && bases.get(`${p.set}|${p.kind}|${x.base}`);
    if (x && !base) { // « Origins Case (French) » ↔ « Origins Case (6x Booster Box) » : the only English product starting with the same name
      const pre = `${p.set}|${p.kind}|${x.base}`;
      const hits = [...bases.entries()].filter(([k]) => k.startsWith(pre));
      if (hits.length === 1) base = hits[0][1];
    }
    if (!base) continue;
    baseOf[id] = base;
    (variantsOf[base] ||= []).push({ id, lang: p.lang, label: [p.lang, ...x.extra].join(' · ') });
  }
  return { baseOf, variantsOf };
}

/**
 * Cardmarket product to price a copy with: the version in its language when there is exactly one
 * (Chinese has two boosters: the choice stays as it is), the English product for « EN ».
 */
export function productInLang(catalog, id, lang) {
  const { baseOf, variantsOf } = sealedLangGroups(catalog);
  const base = baseOf[id] || String(id);
  if (!lang) return String(id);
  if (lang === 'EN') return base;
  const same = (variantsOf[base] || []).filter(v => v.lang === lang);
  if (same.some(v => v.id === String(id))) return String(id);
  return same.length === 1 ? same[0].id : base;
}

/** The catalog without the language versions that have an English equivalent. */
export function sealedMainProducts(catalog) {
  const products = productsMap(catalog);
  const { baseOf } = sealedLangGroups(products);
  return Object.fromEntries(Object.entries(products).filter(([id]) => !baseOf[id]));
}

/** idProduct of the products Cardmarket lists (prices.sealed) that the local catalog does not have yet. */
export function newSealedProducts(prices, catalog) {
  const known = productsOf(catalog);
  return Object.keys(prices?.sealed || {}).filter(id => !known[id]);
}

/** { catalog, loading } — the catalog ({ <idProduct>: product }), {} while loading. */
export function useSealedCatalog() {
  const [state, setState] = useState({ catalog: /** @type {Record<string, SealedProduct>} */ ({}), loading: true });
  useEffect(() => {
    let alive = true;
    loadSealedCatalog().then(catalog => { if (alive) setState({ catalog, loading: false }); });
    return () => { alive = false; };
  }, []);
  return state;
}

const HOW_ORDER = { garanti: 0, promo: 1, hasard: 2 };
const setOfCard = (cardId) => (/^([A-Za-z0-9]+)-/.exec(String(cardId || ''))?.[1] || '').toUpperCase();

/**
 * Produits du catalogue où l'on peut trouver une carte (variantes comprises, via `oracleOf(cardId)`) :
 * `garanti` (dans la decklist, n = exemplaires), `promo` (dans les promos), `hasard` (booster du set de la carte).
 * Sans versions de langue, et au hasard le seul booster ordinaire (ni sous blister, ni promo) quand il existe.
 * @param {string} cardId
 * @param {any} catalog
 * @param {(cardId: string) => string} oracleOf
 * @returns {{ idProduct: string, how: 'garanti'|'hasard'|'promo', n: number }[]}
 */
export function productsForCard(cardId, catalog, oracleOf = (id) => id) {
  const key = oracleOf(cardId);
  const set = setOfCard(cardId);
  const out = [];
  const products = sealedMainProducts(catalog);
  for (const [idProduct, p] of Object.entries(products)) {
    const c = p.contents || {};
    const n = (c.decklist || []).filter(e => oracleOf(e.cardId) === key).reduce((s, e) => s + Math.max(0, e.n | 0), 0);
    if (n > 0) { out.push({ idProduct, how: 'garanti', n }); continue; }
    const promo = (c.promos || []).filter(e => oracleOf(typeof e === 'string' ? e : e.cardId) === key).length;
    if (promo) { out.push({ idProduct, how: 'promo', n: promo }); continue; }
    if (c.random?.set && String(c.random.set).toUpperCase() === set) out.push({ idProduct, how: 'hasard', n: 0 });
  }
  const plain = (x) => x.how === 'hasard' && products[x.idProduct].kind === 'booster' && !/sleeved|promo|commemorative|replacement/i.test(products[x.idProduct].name || '');
  const kept = out.some(plain) ? out.filter(x => x.how !== 'hasard' || plain(x)) : out;
  return kept.sort((a, b) => HOW_ORDER[a.how] - HOW_ORDER[b.how] || (b.n - a.n));
}
