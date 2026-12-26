// @ts-check
/**
 * Produits scellés (boosters, displays, coffrets, decks…) — L7 + Chambre forte (lot B).
 * Enregistrements synchronisés (collection « sealed ») :
 *   { id, kind, set, name, qty, paid, paidAt, value, sealedNote, cmProductId, lang, condition, location,
 *     fees, status, deposit, dueAt, targetPrice, wanted, createdAt, updatedAt, deleted }
 * paid = prix d'achat unitaire (€) ; value = valeur unitaire manuelle (€), utilisée seulement sans prix Cardmarket.
 * Sorties de stock (collection « sealed_exits ») : voir exitOne / realizedGain.
 */
import { sealedPrice } from './sealedCatalog.js';
import { toDisplay, fromDisplay } from './currency.js';

export const SEALED_KINDS = ['booster', 'display', 'coffret', 'starter', 'autre', 'deck', 'kit', 'vault', 'bundle'];
export const SEALED_CONDITIONS = ['intact', 'abime', 'ouvert-garde'];
export const SEALED_STATUSES = ['stock', 'preorder'];
export const SEALED_EXIT_KINDS = ['vendu', 'echange', 'offert', 'ouvert'];

const num = (v) => { const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null; };
/** Montant stocké (euros) → texte d'un champ, dans la devise d'affichage. */
export const moneyText = (eur) => (eur ? String(toDisplay(Number(eur))).replace('.', ',') : '');
/** Texte d'un champ (devise d'affichage) → euros ; champ non touché : la valeur d'origine, sans dérive. */
export function moneyValue(text, initialEur = null) {
  if (initialEur && String(text) === moneyText(initialEur)) return Number(initialEur);
  const v = num(text);
  return v == null ? null : num(fromDisplay(v));
}

const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null);

/** Champs d'un produit nettoyés (jamais d'id ni de dates : useRecords s'en charge). */
export function normalizeSealed(f = {}) {
  const pid = Math.floor(Number(f.cmProductId));
  const lang = String(f.lang || '').trim().toUpperCase().slice(0, 4);
  return {
    kind: SEALED_KINDS.includes(f.kind) ? f.kind : 'autre',
    set: String(f.set || '').trim().toUpperCase().slice(0, 12),
    name: String(f.name || '').trim().slice(0, 80),
    qty: Math.max(0, Math.min(9999, Math.floor(Number(f.qty)) || 0)),
    paid: num(f.paid),
    paidAt: day(f.paidAt),
    value: num(f.value),
    sealedNote: String(f.sealedNote || '').trim().slice(0, 300),
    cmProductId: Number.isFinite(pid) && pid > 0 ? pid : null,
    lang: lang || null,
    condition: SEALED_CONDITIONS.includes(f.condition) ? f.condition : 'intact',
    location: String(f.location || '').trim().slice(0, 60),
    fees: num(f.fees),
    status: SEALED_STATUSES.includes(f.status) ? f.status : 'stock',
    deposit: num(f.deposit),
    dueAt: day(f.dueAt),
    targetPrice: num(f.targetPrice),
    wanted: f.wanted === true || f.wanted === 'true',
  };
}

/** Un produit est valide s'il a un nom. */
export const isValidSealed = (f) => !!String(f?.name || '').trim();

/** Valeur unitaire : prix Cardmarket du produit, sinon valeur saisie, sinon null. */
export function sealedUnitValue(item, prices) {
  const p = item?.cmProductId ? sealedPrice(prices, item.cmProductId) : null;
  if (p != null) return p;
  const v = Number(item?.value);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** Totaux des produits en stock (hors supprimés, précommandes et quantité 0) : investi, valeur, nombre. */
export function sealedTotals(items = [], prices = null) {
  let invested = 0; let value = 0; let count = 0; let lines = 0;
  for (const s of items) {
    if (!s || s.deleted || s.status === 'preorder') continue;
    const q = Math.max(0, s.qty | 0);
    if (!q) continue;
    lines++; count += q;
    invested += (Number(s.paid) || 0) * q;
    value += (sealedUnitValue(s, prices) || 0) * q;
  }
  const r = (v) => Math.round(v * 100) / 100;
  return { invested: r(invested), value: r(value), count, lines, gain: r(value - invested) };
}

const productsOf = (catalog) => (catalog?.products && typeof catalog.products === 'object' ? catalog.products : (catalog || {}));

/** Complétion par set : { OGN: { owned, total, pct } } — produits distincts possédés / produits du catalogue. */
export function completionBySet(items = [], catalog = {}) {
  const prods = productsOf(catalog);
  const out = {};
  for (const p of Object.values(prods)) {
    if (!p?.set) continue;
    (out[p.set] ||= { owned: 0, total: 0, pct: 0 }).total++;
  }
  const seen = new Set();
  for (const s of items) {
    if (!s || s.deleted || !(s.qty > 0) || !s.cmProductId || seen.has(String(s.cmProductId))) continue;
    const p = prods[s.cmProductId];
    if (!p?.set) continue;
    seen.add(String(s.cmProductId));
    out[p.set].owned++;
  }
  for (const c of Object.values(out)) c.pct = c.total ? Math.round((c.owned / c.total) * 100) : 0;
  return out;
}

/** Nom normalisé : minuscules, sans accents ni ponctuation ; « display » = « booster box ». */
export const normName = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bdisplay\b/g, 'booster box').replace(/\s+/g, ' ');

