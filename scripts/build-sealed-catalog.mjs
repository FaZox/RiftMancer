/**
 * public/data/sealed-catalog.json: the catalog of the sealed products (boosters,
 * displays, champion decks, box sets…) from Cardmarket's non-singles list.
 *
 *   node scripts/build-sealed-catalog.mjs            (downloads the list)
 *   node scripts/build-sealed-catalog.mjs --from f   (a local copy of the list)
 *
 * MERGES with the existing file: kind, set, name, lang and dateAdded follow Cardmarket,
 * but `nameFr`, `msrp`, `badges` and `contents` (written by hand) are never overwritten.
 * New products get these fields empty and are printed. « RB Set » lots are excluded.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';

const root = join(import.meta.dirname, '..');
const OUT = join(root, 'public', 'data', 'sealed-catalog.json');
const CM_SEALED = 'https://downloads.s3.cardmarket.com/productCatalog/productList/products_nonsingles_22.json';
const HEADERS = { 'User-Agent': 'RiftMancer (local collection app; https://github.com/FaZox/RiftMancer)' }; // as electron/prices.cjs

/** idExpansion → set code of the app's cards (null: no card of that expansion in the app, code unknown). */
export const EXPANSION_SET = {
  6286: 'OGN', 6289: 'OGS', 6322: 'ARC', 6399: 'SFD', 6483: 'SFD', 6491: 'UNL', 6567: 'UNL',
  6587: 'VEN', 6588: 'VEN', 6659: 'RAD', 6921: 'RAD',
};
/** A product named after its set (« Spiritforged Nexus Night Promo Booster ») belongs to that set, whatever its expansion. */
const NAME_SET = [[/^Origins\b/, 'OGN'], [/^Proving Grounds\b/, 'OGS'], [/^Arcane\b/, 'ARC'], [/^Spiritforged\b/, 'SFD'],
  [/^Unleashed\b/, 'UNL'], [/^Vendetta\b/, 'VEN'], [/^Radiance\b/, 'RAD']];
const LANGS = { French: 'FR', Chinese: 'CN', German: 'DE', Spanish: 'ES', Italian: 'IT', Japanese: 'JP', Korean: 'KO' };

/** Cases of 6 displays, the French case and Trial Decks are not tracked (user decision). */
export const EXCLUDED = /\(6x Booster Box\)|Case \(French\)|Trial Deck/i;

export function productKind(p) {
  switch (p.categoryName) {
    case 'Riftbound Display': return 'display';
    case 'Riftbound Booster': return 'booster';
    case 'Riftbound Champion Decks': return 'deck';
    default:
      if (/Trial Deck/i.test(p.name)) return 'deck';
      if (/Pre-Rift (Event )?Kit/i.test(p.name)) return 'kit';
      if (/Vault/i.test(p.name)) return 'vault';
      if (/Bundle/i.test(p.name)) return 'bundle';
      return 'coffret';
  }
}

export function productSet(p) {
  for (const [re, code] of NAME_SET) if (re.test(p.name)) return code;
  return EXPANSION_SET[p.idExpansion] ?? null;
}

/** « Origins Booster (French) » → 'FR'; « … (Chinese, Slim) » → 'CN'; none → null. */
export function productLang(p) {
  const m = p.name.match(/\(([A-Za-z]+)(?:,[^)]*)?\)\s*$/);
  return (m && LANGS[m[1]]) || null;
}

export function mergeCatalog(existing, nonsingles) {
  const products = { ...(existing?.products || {}) };
  const added = [];
  for (const p of nonsingles.products || []) {
    if (p.categoryName === 'RB Set' || EXCLUDED.test(p.name)) continue;
    const id = String(p.idProduct);
    const prev = products[id];
    const auto = {
      kind: productKind(p), set: productSet(p), name: p.name.trim(),
      lang: productLang(p), dateAdded: String(p.dateAdded || '').slice(0, 10) || null,
    };
    if (prev) { products[id] = { ...prev, ...auto }; continue; }
    products[id] = {
      ...auto, nameFr: null, msrp: null, badges: [],
      contents: { decklist: [], promos: [], boosters: auto.kind === 'booster' ? 1 : 0, random: auto.kind === 'booster' && auto.set ? { set: auto.set } : null },
    };
    added.push(id);
  }
  const sorted = Object.fromEntries(Object.entries(products).sort((a, b) => a[0] - b[0]));
  return { catalog: { version: 1, products: sorted }, added };
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const i = process.argv.indexOf('--from');
  const nonsingles = i > 0
    ? JSON.parse(readFileSync(process.argv[i + 1], 'utf8'))
    : await fetch(CM_SEALED, { headers: HEADERS, signal: AbortSignal.timeout(60000) }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
  let existing = null;
  try { existing = JSON.parse(readFileSync(OUT, 'utf8')); } catch { /* first run */ }
  const { catalog, added } = mergeCatalog(existing, nonsingles);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(catalog, null, 2) + '\n');
  for (const id of added) console.log(`+ ${id}  ${catalog.products[id].kind.padEnd(8)} ${String(catalog.products[id].set).padEnd(4)} ${catalog.products[id].name}`);
  console.log(`${Object.keys(catalog.products).length} products (${added.length} added) → public/data/sealed-catalog.json`);
}
