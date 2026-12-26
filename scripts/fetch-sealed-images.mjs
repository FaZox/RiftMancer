/**
 * Pictures of the sealed products (public/sealed/<idProduct>.webp + thumbs/) and
 * missing set boosters (public/sets/<code>.webp), from the public TCGplayer
 * catalog (tcgcsv.com mirror, category 89 = Riftbound). Cardmarket blocks its images.
 *
 *   node scripts/fetch-sealed-images.mjs            (new files only)
 *   node scripts/fetch-sealed-images.mjs --force    (downloads everything again)
 *   node scripts/fetch-sealed-images.mjs --dry      (matching report only)
 *   node scripts/fetch-sealed-images.mjs --recut    (downloads again and re-cuts the files already in public/sealed; sets boosters untouched)
 *
 * Matches each TCGplayer sealed product to a product of public/data/sealed-catalog.json
 * (set + kind + normalised name), writes `tcgId` in the catalog (nothing else is touched),
 * then converts the 1000×1000 photo: white background removed (cutoutProduct), trimmed,
 * 800 px (long side) + 240 px thumbnail, webp, and writes the dominant colour in the catalog
 * (`color`, never over an existing one: a colour set by hand stays).
 * Pictures are Riot Games visuals: tracked locally, excluded from the public
 * versions (scripts/lib/content.mjs).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(import.meta.dirname, '..');
const CATALOG = join(root, 'public', 'data', 'sealed-catalog.json');
const OUT = join(root, 'public', 'sealed');
const SETS = join(root, 'public', 'sets');
const API = 'https://tcgcsv.com/tcgplayer/89';
const HEADERS = { 'User-Agent': 'RiftMancer (local collection app; https://github.com/FaZox/RiftMancer)' }; // as electron/prices.cjs
const PAUSE = 300;

/** TCGplayer groups holding sealed products: id → set code (null: bundles of any set). */
export const GROUPS = {
  24344: 'OGN', 24439: 'OGS', 24519: 'SFD', 24560: 'UNL', 24698: 'VEN', 24819: 'RAD', 24832: 'LGC', 24977: null, 24901: null,
};
/** Matching by hand for the products whose names are too different. TCGplayer name → catalog name. */
export const ALIASES = {
  'Origins - Proving Grounds Box Set': 'Proving Grounds',
  'Riftbound: Bulk Runes': 'Bulk Runes Box',
  'Riftbound: Worlds Bundle 2025': 'Worlds Bundle 2025',
  'Riftbound: Worlds Bundle 2026': 'Worlds Bundle 2026',
  'Secret Garden Box': 'Secret Garden Box Set',
  'T1 Worlds Champion Player Bundle': 'Riftbound x T1 Worlds 2025 Champion Player Bundle',
  'T1 Worlds Champion Signature Edition Bundle': 'Riftbound x T1 2025 Worlds Champion Signature Edition',
  'Riftbound x K/DA: Couture Collection (Sealed Promotional Bundle)': 'K/DA Couture Collection Box',
};

export const isSealedProduct = (p) => !(p.extendedData || []).some((e) => e.name === 'Rarity');

const SET_PREFIX = /^(origins|proving grounds|arcane|spiritforged|unleashed|vendetta|radiance|legacy)\b:?\s*/i;

/** Normalised name: the same for « Origins - Champion Deck (Jinx) » and « Jinx Champion Deck ». */
export function canonName(name, { tcg = false } = {}) {
  let s = String(name).trim();
  s = tcg ? s.replace(/^[^-]+ - /, '') : s.replace(SET_PREFIX, '');
  s = s.toLowerCase().replace(/\s+/g, ' ').trim();
  let m;
  if ((m = s.match(/^champion deck \((.+)\)$/))) s = `${m[1]} champion deck`;
  else if ((m = s.match(/^showdown decks: (.+)$/))) s = `${m[1]} showdown decks`;
  s = s.replace(/^booster display case$/, 'case').replace(/^case \(6x booster box\)$/, 'case')
    .replace(/^booster display$/, 'booster box').replace(/^sleeved booster pack$/, 'sleeved booster')
    .replace(/^booster pack$/, 'booster').replace(/^nexus night promo pack$/, 'nexus night promo booster')
    .replace(/^vault bundle$/, 'vault').replace(/^vault bundle case$/, 'vault case');
  return s;
}

