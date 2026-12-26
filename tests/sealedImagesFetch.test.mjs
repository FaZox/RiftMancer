// Sealed pictures: matching TCGplayer products to the catalog, background removal.
import test from 'node:test';
import assert from 'node:assert/strict';
const { canonName, matchProducts, isSealedProduct, removeWhiteBackground, cutoutProduct, dominantColor } = await import('../scripts/fetch-sealed-images.mjs');

test('canonName: the same key on both sides', () => {
  const pairs = [
    ['Origins - Champion Deck (Jinx)', 'Jinx Champion Deck'],
    ['Origins - Booster Display', 'Origins Booster Box'],
    ['Origins - Booster Display Case', 'Origins Case (6x Booster Box)'],
    ['Origins - Booster Pack', 'Origins Booster'],
    ['Unleashed - Sleeved Booster Pack', 'Unleashed Sleeved Booster'],
    ['Spiritforged - Pre-Rift Event Kit', 'Spiritforged: Pre-Rift Event Kit'],
    ['Vendetta - Vault Bundle', 'Vendetta Vault'],
    ['Vendetta - Showdown Decks: Zed vs Shen', 'Zed vs Shen Showdown Decks'],
    ['Radiance - Nexus Night Promo Pack', 'Radiance Nexus Night Promo Booster'],
  ];
  for (const [tcg, cm] of pairs) assert.equal(canonName(tcg, { tcg: true }), canonName(cm), tcg);
  assert.notEqual(canonName('Origins - Champion Deck (Jinx) Display', { tcg: true }), canonName('Jinx Champion Deck'));
});

test('isSealedProduct: no Rarity field', () => {
  assert.equal(isSealedProduct({ extendedData: [{ name: 'Rarity', value: 'Rare' }] }), false);
  assert.equal(isSealedProduct({ extendedData: [] }), true);
  assert.equal(isSealedProduct({}), true);
});

test('matchProducts: set, kind, aliases, languages, one picture per product', () => {
  const cat = {
    1: { name: 'Jinx Champion Deck', set: 'OGN', kind: 'deck' },
    2: { name: 'Origins Booster', set: 'OGN', kind: 'booster' },
    3: { name: 'Origins Booster (French)', set: 'OGN', kind: 'booster', lang: 'FR' },
    4: { name: 'Unleashed Booster', set: 'UNL', kind: 'booster' },
    5: { name: 'Secret Garden Box Set', set: null, kind: 'coffret' },
    6: { name: 'Garen Champion Deck', set: null, kind: 'deck' },
  };
  const tcg = [
    { productId: 10, name: 'Origins - Champion Deck (Jinx)', group: 24344 },
    { productId: 11, name: 'Origins - Booster Pack', group: 24344 },
    { productId: 12, name: 'Origins - Champion Deck (Jinx) Display', group: 24344 },
    { productId: 13, name: 'Secret Garden Box', group: 24977 },
    { productId: 14, name: 'Legacy - Champion Deck (Garen)', group: 24832 },
    { productId: 15, name: 'Vendetta - Booster Pack', group: 24698 },
  ];
  const r = matchProducts(tcg, cat);
  assert.deepEqual(r.matches.map((m) => [m.tcgId, m.id]), [[10, '1'], [11, '2'], [13, '5'], [14, '6']]);
  assert.equal(r.matches.find((m) => m.id === '5').alias, true);
  assert.deepEqual(r.unmatched, ['Origins - Champion Deck (Jinx) Display', 'Vendetta - Booster Pack']);
  assert.equal(r.doubtful.length, 0);
});

test('removeWhiteBackground: fills from the borders only', () => {
  const w = 5; const h = 5; const px = new Uint8Array(w * h * 4).fill(255);
  const set = (x, y, v) => { const i = (y * w + x) * 4; px[i] = px[i + 1] = px[i + 2] = v; };
  for (let y = 1; y < 4; y++) for (let x = 1; x < 4; x++) set(x, y, 20); // dark box
  set(2, 2, 255); // inner white stays
  const ratio = removeWhiteBackground(px, w, h);
  assert.equal(px[3], 0);
  assert.equal(px[(2 * w + 2) * 4 + 3], 255);
  assert.equal(px[(1 * w + 1) * 4 + 3], 255);
  assert.ok(ratio > 0.5 && ratio < 0.7);
});

