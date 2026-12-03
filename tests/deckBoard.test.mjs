// @needs-private-files (scripts/run-tests.mjs: set aside in a public copy of the repository)
// PLAN-planche-deck.md § 9 — tests 1-4 (mise en page, empreinte, possédés) et 8 (dessin).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers.mjs';

const { loadCatalog } = await import('./helpers.mjs');
const m = await loadCatalog();
const W = await import('../src/lib/worldSources.js');
const B = await import('../src/lib/deckBoard.js');
const P = await import('../src/lib/boardPaint.js');
const { ownedByOracle } = await import('../src/lib/friendLists.js');
const { groupKey } = await import('../src/lib/cardsBrowser.js');

const getCard = (id) => m.getCardData(id);
const fx = (name) => readFileSync(new URL(`./fixtures/monde/${name}`, import.meta.url), 'utf8');
const deck369328 = W.rfrCodeToDeck(W.parseFrDeck(fx('rfr-deck-369328-2026-12-01.html')).code, getCard);

// ─── 1. layoutBoard sur la fixture Budapest (deck Ornn · PoW Kapi) ───────────

test('layoutBoard : légende, champion en 1ʳᵉ case, grille triée par coût, runes, champs couchés, RÉSERVE, pas de chevauchement', () => {
  const lay = B.layoutBoard(deck369328, getCard, { title: 'Ornn · PoW Kapi (1er)', footer: 'RiftMancer · Riftbound France · 28 nov. 2026' });
  assert.equal(lay.W, 2000);
  assert.ok(lay.H > 0);
  const legend = lay.items.find(i => i.zone === 'legend');
  assert.ok(legend, '1 légende');
  assert.equal(legend.cardId, 'sfd-189-221');
  const grid = lay.items.filter(i => i.zone === 'champion' || i.zone === 'main');
  assert.equal(grid[0].cardId, 'sfd-058-221', 'champion en 1ʳᵉ case');
  // grille triée par coût croissant (null en dernier) — champion (5) d'abord, puis main
  const main = grid.slice(1);
  const energies = main.map(i => getCard(i.cardId).energy ?? 99);
  for (let k = 1; k < energies.length; k++) assert.ok(energies[k] >= energies[k - 1], 'tri par coût');
  // perRow = formule du plan ; aucune carte de la grille ne dépasse la planche
  const perRow = Math.floor((B.BOARD_W - B.GRID_X - B.BOARD_PAD + B.CARD_GAP) / (B.CARD_W + B.CARD_GAP));
  for (const it of grid) {
    assert.ok(it.x >= B.GRID_X && it.x + it.w <= B.BOARD_W - B.BOARD_PAD + 1, 'dans la grille');
    assert.equal((it.x - B.GRID_X) % (B.CARD_W + B.CARD_GAP), 0);
  }
  const perLine = new Map();
  for (const it of grid) {
    const r = Math.floor((it.y - 150) / (B.CARD_H + B.CARD_GAP));
    perLine.set(r, (perLine.get(r) || 0) + 1);
  }
  assert.ok([...perLine.values()].every(n => n <= perRow), 'pas plus de perRow cartes par ligne');
  // runes « Calme x9 / Esprit x3 »
  assert.deepEqual(lay.runes.map(r => `${r.label} x${r.qty}`), ['Calme x9', 'Esprit x3']);
  assert.deepEqual(lay.runes.map(r => r.domain), ['calm', 'mind']);
  // 3 champs de bataille couchés (rot)
  const bf = lay.items.filter(i => i.zone === 'battlefield');
  assert.equal(bf.length, 3);
  assert.ok(bf.every(i => i.rot === true));
  // RÉSERVE présente (le deck a un side) + cartes du side après la ligne
  assert.ok(lay.sep && lay.sep.y > 0);
  const side = lay.items.filter(i => i.zone === 'side');
  assert.equal(side.length, 5);
  assert.ok(side.every(i => i.y > lay.sep.y));
  // aucune carte ne se chevauche
  const boxes = lay.items.map(i => ({ x: i.x, y: i.y, w: i.w, h: i.h }));
  for (let a = 0; a < boxes.length; a++) {
    for (let b = a + 1; b < boxes.length; b++) {
      const p = boxes[a], q = boxes[b];
      assert.ok(p.x + p.w <= q.x || q.x + q.w <= p.x || p.y + p.h <= q.y || q.y + q.h <= p.y, `chevauchement ${a}/${b}`);
    }
  }
  // titre / pied
  assert.equal(lay.title.text, 'Ornn · PoW Kapi (1er)');
  assert.equal(lay.title.sub, 'Calme / Esprit');
  assert.equal(lay.footer.text, 'RiftMancer · Riftbound France · 28 nov. 2026');
});

// ─── 2. sans side → sep null ; deck vide → titre seul, pas d'exception ──────

