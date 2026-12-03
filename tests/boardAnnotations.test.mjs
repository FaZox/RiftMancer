// PLAN-planche-deck.md § 9 — tests 5-7 : simplification, gomme (hitTest), nettoyage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const A = await import('../src/lib/boardAnnotations.js');

// ─── 5. simplifyPath : droite de 100 points → 2 points ; plafond 400 ─────────

test('simplifyPath : droite → 2 points, points arrondis, plafond 400', () => {
  const line = Array.from({ length: 100 }, (_, i) => [i * 1.4, i * 2.7]);
  const out = A.simplifyPath(line);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0], [0, 0]);
  assert.deepEqual(out[1], [139, 267]);
  // zigzag réel : gardé
  const zig = Array.from({ length: 50 }, (_, i) => [i * 10, i % 2 ? 20 : 0]);
  assert.ok(A.simplifyPath(zig).length > 10);
  // plafond 400 points
  const many = Array.from({ length: 2000 }, (_, i) => [i, Math.sin(i) * 30]);
  assert.ok(A.simplifyPath(many).length <= 400);
  // entrée sale : points invalides retirés, coordonnées arrondies
  const dirty = A.simplifyPath([[1.2, 2.6], [null, 3], [10.9, 20.1], 'x']);
  assert.deepEqual(dirty, [[1, 3], [11, 20]]);
});

// ─── 6. hitTest : trait, flèche, ellipse, texte ; rien → -1 ──────────────────

test('hitTest : retrouve chaque type d’élément, -1 si rien dessous', () => {
  const items = [
    { t: 'pen', c: '#16e0ff', w: 6, p: [[100, 100], [200, 100], [300, 140]] },
    { t: 'arrow', c: '#e8c973', w: 6, a: [400, 100], b: [500, 100] },
    { t: 'ell', c: '#ff2e63', w: 6, a: [600, 100], b: [700, 200] },
    { t: 'text', c: '#ffffff', w: 6, p: [800, 300], s: 'Tech vs Kai’Sa' },
  ];
  assert.equal(A.hitTest(items, [150, 103], 5), 0, 'sur le trait');
  assert.equal(A.hitTest(items, [450, 102], 5), 1, 'sur la flèche');
  assert.equal(A.hitTest(items, [498, 100], 5), 1, 'sur la pointe de la flèche');
  assert.equal(A.hitTest(items, [650, 101], 5), 2, 'sur le haut de l’ellipse');
  assert.equal(A.hitTest(items, [650, 150], 5), -1, 'au milieu de l’ellipse : rien');
  assert.equal(A.hitTest(items, [810, 290], 5), 3, 'dans le rectangle du texte');
  assert.equal(A.hitTest(items, [50, 50], 5), -1, 'rien sous le point');
  // le dernier dessiné est au-dessus
  const two = [
    { t: 'pen', c: '#16e0ff', w: 6, p: [[0, 0], [100, 0]] },
    { t: 'pen', c: '#ff2e63', w: 6, p: [[0, 2], [100, 2]] },
  ];
  assert.equal(A.hitTest(two, [50, 1], 4), 1);
  // arrowHead : deux points de part et d’autre de la direction
  const [h1, h2] = A.arrowHead([0, 0], [100, 0], 6);
  assert.ok(h1[1] > 0 && h2[1] < 0, 'pointe des deux côtés de l’axe');
  assert.ok(Math.hypot(h1[0] - 100, h1[1]) > 10, 'longueur 4,5 × w');
});

// ─── 7. sanitizeBoard : types / couleurs inconnus retirés, plafonds appliqués

test('sanitizeBoard : invalides retirés, > 300 tronqué, texte coupé à 80, coordonnées bornées', () => {
  const items = [
    { t: 'pen', c: '#ff2e63', w: 6, p: [[10, 10], [20, 20]] },
    { t: 'cercle', c: '#ff2e63', w: 6 },                        // type inconnu → retiré
    { t: 'pen', c: '#123456', w: 6, p: [[0, 0], [5, 5]] },       // couleur inconnue → retirée
    { t: 'pen', c: '#16e0ff', w: 99, p: [[0, 0], [5, 5]] },       // épaisseur inconnue → défaut 6
    { t: 'arrow', c: '#e8c973', w: 6, a: [0, 0], b: [9999, 0] }, // coordonnée hors [-200, 2200] → retirée
    { t: 'text', c: '#ffffff', w: 3, p: [100, 100], s: 'x'.repeat(200) },
    { t: 'ell', c: '#16e0ff', w: 12, a: [0, 0], b: [50, 50], extra: 1 },
  ];
  const out = A.sanitizeBoard({ id: 'deck:1', v: 1, items });
  assert.equal(out.items.length, 4);
  assert.equal(out.items[1].w, 6, 'épaisseur par défaut');
  assert.equal(out.items[2].s.length, 80, 'texte coupé à 80');
  assert.deepEqual(Object.keys(out.items[3]).sort(), ['a', 'b', 'c', 't', 'w'], 'champs normalisés');
  // plafond 300 éléments
  const big = A.sanitizeBoard({ items: Array.from({ length: 500 }, (_, i) => ({ t: 'ell', c: '#16e0ff', w: 3, a: [i, 0], b: [i + 5, 5] })) });
  assert.equal(big.items.length, A.ANN_MAX);
  // entrée non liste → items vide, pas d’exception
  assert.deepEqual(A.sanitizeBoard(null).items, []);
  assert.deepEqual(A.sanitizeBoard({ items: 'nope' }).items, []);
});

// toSvg / strokeToCanvas : une seule définition géométrique (formes produites)
test('toSvg produit les 4 formes ; strokeToCanvas ne plante sur aucun type', () => {
  const items = [
    { t: 'pen', c: '#16e0ff', w: 6, p: [[1, 2], [3, 4]] },
    { t: 'arrow', c: '#e8c973', w: 6, a: [0, 0], b: [10, 10] },
    { t: 'ell', c: '#ff2e63', w: 6, a: [0, 0], b: [20, 10] },
    { t: 'text', c: '#ffffff', w: 6, p: [5, 50], s: 'A <b> & "x"' },
  ];
  assert.match(A.toSvg(items[0]), /^<path d="M1 2 L3 4"/);
  assert.match(A.toSvg(items[1]), /<line x1="0" y1="0" x2="10" y2="10"/);
  assert.match(A.toSvg(items[2]), /<ellipse cx="10" cy="5" rx="10" ry="5"/);
  assert.match(A.toSvg(items[3]), /A &lt;b&gt; &amp; &quot;x&quot;/);
  const calls = [];
  const ctx = new Proxy({}, {
    get(_t, p) {
      if (p === 'measureText') return () => ({ width: 10 });
      return (...a) => { calls.push(String(p)); };
    },
    set() { return true; },
  });
  for (const it of items) A.strokeToCanvas(ctx, it);
  assert.ok(calls.includes('stroke') && calls.includes('fillText'));
});