/** idProduct du catalogue dont le nom (anglais ou français) correspond ; la fiche sans langue est préférée. */
export function matchCatalog(name, catalog = {}) {
  const key = normName(name);
  if (!key) return null;
  let best = null;
  for (const [id, p] of Object.entries(productsOf(catalog))) {
    if (normName(p.name) !== key && normName(p.nameFr) !== key) continue;
    if (!p.lang) return id;
    best ??= id;
  }
  return best;
}

/** Produits dont le prix cible est atteint (prix Cardmarket, sinon valeur saisie, ≤ targetPrice). */
export function sealedAlerts(items = [], prices = null) {
  return items.filter(s => {
    if (!s || s.deleted || !(s.targetPrice > 0)) return false;
    const u = sealedUnitValue(s, prices);
    return u != null && u <= s.targetPrice;
  });
}

/** Enregistrements à mettre à jour : ceux sans cmProductId dont le nom correspond au catalogue (migration douce). */
export function migrateSealed(items = [], catalog = {}) {
  const out = [];
  for (const s of items) {
    if (!s || s.deleted || s.cmProductId) continue;
    const id = matchCatalog(s.name, catalog);
    if (id) out.push({ ...s, cmProductId: Number(id) });
  }
  return out;
}

/** Retire 1 du stock (jamais sous 0) ; renvoie null si le stock est déjà vide. */
export function openOne(item) {
  if (!item || (item.qty | 0) < 1) return null;
  return { ...item, qty: (item.qty | 0) - 1 };
}

/** Source des copies scannées après l'ouverture d'un produit. */
export const openSourceLabel = (item) => `ouverture de ${String(item?.name || '').trim() || 'scellé'}`;

/**
 * Sortie de stock d'un exemplaire : { item (qty-1), exit } ; null si le stock est vide.
 * `exit` n'a ni id ni dates (useRecords s'en charge).
 */
export function exitOne(item, { kind = 'vendu', price = null, fees = null, at = null, note = '' } = {}) {
  const next = openOne(item);
  if (!next) return null;
  return {
    item: next,
    exit: {
      sealedId: item.id ?? null,
      cmProductId: item.cmProductId ?? null,
      name: item.name || '',
      kind: SEALED_EXIT_KINDS.includes(kind) ? kind : 'vendu',
      qty: 1,
      price: num(price),
      fees: num(fees),
      paidUnit: num(item.paid),
      at: day(at) || new Date().toISOString().slice(0, 10),
      note: String(note || '').trim().slice(0, 300),
    },
  };
}

/** Gain réalisé d'une vente (prix − frais − prix d'achat) ; null pour les autres sorties, ou si un des deux prix est inconnu. */
export function realizedGain(exit) {
  if (!exit || exit.kind !== 'vendu' || exit.price == null || exit.paidUnit == null) return null;
  const r = (Number(exit.price) || 0) - (Number(exit.fees) || 0) - (Number(exit.paidUnit) || 0);
  return Math.round(r * 100) / 100;
}

/** Bilan des sorties : gain total des ventes chiffrées, nombre de ventes, ventes sans gain calculable. */
export function exitsSummary(exits = []) {
  const sales = exits.filter(e => e && !e.deleted && e.kind === 'vendu');
  const gains = sales.map(realizedGain).filter(g => g != null);
  return { gain: gains.length ? Math.round(gains.reduce((n, g) => n + g, 0) * 100) / 100 : null, sold: sales.length, unknown: sales.length - gains.length };
}

/**
 * Possession du contenu d'un deck, exemplaire par exemplaire : toutes les variantes d'une carte comptent (clé = oracle, via `keyOf`).
 * @param {{ cardId: string, n: number }[]} decklist
 * @param {Map<string, number>} ownedCounts exemplaires possédés par clé (oracle)
 * @param {(cardId: string) => string} [keyOf]
 * @returns {{ owned: number, total: number, missing: { cardId: string, n: number }[], cards: { cardId: string, n: number, have: number }[] }}
 */
export function deckOwnership(decklist = [], ownedCounts = new Map(), keyOf = (id) => id) {
  let owned = 0; let total = 0;
  const missing = [];
  /** @type {Map<string, { cardId: string, n: number, have: number }>} */
  const cards = new Map();
  const left = new Map(ownedCounts);
  for (const { cardId, n } of decklist || []) {
    const count = Math.max(0, n | 0);
    if (!count) continue;
    const key = keyOf(cardId);
    const have = Math.min(count, left.get(key) || 0);
    left.set(key, (left.get(key) || 0) - have);
    total += count; owned += have;
    if (have < count) missing.push({ cardId, n: count - have });
    const c = cards.get(cardId);
    if (c) { c.n += count; c.have += have; } else cards.set(cardId, { cardId, n: count, have });
  }
  return { owned, total, missing, cards: [...cards.values()] };
}

/** Acheter les cartes manquantes à l'unité contre le produit neuf : { cheaper: 'cards'|'product'|null, saving }. */
export function balance(missingCost, productPrice) {
  if (!Number.isFinite(missingCost) || !Number.isFinite(productPrice)) return { cheaper: null, saving: 0 };
  const d = Math.round((productPrice - missingCost) * 100) / 100;
  if (d === 0) return { cheaper: null, saving: 0 };
  return d > 0 ? { cheaper: 'cards', saving: d } : { cheaper: 'product', saving: -d };
}