/**
 * Matches TCGplayer products ({ productId, name, group }) to catalog products.
 * → { matches: [{ tcgId, id, tcgName, name, alias }], doubtful: [{ tcgName, reason, ids }], unmatched: [tcgName] }
 * Products with a `lang` are never matched; one catalog product takes one picture only.
 */
export function matchProducts(tcgProducts, catalogProducts) {
  const entries = Object.entries(catalogProducts).filter(([, p]) => !p.lang);
  const byName = new Map(entries.map(([id, p]) => [p.name, id]));
  const taken = new Map();
  const out = { matches: [], doubtful: [], unmatched: [] };
  for (const tp of tcgProducts) {
    const groupSet = GROUPS[tp.group] ?? null;
    const aliasName = ALIASES[tp.name];
    let ids;
    if (aliasName) ids = byName.has(aliasName) ? [byName.get(aliasName)] : [];
    else {
      const key = canonName(tp.name, { tcg: groupSet !== null });
      ids = entries.filter(([, p]) => {
        if (canonName(p.name) !== key) return false;
        if (groupSet === null) return true;
        return groupSet === 'LGC' ? p.set == null : p.set === groupSet;
      }).map(([id]) => id);
    }
    if (ids.length === 0) { out.unmatched.push(tp.name); continue; }
    if (ids.length > 1) { out.doubtful.push({ tcgName: tp.name, reason: 'plusieurs fiches', ids }); continue; }
    const [id] = ids;
    if (taken.has(id)) { out.doubtful.push({ tcgName: tp.name, reason: `déjà pris par « ${taken.get(id)} »`, ids }); continue; }
    taken.set(id, tp.name);
    out.matches.push({ tcgId: tp.productId, id, tcgName: tp.name, name: catalogProducts[id].name, alias: !!aliasName });
  }
  return out;
}

/** Background → transparent: flood fill from the borders over near-white pixels (inner whites stay). */
export function removeWhiteBackground(rgba, width, height, tolerance = 22) {
  const near = (i) => rgba[i] >= 255 - tolerance && rgba[i + 1] >= 255 - tolerance && rgba[i + 2] >= 255 - tolerance;
  const seen = new Uint8Array(width * height);
  const stack = [];
  const push = (x, y) => { const p = y * width + x; if (!seen[p] && near(p * 4)) { seen[p] = 1; stack.push(p); } };
  for (let x = 0; x < width; x++) { push(x, 0); push(x, height - 1); }
  for (let y = 0; y < height; y++) { push(0, y); push(width - 1, y); }
  while (stack.length) {
    const p = stack.pop(); const x = p % width; const y = (p - x) / width;
    if (x > 0) push(x - 1, y); if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1); if (y < height - 1) push(x, y + 1);
  }
  let cleared = 0;
  for (let p = 0; p < seen.length; p++) if (seen[p]) { rgba[p * 4 + 3] = 0; cleared++; }
  return cleared / seen.length;
}

/**
 * Removes the black « x16 » count bubbles TCGplayer pastes next to some photos: a dark disc (round bounding box, ~π/4 fill,
 * mean luminance < 60) that is a separate piece smaller than a quarter of the main one. Marks it as background in `bg`.
 */
export function dropBubbles(rgba, bg, width, height) {
  const n = width * height; const lab = new Int32Array(n); const comps = [];
  for (let s = 0; s < n; s++) {
    if (bg[s] || lab[s]) continue;
    const id = comps.length + 1; const c = { id, area: 0, x0: width, x1: 0, y0: height, y1: 0, lum: 0, px: [] };
    const stack = [s]; lab[s] = id;
    while (stack.length) {
      const p = stack.pop(); const x = p % width, y = (p - x) / width;
      c.area++; c.px.push(p); c.lum += (rgba[p * 4] + rgba[p * 4 + 1] + rgba[p * 4 + 2]) / 3;
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (const q of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, y > 0 ? p - width : -1, y < height - 1 ? p + width : -1]) if (q >= 0 && !bg[q] && !lab[q]) { lab[q] = id; stack.push(q); }
    }
    comps.push(c);
  }
  const main = comps.reduce((m, c) => (c.area > m ? c.area : m), 0);
  for (const c of comps) {
    const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1;
    if (c.area < 200 || c.area > main * 0.25 || Math.abs(w / h - 1) > 0.15) continue;
    if (c.area / (w * h) < 0.7 || c.area / (w * h) > 0.85 || c.lum / c.area > 60) continue;
    for (const p of c.px) bg[p] = 1;
  }
}