test('layoutBoard : sans side → sep null ; deck vide → pas d’exception', () => {
  const noSide = { legendId: 'sfd-189-221', championId: 'sfd-058-221', cards: deck369328.cards.filter(c => c.zone !== 'side') };
  const lay = B.layoutBoard(noSide, getCard);
  assert.equal(lay.sep, null);
  assert.ok(!lay.items.some(i => i.zone === 'side'));
  const empty = B.layoutBoard({ cards: [] }, getCard, { title: 'Vide' });
  assert.equal(empty.items.length, 0);
  assert.equal(empty.title.text, 'Vide');
  assert.ok(empty.H > 0);
  // entrées inconnues du catalogue : ignorées et comptées
  const ghost = B.layoutBoard({ cards: [{ cardId: 'xxx-999-999', quantity: 2, zone: 'main' }] }, getCard);
  assert.equal(ghost.unknown, 2);
  assert.equal(ghost.items.length, 0);
});

// ─── 3. empreinte de mise en page ────────────────────────────────────────────

test('layoutBoard : même deck → même key ; une quantité changée → key différente', () => {
  const a = B.layoutBoard(deck369328, getCard);
  const b = B.layoutBoard(deck369328, getCard);
  assert.equal(a.key, b.key);
  assert.match(a.key, /^[0-9a-f]{6}$/);
  const changed = { ...deck369328, cards: deck369328.cards.map(c => c.cardId === 'sfd-061-221' ? { ...c, quantity: 1 } : c) };
  assert.notEqual(B.layoutBoard(changed, getCard).key, a.key);
});

// ─── 4. boardOwnership : par oracle (une autre impression compte), side compris

test('boardOwnership : impression alternative = possédée ; le side compte', () => {
  const lay = B.layoutBoard(deck369328, getCard);
  // champion sfd-058-221 possède l’impression alternative sfd-058a-221 (même groupe)
  const groups = ownedByOracle([{ cardData: getCard('sfd-058a-221'), quantity: 1 }]);
  const ownedOf = (cardId) => groups.get(groupKey(getCard(cardId))) || 0;
  const missing = B.boardOwnership(lay, ownedOf);
  assert.equal(missing.get('sfd-058-221'), 0, 'champion possédé via son impression alternative');
  // side : ven-040-166 ×3, on en a 1 → il manque 2 (le side compte)
  const sideGroups = ownedByOracle([{ cardData: getCard('ven-040-166'), quantity: 1 }]);
  const ownedOf2 = (cardId) => sideGroups.get(groupKey(getCard(cardId))) || 0;
  const missing2 = B.boardOwnership(lay, ownedOf2);
  assert.equal(missing2.get('ven-040-166'), 2, 'side compris dans les manquantes');
  assert.ok(missing2.get('sfd-189-221') > 0, 'légende non possédée → manquante');
});

// ─── 8. paintBoard avec un contexte factice (enregistre les appels) ──────────

function fakeCtx() {
  const calls = [];
  const grad = () => ({ addColorStop: () => {} });
  const ctx = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'calls') return calls;
      if (prop === 'measureText') return () => ({ width: 42 });
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => { calls.push(String(prop)); return grad(); };
      if (typeof prop === 'string') {
        return (...args) => { calls.push(`${String(prop)}(${args.map(a => typeof a === 'number' ? Math.round(a) : typeof a === 'string' ? a : typeof a).join(',')})`); };
      }
      return undefined;
    },
    set(_t, prop, v) { calls.push(`set ${String(prop)}=${v}`); return true; },
  });
  return ctx;
}

test('paintBoard : une drawImage par carte présente, repli rectangle si image null, rotation par champ de bataille, annotations après les cartes', () => {
  const lay = B.layoutBoard(deck369328, getCard, { title: 'T', footer: 'F' });
  const ctx = fakeCtx();
  // une carte du main sans image (repli rectangle) ; les champs de bataille ont leur image
  const noImg = lay.items.find(i => i.zone === 'main').cardId;
  const images = new Map(lay.items.map(it => [it.cardId, it.cardId === noImg ? null : { img: it.cardId }]));
  P.paintBoard(ctx, lay, { images, missing: new Map([['sfd-058-221', 1]]), items: [{ t: 'pen', c: '#ff2e63', w: 6, p: [[10, 10], [50, 50]] }], scale: 1 });
  const calls = ctx.calls;
  const nCards = lay.items.length;
  const nNull = lay.items.filter(i => !images.get(i.cardId)).length;
  const draws = calls.filter(c => c.startsWith('drawImage'));
  assert.equal(draws.length, nCards - nNull, 'une drawImage par carte avec image');
  assert.equal(calls.filter(c => c.startsWith('rotate')).length, 3, 'une rotation par champ de bataille');
  // annotations dessinées APRÈS les cartes : le dernier stroke (trait pen) est après la dernière drawImage
  const lastDraw = calls.map((c, i) => [c, i]).filter(([c]) => c.startsWith('drawImage')).pop()[1];
  const lastStroke = calls.map((c, i) => [c, i]).filter(([c]) => c.startsWith('stroke')).pop()[1];
  assert.ok(lastStroke > lastDraw, 'annotations après les cartes');
  // bande « −n » pour la carte manquante (fillText avec −1)
  assert.ok(calls.some(c => c.includes('−1')), 'bande −n dessinée');
});
