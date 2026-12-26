// @ts-check
import { useSyncExternalStore } from 'react';

/**
 * Photos of the sealed products (public/sealed/<idProduct>.webp, thumbs/ for the shelves),
 * fetched by scripts/fetch-sealed-images.mjs. Riot Games visuals, like the card pictures:
 * when they are absent, sealedImage() answers null and the screens
 * draw the CSS box. Only the products with a `tcgId` (TCGplayer photo) or
 * `photo: true` (riftbound.org or Cardmarket photo) in the catalog are probed (once).
 */
const available = new Set();
const listeners = new Set();
let version = 0;
let checking = null;

const probe = (id) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve([id, img.naturalWidth > 0]);
  img.onerror = () => resolve([id, false]);
  img.src = `/sealed/thumbs/${id}.webp`;
});

/** language versions (« Origins Booster Box (French) ») → id of the base product, whose photo they show */
const alias = new Map();

const productsOf = (catalog) => (catalog?.products && typeof catalog.products === 'object' ? catalog.products : (catalog || {}));
const baseName = (n) => String(n || '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();

const mayHavePhoto = (p) => !!(p?.tcgId || p?.photo);

/** Ids of the catalog products that may have a photo. */
export function sealedImageIds(catalog) {
  const products = productsOf(catalog);
  return Object.keys(products).filter((id) => mayHavePhoto(products[id]));
}

/**
 * { <id of a product without photo>: <id of the product with the same name minus its
 * « (French) » / « (Chinese, Jumbo) » suffix, same set and kind, that has one> }.
 */
export function sealedImageAliases(catalog) {
  const products = productsOf(catalog);
  const byBase = new Map();
  for (const [id, p] of Object.entries(products)) {
    if (mayHavePhoto(p)) byBase.set(`${p.set}|${p.kind}|${baseName(p.name)}`, id);
  }
  const out = {};
  for (const [id, p] of Object.entries(products)) {
    if (!p || mayHavePhoto(p)) continue;
    const base = byBase.get(`${p.set}|${p.kind}|${baseName(p.name)}`);
    if (base && base !== id) out[id] = base;
  }
  return out;
}

/** Checks once which photos exist; the screens showing them refresh when it is done. */
export function initSealedImages(catalog) {
  if (checking || typeof Image === 'undefined') return checking;
  for (const [id, base] of Object.entries(sealedImageAliases(catalog))) alias.set(id, base);
  checking = Promise.all(sealedImageIds(catalog).map(probe)).then((entries) => {
    for (const [id, ok] of entries) if (ok) available.add(String(id));
    version++;
    listeners.forEach((l) => l());
    return available.size;
  });
  return checking;
}

/** '/sealed/<id>.webp' (or '/sealed/thumbs/<id>.webp') when the photo exists, else null. */
export function sealedImage(idProduct, { thumb = false } = {}) {
  const own = String(idProduct ?? '');
  const id = own && !available.has(own) ? (alias.get(own) || own) : own;
  return id && available.has(id) ? `/sealed/${thumb ? 'thumbs/' : ''}${id}.webp` : null;
}

const subscribe = (cb) => { listeners.add(cb); return () => listeners.delete(cb); };

/** Same as sealedImage(), re-rendering once the probe is done. */
export function useSealedImage(idProduct, opts) {
  useSyncExternalStore(subscribe, () => version, () => 0);
  return sealedImage(idProduct, opts);
}

/** Tests only. */
export function _resetSealedImages() { available.clear(); alias.clear(); checking = null; version = 0; }
