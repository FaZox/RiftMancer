// @ts-check
/**
 * Chambre forte (lot C) : modèle d'affichage des produits scellés, fonctions pures.
 * Catalogue ({ <idProduct>: produit }) + enregistrements `sealed` + prix → chapitres (un par set),
 * résumé, bandeau du Messager, et enregistrements à écrire pour +/−, « Je l'ai » et le cœur.
 */
import { sealedPrice, sealedChange, newSealedProducts, sealedLangGroups } from './sealedCatalog.js';
import { normalizeSealed, normName, sealedUnitValue, sealedTotals, sealedAlerts } from './sealed.js';

export const KIND_ORDER = ['display', 'booster', 'deck', 'coffret', 'kit', 'vault', 'bundle', 'starter', 'autre'];

/** 1 → I, 4 → IV… (chapitres) */
export function romanNumeral(n) {
  let x = Math.max(0, Math.floor(n)); let out = '';
  for (const [v, r] of /** @type {[number, string][]} */ ([[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']])) {
    while (x >= v) { out += r; x -= v; }
  }
  return out;
}

const live = (items) => (items || []).filter(s => s && !s.deleted);

/** Code court affiché sur la boîte : le set, ou le premier mot du nom (decks de champion). */
export function boxCode(product) {
  if (product?.kind === 'deck') {
    const w = String(product.name || '').replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] || '';
    if (w) return w.toUpperCase().slice(0, 6);
  }
  return String(product?.set || String(product?.name || '').slice(0, 3)).toUpperCase();
}

/** Prix de référence d'un produit possédé ou non, null sans prix. */
function unitOf(id, lines, prices) {
  const p = sealedPrice(prices, id);
  if (p != null) return p;
  for (const l of lines) { const v = sealedUnitValue(l, null); if (v != null) return v; }
  return null;
}

/**
 * Chapitres de la Chambre forte.
 * @param {Record<string, any>} catalog
 * @param {any[]} items
 * @param {any} prices
 * @param {{ mode?: 'owned'|'all', query?: string, kind?: string, sort?: 'set'|'value'|'change'|'paid', today?: number }} [opts]
 */
export function vaultModel(catalog, items, prices, opts = {}) {
  const { mode = 'all', query = '', kind = '', sort = 'set', today = Date.now() } = opts;
  const q = normName(query);
  const byId = new Map();
  const loose = [];
  const { baseOf } = sealedLangGroups(catalog);
  for (const s of live(items)) {
    if (s.cmProductId && catalog?.[s.cmProductId]) {
      const k = String(baseOf[s.cmProductId] || s.cmProductId); // a language version counts for its English product
      if (!byId.has(k)) byId.set(k, []);
      byId.get(k).push(s);
    } else loose.push(s);
  }
  const matches = (p) => (!kind || p.kind === kind) && (!q || normName(p.name).includes(q) || normName(p.nameFr).includes(q));
  /** @type {Map<string, any>} */
  const sets = new Map();
  let totalProducts = 0;
  for (const [id, p] of Object.entries(catalog || {})) {
    if (baseOf[id]) continue; // shown through its English product
    const code = p.set || '';
    const ch = sets.get(code) || { set: code, products: [], first: null, total: 0, owned: 0, value: 0 };
    sets.set(code, ch);
    ch.total++; totalProducts++;
    if (p.dateAdded && (!ch.first || p.dateAdded < ch.first)) ch.first = p.dateAdded;
    const lines = byId.get(id) || [];
    const stock = lines.filter(l => l.status !== 'preorder');
    const qty = stock.reduce((n, l) => n + Math.max(0, l.qty | 0), 0);
    const pre = lines.filter(l => l.status === 'preorder').reduce((n, l) => n + Math.max(0, l.qty | 0), 0);
    // une version en langue garde son propre prix Cardmarket ; la carte montre celui de la ligne la plus fournie
    const enUnit = unitOf(id, lines, prices);
    const lineUnit = (l) => sealedUnitValue(l, prices) ?? enUnit;
    const main = [...(stock.some(l => l.qty > 0) ? stock : lines)].sort((a, b) => (b.qty | 0) - (a.qty | 0))[0];
    const unit = main ? lineUnit(main) : enUnit;
    const value = stock.reduce((n, l) => n + Math.max(0, l.qty | 0) * (lineUnit(l) || 0), 0);
    if (qty > 0) { ch.owned++; ch.value += value; }
    if (!matches(p)) continue;
    const owned = qty > 0 || pre > 0;
    if (mode === 'owned' && !owned) continue;
    const paidAt = lines.map(l => l.paidAt).filter(Boolean).sort().pop() || '';
    ch.products.push({
      id, product: p, lines, qty, pre, unit, owned, value, lang: catalog[main?.cmProductId]?.lang || p.lang || null,
      soon: !owned && !!upcomingRelease(outGroup(p), today), // date annoncée seulement : l'absence de prix ne dit rien de la sortie
      change: sealedChange(prices, main?.cmProductId || id, 7, today), wanted: lines.some(l => l.wanted), paidAt,
    });
  }
  const sorters = {
    set: (a, b) => KIND_ORDER.indexOf(a.product.kind) - KIND_ORDER.indexOf(b.product.kind) || String(a.product.name).localeCompare(String(b.product.name)),
    value: (a, b) => (b.value || b.unit || 0) - (a.value || a.unit || 0),
    change: (a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity),
    paid: (a, b) => String(b.paidAt).localeCompare(String(a.paidAt)),
  };
  const chapters = [...sets.values()]
    .sort((a, b) => Number(!a.set) - Number(!b.set) || String(a.first || '9').localeCompare(String(b.first || '9')) || a.set.localeCompare(b.set))
    .map((c, i) => ({ ...c, products: c.products.sort(sorters[sort] || sorters.set), index: i, pct: c.total ? Math.round((c.owned / c.total) * 100) : 0, value: Math.round(c.value * 100) / 100 }))
    .filter(c => c.products.length);
  const looseShown = loose.filter(s => (!kind || s.kind === kind) && (!q || normName(s.name).includes(q)));
  return { chapters, loose: looseShown, totalProducts, ownedProducts: [...sets.values()].reduce((n, c) => n + c.owned, 0) };
}

/** Résumé de l'en-tête : valeur du trésor, variation sur `days` jours (7 par défaut, pondérée par la valeur), reliques possédées / références. */
export function vaultSummary(catalog, items, prices, today = Date.now(), days = 7) {
  const totals = sealedTotals(items, prices);
  let now = 0; let before = 0;
  for (const s of live(items)) {
    if (s.status === 'preorder' || !(s.qty > 0) || !s.cmProductId) continue;
    const u = sealedPrice(prices, s.cmProductId, 'trend'); const ch = sealedChange(prices, s.cmProductId, days, today);
    if (u == null || ch == null) continue;
    now += u * s.qty; before += (u * s.qty) / (1 + ch / 100);
  }
  const m = vaultModel(catalog, items, prices, { today });
  return { totals, change: before > 0 ? ((now - before) / before) * 100 : null, owned: m.ownedProducts, total: m.totalProducts };
}

/**
 * Entrées du Messager : nouveautés, précommandes à ≤ 30 jours, bonnes affaires (low < 0,9 × trend sur les souhaits), alertes de prix.
 * @returns {{ type: 'new'|'preorder'|'deal'|'alert', name?: string, n?: number, date?: string, pct?: number }[]}
 */
export function messagerEntries({ items = [], prices = null, catalog = {}, now = Date.now() }) {
  const out = [];
  const fresh = newSealedProducts(prices, catalog).length;
  if (fresh) out.push({ type: 'new', n: fresh });
  const limit = new Date(now + 30 * 86400000).toISOString().slice(0, 10);
  const today = new Date(now).toISOString().slice(0, 10);
  for (const s of live(items)) {
    if (s.status === 'preorder' && s.dueAt && s.dueAt <= limit && s.dueAt >= today) out.push({ type: 'preorder', name: s.name, date: s.dueAt });
  }
  for (const s of live(items)) {
    if (!s.wanted || !s.cmProductId) continue;
    const row = prices?.sealed?.[s.cmProductId];
    if (row?.[0] && row[1] != null && row[1] < 0.9 * row[0]) out.push({ type: 'deal', name: s.name, pct: Math.round((1 - row[1] / row[0]) * 100) });
  }
  for (const s of sealedAlerts(live(items), prices)) out.push({ type: 'alert', name: s.name });
  return out;
}

/** Fiche à créer pour un produit du catalogue (« Je l'ai », + sur un produit manquant). */
export function productRecord(product, id, extra = {}) {
  return normalizeSealed({ kind: product.kind, set: product.set || '', name: product.name, qty: 1, cmProductId: id, lang: product.lang || null, ...extra });
}

/** Enregistrement à sauvegarder pour +1 / −1 sur un produit ; null si rien à faire (retrait sous 0). */
export function adjustQtyRecord(lines, delta, product, id) {
  const stock = (lines || []).filter(l => l && !l.deleted && l.status !== 'preorder' && !l.wanted);
  const pool = stock.length ? stock : (lines || []).filter(l => l && !l.deleted && l.status !== 'preorder');
  if (delta > 0) {
    const t = pool.sort((a, b) => (b.qty | 0) - (a.qty | 0))[0];
    if (t) return { ...t, qty: Math.min(9999, (t.qty | 0) + 1), wanted: false };
    return productRecord(product, id);
  }
  const t = pool.filter(l => (l.qty | 0) > 0).sort((a, b) => (b.qty | 0) - (a.qty | 0))[0];
  return t ? { ...t, qty: (t.qty | 0) - 1 } : null;
}

/**
 * +1 / −1 sur la précommande d'un produit (« Précommandé », puis − / +). Le premier +1 reprend la ligne du souhait s'il y en a une
 * et note la sortie annoncée comme date prévue. → { save } | { remove: id } (dernier exemplaire annulé) | null.
 */
export function adjustPreorder(lines, delta, product, id, today = Date.now()) {
  const live_ = (lines || []).filter(l => l && !l.deleted);
  const pre = live_.filter(l => l.status === 'preorder' && (l.qty | 0) > 0).sort((a, b) => (b.qty | 0) - (a.qty | 0))[0];
  if (delta > 0) {
    if (pre) return { save: { ...pre, qty: Math.min(9999, (pre.qty | 0) + 1) } };
    const dueAt = upcomingRelease(outGroup(product), today);
    const wish = live_.find(l => l.wanted && !(l.qty > 0));
    return { save: wish ? { ...wish, qty: 1, wanted: false, status: 'preorder', dueAt: wish.dueAt || dueAt } : productRecord(product, id, { status: 'preorder', dueAt }) };
  }
  if (!pre) return null;
  return pre.qty > 1 ? { save: { ...pre, qty: pre.qty - 1 } } : { remove: pre.id };
}

/** « Reçu » : les lignes en précommande passent en stock (prix payé, acompte et note gardés). */
export const receivePreorder = (lines) => (lines || []).filter(l => l && !l.deleted && l.status === 'preorder' && (l.qty | 0) > 0).map(l => ({ ...l, status: 'stock', dueAt: null }));

/** Cœur : { save } pour souhaiter (ligne à quantité 0), { remove: id } ou { save } pour retirer le souhait. */
export function toggleWanted(lines, product, id) {
  const l = (lines || []).find(x => x && !x.deleted && x.wanted);
  if (!l) return { save: productRecord(product, id, { qty: 0, wanted: true }) };
  return (l.qty | 0) > 0 ? { save: { ...l, wanted: false } } : { remove: l.id };
}

/* ───────── Écran « Scellés » (U2) : par extension / par type ───────── */

/** Extensions qui ont leur chapitre (les autres produits vont dans « Hors extension »). */
export const MAIN_SETS = ['OGN', 'SFD', 'UNL', 'VEN', 'RAD'];
/** Les 7 types de la vue « Par type » (starter se range avec les decks, autre avec les coffrets). */
export const TYPES = ['display', 'booster', 'deck', 'coffret', 'bundle', 'kit', 'vault'];
export const typeOf = (kind) => (kind === 'starter' ? 'deck' : kind === 'autre' ? 'coffret' : kind);
/** Groupes « Hors extension » (portails) et « Anciennes collections ». */
export const OUT_GROUPS = ['collector', 'worlds', 'events', 'vaults'];
export const LEGACY_GROUPS = ['legacy', 'reckoning'];
/** Sorties annoncées des collections à venir (source : riftbound.org, liste des extensions, relevée le 20/12/2026). */
export const UPCOMING = { legacy: '2027-01-29', reckoning: '2027-04-30' };
/** Date de sortie (YYYY-MM-DD) d'un groupe tant qu'il n'est pas sorti, sinon null. */
export const upcomingRelease = (group, today = Date.now()) => (UPCOMING[group] && UPCOMING[group] > new Date(today).toISOString().slice(0, 10) ? UPCOMING[group] : null);
/** Sous-sections d'un chapitre d'extension. */
export const SECTIONS = [['boosters', ['display', 'booster']], ['decks', ['deck']], ['coffrets', ['coffret', 'bundle', 'kit', 'vault']]];
/** Produits larges (2 colonnes). */
export const isWide = (kind) => kind === 'coffret' || kind === 'bundle' || kind === 'vault';

/**
 * Groupe « hors extension » d'un produit du catalogue, null s'il appartient à un chapitre d'extension.
 * Règles : Legacy / The Reckoning (et les decks de champion sans extension) → legacy / reckoning ;
 * Worlds, T1 → worlds ; vaults → vaults ; kits, bundles et le reste des boosters → events ; coffrets → collector.
 */
export function outGroup(product) {
  if (!product) return null;
  if (MAIN_SETS.includes(product.set)) return null;
  const name = String(product.name || '');
  if (/reckoning|\b(vayne|shyvana)\b/i.test(name)) return 'reckoning';
  if (/legacy/i.test(name) || (!product.set && product.kind === 'deck')) return 'legacy';
  if (/worlds|\bt1\b/i.test(name)) return 'worlds';
  if (product.kind === 'vault') return 'vaults';
  if (product.kind === 'coffret' || product.kind === 'autre') return 'collector';
  return 'events';
}

/** Quantité, valeur et complétion d'une liste d'entrées (vaultModel). */
export function tally(entries) {
  const total = entries.length;
  const owned = entries.filter(e => e.qty > 0).length;
  const value = Math.round(entries.reduce((n, e) => n + (e.qty > 0 ? e.value ?? e.qty * (e.unit || 0) : 0), 0) * 100) / 100;
  return { total, owned, value, pct: total ? Math.round((owned / total) * 100) : 0 };
}

/** @typedef {'all'|'owned'|'wanted'|'preorder'} ShowMode */
/** Une entrée passe-t-elle le filtre d'affichage et la recherche ? */
export function entryShown(e, mode = 'all', query = '') {
  const q = normName(query);
  if (mode === 'owned' && !e.owned) return false;
  if (mode === 'wanted' && !e.wanted) return false;
  if (mode === 'preorder' && !(e.pre > 0)) return false;
  return !q || normName(e.product.name).includes(q) || normName(e.product.nameFr).includes(q);
}

/** Tris de la liste à plat ; les produits sans prix (ou sans variation) restent à la fin. */
export function sortEntries(entries, sort) {
  const name = (a, b) => String(a.product.nameFr || a.product.name).localeCompare(String(b.product.nameFr || b.product.name));
  const by = (k, dir) => (a, b) => Number(a[k] == null) - Number(b[k] == null) || (a[k] == null ? 0 : dir * (a[k] - b[k])) || name(a, b);
  const cmp = sort === 'price-desc' ? by('unit', -1) : sort === 'price-asc' ? by('unit', 1) : sort === 'change' ? by('change', -1) : name;
  return [...entries].sort(cmp);
}

/**
 * Modèle de l'écran : toutes les entrées du catalogue (id, product, qty, pre, unit, change…), puis
 * { sets: [chapitre d'extension], outs: [groupe hors extension], legacy: [ancienne collection], types: [type] }.
 * `tally` ignore les filtres (progression réelle) ; `products` les applique (mode, recherche, filtre d'extension du type, tri).
 * @param {{ mode?: ShowMode, query?: string, sort?: string, typeSet?: Record<string,string>, today?: number }} [opts]
 *   typeSet : { <type>: <code d'extension | 'out' | ''> } — filtre d'extension des chapitres de la vue « Par type ».
 */
export function screenModel(catalog, items, prices, opts = {}) {
  const { mode = 'all', query = '', sort = 'set', typeSet = {}, today = Date.now() } = opts;
  const base = vaultModel(catalog, items, prices, { mode: 'all', sort: /** @type {any} */ (sort), today });
  const all = base.chapters.flatMap(c => c.products);
  const shown = (e) => entryShown(e, mode, query);
  /** @returns {any} */
  const mk = (key, list, extra = {}) => {
    const t = tally(list);
    return { key, ...extra, ...t, all: list, products: list.filter(shown) };
  };
  const sets = base.chapters.filter(c => MAIN_SETS.includes(c.set)).map((c, i) => {
    const list = c.products;
    const g = mk(c.set, list, { set: c.set, index: i });
    g.sections = SECTIONS.map(([key, kinds]) => ({ key, products: g.products.filter(e => kinds.includes(typeOf(e.product.kind))) })).filter(x => x.products.length);
    return g;
  });
  const outList = (g) => all.filter(e => outGroup(e.product) === g);
  const outs = OUT_GROUPS.map(g => mk(g, outList(g)));
  const legacy = LEGACY_GROUPS.map(g => mk(g, outList(g), { release: upcomingRelease(g, today), soon: !!upcomingRelease(g, today) }));
  const types = TYPES.map(k => {
    const list = all.filter(e => typeOf(e.product.kind) === k);
    const f = typeSet[k] || '';
    const sets_ = [...new Set(list.map(e => e.product.set || '').filter(Boolean))];
    const inSet = (e) => !f || (f === 'out' ? !MAIN_SETS.includes(e.product.set) : e.product.set === f);
    const g = mk(k, list);
    g.products = g.products.filter(inSet);
    g.filters = [...MAIN_SETS.filter(c => sets_.includes(c)), ...(list.some(e => !MAIN_SETS.includes(e.product.set)) ? ['out'] : [])];
    return g;
  });
  return { sets, outs, legacy, types, loose: base.loose, value: tally(all).value, ownedLines: all.filter(e => e.qty > 0).reduce((n, e) => n + e.qty, 0), refs: all.filter(e => e.qty > 0).length, total: all.length };
}

/** Badge d'une carte produit : 'preorder' (précommande en cours), 'limited' (badge du catalogue ou édition collector), sinon null. */
export function productBadge(product, entry = null) {
  if (entry && !(entry.qty > 0) && entry.pre > 0) return 'preorder';
  const b = (product?.badges || []).map(x => String(x).toLowerCase());
  if (b.some(x => /preorder|pr[eé]commande/.test(x))) return 'preorder';
  if (b.some(x => /limited|limit[eé]e/.test(x))) return 'limited';
  return /collection box|signature edition|champion player bundle|anniversary/i.test(product?.name || '') && product?.kind !== 'deck' ? 'limited' : null;
}