const grid = (w, h, bg = 255) => { const px = new Uint8Array(w * h * 4).fill(bg); for (let i = 3; i < px.length; i += 4) px[i] = 255; return px; };
const put = (px, w, x, y, [r, g, b]) => { const i = (y * w + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; };

const A = (px, w, x, y) => px[(y * w + x) * 4 + 3];

test('cutoutProduct: background cleared, solid inside kept, edge fades over a few pixels', () => {
  const w = 24; const h = 24; const px = grid(w, h);
  for (let y = 4; y < 20; y++) for (let x = 4; x < 20; x++) put(px, w, x, y, [200, 30, 30]);
  put(px, w, 10, 10, [255, 255, 255]); // small inner white (< 400 px) stays
  const ratio = cutoutProduct(px, w, h);
  assert.equal(A(px, w, 0, 0), 0);
  assert.equal(A(px, w, 12, 12), 255);
  assert.equal(A(px, w, 10, 10), 255);
  const edge = [3, 4, 5, 6].map((x) => A(px, w, x, 12));
  assert.ok(edge[0] < edge[1] && edge[1] < edge[3], `progressive ${edge}`);
  assert.ok(ratio > 0.3 && ratio < 0.6);
});

test('cutoutProduct: a large enclosed flat white area is cleared, pale-grey border halo too', () => {
  const w = 60; const h = 60; const px = grid(w, h);
  for (let y = 5; y < 55; y++) for (let x = 5; x < 55; x++) put(px, w, x, y, [20, 20, 60]);
  for (let y = 15; y < 45; y++) for (let x = 15; x < 45; x++) put(px, w, x, y, [255, 255, 255]); // 900 px hole
  for (let x = 0; x < w; x++) put(px, w, x, 0, [225, 226, 224]); // halo, not pure white
  cutoutProduct(px, w, h);
  assert.equal(A(px, w, 30, 30), 0);
  assert.equal(A(px, w, 30, 0), 0);
  assert.equal(A(px, w, 8, 30), 255);
});

test('dominantColor: the vivid hue wins over grey, transparent pixels are ignored', () => {
  const w = 4; const h = 4; const px = grid(w, h, 128);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) put(px, w, x, y, [20, 160, 60]);
  put(px, w, 3, 0, [250, 0, 0]); px[(0 * w + 3) * 4 + 3] = 0; // transparent red
  const c = dominantColor(px);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  assert.ok(g > r && g > b, c);
  assert.equal(Math.max(r, g, b), Math.round(0.85 * 255));
  assert.equal(dominantColor(new Uint8Array(16)), null);
});

test('cutoutProduct: a cream box is kept (strict fallback) and a dark « x16 » bubble is dropped', async () => {
  const { cutoutProduct } = await import('../scripts/fetch-sealed-images.mjs');
  const w = 200, h = 120; const px = new Uint8Array(w * h * 4).fill(255);
  const set = (x, y, r, g, b) => { const i = (y * w + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255; };
  for (let y = 10; y < 110; y++) for (let x = 10; x < 100; x++) set(x, y, 250, 244, 230); // cream box
  for (let y = 10; y < 40; y++) for (let x = 10; x < 100; x++) set(x, y, 200, 90, 30); // coloured band
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if ((x - 150) ** 2 + (y - 60) ** 2 < 20 * 20) set(x, y, 10, 10, 10); // bubble
  cutoutProduct(px, w, h);
  assert.ok(px[(70 * w + 50) * 4 + 3] > 200, 'cream box body kept');
  assert.equal(px[(60 * w + 150) * 4 + 3], 0, 'bubble removed');
});

test('cutoutProduct solid: white artwork up to the edge stays, background and hanger hole are cleared', () => {
  const w = 100, h = 100;
  const px = new Uint8ClampedArray(w * h * 4).fill(255);
  const blue = (x, y) => px.set([120, 180, 220, 255], (y * w + x) * 4);
  // blue box 15..84 with a white panel inside, a 3 px white gap to the outside and a white hanger hole
  for (let y = 15; y < 85; y++) for (let x = 15; x < 85; x++) {
    const panel = x >= 30 && x < 70 && y >= 50 && y < 75, gap = x < 30 && y >= 60 && y < 63, hole = x >= 40 && x < 60 && y >= 20 && y < 32;
    if (!panel && !gap && !hole) blue(x, y);
  }
  cutoutProduct(px, w, h, { solid: true, holes: [[0.5, 0.26]] });
  const a = (x, y) => px[(y * w + x) * 4 + 3];
  assert.equal(a(2, 2), 0);
  assert.equal(a(50, 26), 0);
  assert.equal(a(50, 62), 255);
  assert.equal(a(50, 45), 255);
});