/**
 * Photos the default cut damages → cutoutProduct / writeCut options (checked by eye on a magenta sheet). Kept by --force / --recut.
 * `solid`: pale product, nothing inside the outline is cleared, except the `holes` (hanger holes, [x, y] fractions of the photo).
 * `enclosed: false`: white areas inside the product stay. `bubbles: false`: a dark box is not taken for a « x16 » bubble.
 * `transparent`: the source photo has its own alpha.
 */
export const CUT_OPTIONS = {
  897512: { solid: true }, 897513: { solid: true, holes: [[0.5, 0.0625]] }, 897515: { solid: true },
  897517: { solid: true, holes: [[0.225, 0.1125], [0.775, 0.1125]] }, 897518: { solid: true }, 897519: { solid: true },
  860997: { solid: true }, 860999: { solid: true }, 871891: { solid: true }, 897496: { solid: true, holes: [[0.5, 0.0625]] },
  861000: { solid: true, holes: [[0.4, 0.095]] }, 861001: { solid: true, holes: [[0.4, 0.095]] },
  845728: { solid: true }, 922931: { enclosed: false }, 923937: { enclosed: false, bubbles: false },
  873304: { transparent: true }, 927126: { transparent: true }, 927148: { transparent: true },
};

/**
 * Background of a pale product: near-pure white (≥ 250) reached from the borders (or from a hanger hole) through gaps
 * wider than 6 px, so it cannot leak into the artwork; then grown by 4 px at most over the pale compression halo.
 */
