// Sealed photos: probe once, sealedImage() answers a path or null.
import test from 'node:test';
import assert from 'node:assert/strict';

const present = new Set(['/sealed/thumbs/10.webp']);
globalThis.Image = class {
  set src(v) { queueMicrotask(() => { if (present.has(v)) { this.naturalWidth = 240; this.onload?.(); } else this.onerror?.(); }); }
};
const m = await import('../src/lib/sealedImages.js');

test('sealedImageIds: only the products with a known photo', () => {
  const products = { 10: { tcgId: 1 }, 11: {}, 12: { tcgId: 3 } };
  assert.deepEqual(m.sealedImageIds(products), ['10', '12']);
  assert.deepEqual(m.sealedImageIds({ version: 1, products }), ['10', '12']);
  assert.deepEqual(m.sealedImageIds({ 13: { photo: true }, 14: {} }), ['13']);
  assert.deepEqual(m.sealedImageIds(null), []);
});

test('sealedImage: null before the probe, the path after, only for existing files', async () => {
  assert.equal(m.sealedImage(10), null);
  assert.equal(await m.initSealedImages({ 10: { tcgId: 1 }, 12: { tcgId: 3 }, 11: {} }), 1);
  assert.equal(m.sealedImage(10), '/sealed/10.webp');
  assert.equal(m.sealedImage('10', { thumb: true }), '/sealed/thumbs/10.webp');
  assert.equal(m.sealedImage(12), null);
  assert.equal(m.sealedImage(11), null);
  assert.equal(m.sealedImage(null), null);
});

test('sealedImageAliases: a language version shows the photo of its base product', () => {
  const products = {
    1: { set: 'OGN', kind: 'display', name: 'Origins Booster Box', tcgId: 5 },
    2: { set: 'OGN', kind: 'display', name: 'Origins Booster Box (French)', lang: 'FR' },
    3: { set: 'OGN', kind: 'display', name: 'Origins Booster Box (Chinese, Jumbo)', lang: 'CN' },
    4: { set: 'OGN', kind: 'booster', name: 'Origins Booster (French)', lang: 'FR' },
  };
  assert.deepEqual(m.sealedImageAliases(products), { 2: '1', 3: '1' });
});

test('sealedImage: falls back on the base product photo', async () => {
  m._resetSealedImages();
  await m.initSealedImages({ 10: { set: 'OGN', kind: 'deck', name: 'Jinx Champion Deck', tcgId: 1 }, 20: { set: 'OGN', kind: 'deck', name: 'Jinx Champion Deck (French)' } });
  assert.equal(m.sealedImage(20, { thumb: true }), '/sealed/thumbs/10.webp');
  assert.equal(m.sealedImage(21), null);
});