function solidBackground(rgba, width, height, holes) {
  const n = width * height, R = 3;
  const min = (p) => Math.min(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]);
  const max = (p) => Math.max(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]);
  // square dilation (separable), outside the picture counts as empty
  const dilate = (src) => {
    let a = src;
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const o = new Uint8Array(n);
      for (let p = 0; p < n; p++) {
        const x = p % width, y = (p - x) / width;
        for (let t = -R; t <= R && !o[p]; t++) { const X = x + t * dx, Y = y + t * dy; if (X >= 0 && Y >= 0 && X < width && Y < height && a[Y * width + X]) o[p] = 1; }
      }
      a = o;
    }
    return a;
  };
  const solid = new Uint8Array(n);
  for (let p = 0; p < n; p++) solid[p] = rgba[p * 4 + 3] < 10 || min(p) >= 250 ? 0 : 1;
  const wall = dilate(solid);
  const core = new Uint8Array(n), stack = [];
  const push = (p) => { if (!core[p] && !wall[p]) { core[p] = 1; stack.push(p); } };
  for (let x = 0; x < width; x++) { push(x); push((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { push(y * width); push(y * width + width - 1); }
  for (const [x, y] of holes) push(Math.round(y * height) * width + Math.round(x * width));
  while (stack.length) {
    const p = stack.pop(), x = p % width;
    if (x > 0) push(p - 1); if (x < width - 1) push(p + 1);
    if (p >= width) push(p - width); if (p < n - width) push(p + width);
  }
  const bg = dilate(core);
  for (let p = 0; p < n; p++) if (solid[p]) bg[p] = 0;
  for (let k = 0; k < 4; k++) {
    const add = [];
    for (let p = 0; p < n; p++) {
      if (bg[p] || min(p) <= 225 || max(p) - min(p) >= 20) continue;
      const x = p % width;
      if ((x > 0 && bg[p - 1]) || (x < width - 1 && bg[p + 1]) || (p >= width && bg[p - width]) || (p < n - width && bg[p + width])) add.push(p);
    }
    for (const p of add) bg[p] = 1;
  }
  return bg;
}

/**
 * Product photo → transparent background. Background = pale low-saturation pixels (min > 215, spread < 28) connected
 * to the borders (flood fill), plus the enclosed flat white areas (> 248, ≥ 400 px: the hole of a hanger tab, the gap
 * between a box and its edge). Then the edge is smoothed: 1 px erosion (removes the white fringe) and a 2-pass 3×3
 * blur of the alpha only (progressive alpha over 2-3 px). Modifies `rgba` in place, returns the share of background (0..1).
 */
export function cutoutProduct(rgba, width, height, { solid = false, holes = [], enclosed = true, bubbles = true } = {}) {
  const n = width * height;
  if (solid) {
    const bg = solidBackground(rgba, width, height, holes);
    dropBubbles(rgba, bg, width, height);
    return softenAlpha(rgba, bg, width, height);
  }
  const paleBy = (lo, spread) => (i) => { const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2]; const mn = Math.min(r, g, b); return rgba[i + 3] < 10 || (mn > lo && Math.max(r, g, b) - mn < spread); };
  let bg = new Uint8Array(n);
  const flood = (seeds, ok, mark) => {
    const stack = []; let size = 0;
    const push = (p) => { if (!mark[p] && ok(p * 4)) { mark[p] = 1; stack.push(p); } };
    for (const p of seeds) push(p);
    while (stack.length) {
      const p = stack.pop(); size++; const x = p % width;
      if (x > 0) push(p - 1); if (x < width - 1) push(p + 1);
      if (p >= width) push(p - width); if (p < n - width) push(p + width);
    }
    return size;
  };
  const border = [];
  for (let x = 0; x < width; x++) border.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y++) border.push(y * width, y * width + width - 1);
  flood(border, paleBy(215, 28), bg);
  // a cream / white product (pale box) loses too much to the loose rule: fall back to the strict one
  const strict = new Uint8Array(n);
  flood(border, paleBy(244, 10), strict);
  let kLoose = 0, kStrict = 0;
  for (let p = 0; p < n; p++) { kLoose += bg[p]; kStrict += strict[p]; }
  if (n - kLoose < 0.7 * (n - kStrict)) bg = strict;
  // enclosed flat whites
  const flat = (i) => rgba[i] > 248 && rgba[i + 1] > 248 && rgba[i + 2] > 248;
  const seen = new Uint8Array(n);
  for (let p = 0; enclosed && p < n; p++) {
    if (bg[p] || seen[p] || !flat(p * 4)) continue;
    const comp = new Uint8Array(n);
    const size = flood([p], (i) => flat(i) && !bg[i / 4], comp);
    for (let q = 0; q < n; q++) if (comp[q]) { seen[q] = 1; if (size >= 400) bg[q] = 1; }
  }
  if (bubbles) dropBubbles(rgba, bg, width, height);
  return softenAlpha(rgba, bg, width, height);
}

/** Background mask → alpha: 1 px erosion then two 3×3 blurs. Returns the share of background. */
function softenAlpha(rgba, bg, width, height) {
  const n = width * height;
  let a = new Float32Array(n);
  for (let p = 0; p < n; p++) a[p] = bg[p] ? 0 : 255;
  const er = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const x = p % width;
    const nb = (x > 0 ? a[p - 1] : 0) < 1 || (x < width - 1 ? a[p + 1] : 0) < 1 || (p >= width ? a[p - width] : 0) < 1 || (p < n - width ? a[p + width] : 0) < 1;
    er[p] = nb ? 0 : a[p];
  }
  a = er;
  for (let pass = 0; pass < 2; pass++) {
    const o = new Float32Array(n);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      let sum = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= height) { c += 3; continue; } for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; c++; if (xx >= 0 && xx < width) sum += a[yy * width + xx]; } }
      o[y * width + x] = sum / c;
    }
    a = o;
  }
  let cleared = 0;
  for (let p = 0; p < n; p++) { rgba[p * 4 + 3] = Math.round(a[p]); if (a[p] < 1) cleared++; }
  return cleared / n;
}

/**
 * Dominant vivid colour of an RGBA picture (opaque pixels only): hue histogram (24 bins) weighted by
 * saturation² × brightness, the heaviest bin wins; lifted so that its brightest channel is ~0.85.
 * → '#rrggbb', or null when the picture has no coloured pixel.
 */
export function dominantColor(rgba) {
  const bins = Array.from({ length: 24 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  let any = false;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 200) continue;
    any = true;
    const r = rgba[i] / 255, g = rgba[i + 1] / 255, b = rgba[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const sat = max ? d / max : 0;
    const w = sat * sat * max + 0.02;
    let h = 0;
    if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const bin = bins[Math.floor(((h * 60 + 360) % 360) / 15)];
    bin.w += w; bin.r += r * w; bin.g += g * w; bin.b += b * w;
  }
  if (!any) return null;
  const best = bins.reduce((a, c) => (c.w > a.w ? c : a));
  let [r, g, b] = [best.r / best.w, best.g / best.w, best.b / best.w];
  const k = 0.85 / Math.max(r, g, b, 0.01);
  [r, g, b] = [r * k, g * k, b * k].map((x) => Math.min(1, x));
  return '#' + [r, g, b].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}

/** Source photo (any format) → writes `big` (800) and `small` (240) cut-out webp; returns the dominant colour. `transparent`: the photo already has a real alpha (Cardmarket), kept as is (the flood fill eats silver packs). */
export async function writeCut(sharp, src, big, small, { transparent = false, ...cut } = {}) {
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (!transparent) cutoutProduct(data, info.width, info.height, cut);
  const trimmed = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).trim({ threshold: 1 }).png().toBuffer();
  const fit = (n) => sharp(trimmed).resize(n, n, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 85, alphaQuality: 90 });
  await fit(800).toFile(big); await fit(240).toFile(small);
  const small48 = await sharp(trimmed).resize(48, 48, { fit: 'inside' }).ensureAlpha().raw().toBuffer();
  return dominantColor(small48);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(url) {
  const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return r.json();
}
async function getImage(productId) {
  const r = await fetch(`https://tcgplayer-cdn.tcgplayer.com/product/${productId}_in_1000x1000.jpg`, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

/**
 * Products TCGplayer has no photo of → page slug on riftbound.org (/products/<slug>, photo /images/products/<slug>.webp).
 * Slugs read from https://riftbound.org/products (20/12/2026). One polite request per photo, only for what is missing.
 */
export const RIFTBOUND_SLUGS = {
  858985: 'arcane-box-set', 873304: 'lunar-revel-bundle-2026',
  917595: 'legacy-booster-display', 917596: 'legacy-vault', 917597: 'legacy-booster-pack',
  927122: 'legacy-pre-rift-kit-noxus', 927123: 'legacy-pre-rift-kit-ionia', 927124: 'legacy-pre-rift-kit-freljord',
  927125: 'legacy-pre-rift-kit-bilgewater', 927126: 'legacy-pre-rift-kit-piltover-zaun', 927127: 'legacy-pre-rift-kit-demacia',
  927128: 'legacy-champion-deck-garen', 927129: 'legacy-champion-deck-lux', 927130: 'legacy-champion-deck-ashe', 927131: 'legacy-champion-deck-tryndamere',
  927140: 'proving-grounds-2nd-edition', 927148: 'reckoning-booster-display', 927150: 'reckoning-booster-pack',
  914406: 'vendetta-pre-rift-kit',
  927158: 'reckoning-champion-deck-vayne', 927160: 'reckoning-champion-deck-shyvana',
};

async function fromRiftbound(sharp, catalog, force) {
  let done = 0;
  for (const [id, slug] of Object.entries(RIFTBOUND_SLUGS)) {
    const p = catalog.products[id]; if (!p) continue;
    const big = join(OUT, `${id}.webp`); const small = join(OUT, 'thumbs', `${id}.webp`);
    if (!force && existsSync(big) && existsSync(small)) { p.photo = true; continue; }
    try {
      const r = await fetch(`https://riftbound.org/images/products/${slug}.webp`, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const color = await writeCut(sharp, Buffer.from(await r.arrayBuffer()), big, small, CUT_OPTIONS[id]); done++;
      p.photo = true; if (color && !p.color) p.color = color;
    } catch (e) { console.log(`riftbound.org ${slug} : ${e.message}`); }
    await sleep(1500);
  }
  writeFileSync(CATALOG, JSON.stringify(catalog, null, 2) + '\n'); // `photo: true`: the app probes these files too
  console.log(`${done} images riftbound.org écrites`);
}

/** Sets sold without booster → catalog product whose photo stands for the set (public/sets/<code>.webp). */
export const SET_FROM_PRODUCT = { OGS: 845793, SGN: 898213, KDA: 920098, RWB: 862801, GRFT: 917164, LGC: 917597 };

async function main() {
  const recut = process.argv.includes('--recut');
  const force = process.argv.includes('--force') || recut;
  const dry = process.argv.includes('--dry');
  const { default: sharp } = await import('sharp');
  const catalog = JSON.parse(readFileSync(CATALOG, 'utf8'));
  const tcg = [];
  for (const group of Object.keys(GROUPS)) {
    const j = await getJson(`${API}/${group}/products`); await sleep(PAUSE);
    for (const p of j.results || []) if (isSealedProduct(p)) tcg.push({ productId: p.productId, name: p.name, group: Number(group) });
  }
  console.log(`${tcg.length} produits scellés TCGplayer`);
  const res = matchProducts(tcg, catalog.products);
  console.log(`${res.matches.length} associés (dont ${res.matches.filter((m) => m.alias).length} à la main)`);
  for (const m of res.matches) if (m.alias) console.log(`  [alias] ${m.tcgName} ↔ ${m.name}`);
  for (const d of res.doubtful) console.log(`  [douteux] ${d.tcgName} — ${d.reason} (${d.ids.join(', ')})`);
  console.log(`${res.unmatched.length} sans équivalent (ignorés) : ${res.unmatched.join(' | ')}`);
  if (dry) return;

  for (const m of res.matches) catalog.products[m.id].tcgId = m.tcgId;
  writeFileSync(CATALOG, JSON.stringify(catalog, null, 2) + '\n');
  mkdirSync(join(OUT, 'thumbs'), { recursive: true });
  const noImage = []; let done = 0;
  for (const m of res.matches) {
    const big = join(OUT, `${m.id}.webp`); const small = join(OUT, 'thumbs', `${m.id}.webp`);
    if (!force && existsSync(big) && existsSync(small)) continue;
    if (recut && !existsSync(big)) continue;
    try {
      const buf = await getImage(m.tcgId);
      const color = await writeCut(sharp, buf, big, small, CUT_OPTIONS[m.id]); done++;
      const p = catalog.products[m.id];
      if (color && !p.color) { p.color = color; writeFileSync(CATALOG, JSON.stringify(catalog, null, 2) + '\n'); }
    } catch (e) { noImage.push(`${m.name} (${m.tcgId}): ${e.message}`); }
    await sleep(PAUSE);
  }
  console.log(`${done} images écrites, ${noImage.length} sans image${noImage.length ? ' : ' + noImage.join(' | ') : ''}`);

  await fromRiftbound(sharp, catalog, process.argv.includes('--force'));

  for (const [code, id] of Object.entries(SET_FROM_PRODUCT)) {
    const src = join(OUT, `${id}.webp`); const file = join(SETS, `${code.toLowerCase()}.webp`);
    if (existsSync(file) || !existsSync(src)) continue;
    await sharp(src).resize(640, 640, { fit: 'inside' }).webp({ quality: 85, alphaQuality: 90 }).toFile(file);
    console.log(`extension ${code} : photo du produit ${id} → public/sets/${code.toLowerCase()}.webp`);
  }

  // Set boosters missing from public/sets
  for (const [group, code] of Object.entries(GROUPS)) {
    if (!code) continue;
    const file = join(SETS, `${code.toLowerCase()}.webp`);
    if (!process.argv.includes('--force') && existsSync(file)) continue;
    const bp = tcg.find((p) => p.group === Number(group) && /^[^-]+ - Booster Pack$/.test(p.name));
    if (!bp) { console.log(`booster ${code} : pas de « Booster Pack »`); continue; }
    try {
      const buf = await getImage(bp.productId);
      const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const ratio = removeWhiteBackground(data, info.width, info.height);
      const clean = ratio > 0.1 && ratio < 0.9;
      const src = clean ? sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).trim({ threshold: 1 }) : sharp(buf);
      await src.resize(640, 640, { fit: 'inside' }).webp({ quality: 82 }).toFile(file);
      console.log(`booster ${code} : ${bp.name} → public/sets/${code.toLowerCase()}.webp (${clean ? `détouré, fond ${(ratio * 100).toFixed(0)} %` : 'NON détouré'})`);
    } catch (e) { console.log(`booster ${code} : ${e.message}`); }
    await sleep(PAUSE);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e); process.exit(1); });
