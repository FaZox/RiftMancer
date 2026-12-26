import './helpers.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sealedLangGroups, sealedMainProducts } from '../src/lib/sealedCatalog.js';
import { romanNumeral, boxCode, vaultModel, vaultSummary, messagerEntries, adjustQtyRecord, adjustPreorder, receivePreorder, toggleWanted, productRecord, outGroup, typeOf, tally, screenModel, isWide, productBadge } from '../src/lib/sealedVault.js';

const catalog = {
  1: { kind: 'display', set: 'OGN', name: 'Origins Booster Box', nameFr: 'Display Origines', lang: null, dateAdded: '2025-08-28' },
  2: { kind: 'booster', set: 'OGN', name: 'Origins Booster', nameFr: null, lang: null, dateAdded: '2025-08-28' },
  3: { kind: 'deck', set: 'OGN', name: 'Jinx Champion Deck', nameFr: null, lang: null, dateAdded: '2025-08-28' },
  4: { kind: 'display', set: 'SFD', name: 'Spiritforged Booster Box', nameFr: null, lang: null, dateAdded: '2026-02-01' },
  5: { kind: 'vault', set: null, name: 'Mystery Vault', nameFr: null, lang: null, dateAdded: null },
};
const prices = { sealed: { 1: [100, 80, 95, 98], 2: [10, 8, 10, 10], 4: [50, 49, 50, 50] } };
const items = [
  { id: 'a', cmProductId: 1, qty: 2, name: 'Display', paid: 60 },
  { id: 'b', cmProductId: 1, qty: 1, name: 'Display', status: 'preorder', dueAt: '2027-01-05' },
  { id: 'c', cmProductId: 2, qty: 0, wanted: true, name: 'Booster' },
  { id: 'd', name: 'Truc maison', qty: 1, kind: 'autre' },
];

test('romanNumeral, boxCode', () => {
  assert.equal(romanNumeral(4), 'IV'); assert.equal(romanNumeral(14), 'XIV'); assert.equal(romanNumeral(0), '');
  assert.equal(boxCode(catalog[3]), 'JINX'); assert.equal(boxCode(catalog[1]), 'OGN');
});

test('vaultModel : chapitres par set (le plus ancien d\'abord, sans set à la fin), quantités et précommandes', () => {
  const m = vaultModel(catalog, items, prices);
  assert.deepEqual(m.chapters.map(c => c.set), ['OGN', 'SFD', '']);
  const ogn = m.chapters[0];
  assert.equal(ogn.total, 3); assert.equal(ogn.owned, 1); assert.equal(ogn.pct, 33); assert.equal(ogn.value, 200);
  const disp = ogn.products.find(p => p.id === '1');
  assert.equal(disp.qty, 2); assert.equal(disp.pre, 1);
  assert.deepEqual(m.loose.map(s => s.id), ['d']);
  assert.equal(m.totalProducts, 5); assert.equal(m.ownedProducts, 1);
});

test('vaultModel : mode Possédés, recherche (nom français), type', () => {
  assert.deepEqual(vaultModel(catalog, items, prices, { mode: 'owned' }).chapters.map(c => c.products.map(p => p.id)), [['1']]);
  assert.deepEqual(vaultModel(catalog, items, prices, { query: 'origines' }).chapters[0].products.map(p => p.id), ['1']);
  assert.deepEqual(vaultModel(catalog, items, prices, { kind: 'booster' }).chapters[0].products.map(p => p.id), ['2']);
  const byValue = vaultModel(catalog, items, prices, { sort: 'value' }).chapters[0].products.map(p => p.id);
  assert.equal(byValue[0], '1');
});

test('vaultSummary : valeur sans les précommandes, reliques', () => {
  const s = vaultSummary(catalog, items, prices);
  assert.equal(s.totals.value, 200 + 0); assert.equal(s.owned, 1); assert.equal(s.total, 5);
});

test('messagerEntries : précommande proche, bonne affaire sur un souhait, alerte', () => {
  const now = Date.parse('2026-12-20T10:00:00Z');
  const e = messagerEntries({ items: [...items, { id: 'e', cmProductId: 4, qty: 1, targetPrice: 60, name: 'SFD Box' }], prices: { sealed: { ...prices.sealed, 99: [1, 1, 1, 1] } }, catalog, now });
  assert.deepEqual(e.map(x => x.type), ['new', 'preorder', 'deal', 'alert']);
  assert.equal(e[1].date, '2027-01-05'); assert.equal(e[2].pct, 20);
});

test('adjustQtyRecord : +1, −1 sans passer sous 0, création', () => {
  const lines = [items[0], items[1]];
  assert.equal(adjustQtyRecord(lines, 1, catalog[1], '1').qty, 3);
  assert.equal(adjustQtyRecord(lines, -1, catalog[1], '1').qty, 1);
  assert.equal(adjustQtyRecord([{ id: 'z', qty: 0 }], -1, catalog[1], '1'), null);
  const n = adjustQtyRecord([], 1, catalog[2], '2');
  assert.equal(n.cmProductId, 2); assert.equal(n.qty, 1); assert.equal(n.name, 'Origins Booster');
  assert.equal(adjustQtyRecord([items[2]], 1, catalog[2], '2').wanted, false);
});

test('toggleWanted : souhaite, retire, garde la ligne possédée', () => {
  assert.deepEqual(toggleWanted([], catalog[2], '2').save.wanted, true);
  assert.equal(toggleWanted([items[2]], catalog[2], '2').remove, 'c');
  assert.equal(toggleWanted([{ id: 'x', qty: 2, wanted: true }], catalog[2], '2').save.wanted, false);
  assert.equal(productRecord(catalog[1], '1').cmProductId, 1);
});

test('outGroup : règles de regroupement hors extension', () => {
  const g = (name, kind, set = null) => outGroup({ name, kind, set });
  assert.equal(g('Origins Booster', 'booster', 'OGN'), null);
  assert.equal(g('Legacy Booster Box', 'display'), 'legacy');
  assert.equal(g('Garen Champion Deck', 'deck'), 'legacy');
  assert.equal(g('The Reckoning Vault', 'vault'), 'reckoning');
  assert.equal(g('Worlds Bundle 2026', 'bundle'), 'worlds');
  assert.equal(g('Riftbound x T1 2025 Worlds Champion Signature Edition', 'coffret'), 'worlds');
  assert.equal(g('Arcane Box Set', 'coffret', 'ARC'), 'collector');
  assert.equal(g('K/DA Couture Collection Box', 'coffret'), 'collector');
  assert.equal(g('Lunar Revel Bundle', 'bundle', 'ARC'), 'events');
  assert.equal(g('Project K Promos Booster', 'booster'), 'events');
  assert.equal(g('Mystery Vault', 'vault'), 'vaults');
  assert.equal(typeOf('starter'), 'deck'); assert.equal(typeOf('autre'), 'coffret');
  assert.ok(isWide('bundle')); assert.ok(!isWide('kit'));
});

test('screenModel : extensions, hors extension, types, filtres', () => {
  const m = screenModel(catalog, items, prices, { today: Date.parse('2026-01-10') });
  assert.deepEqual(m.sets.map(c => c.set), ['OGN', 'SFD']);
  const ogn = m.sets[0];
  assert.equal(ogn.total, 3); assert.equal(ogn.owned, 1); assert.equal(ogn.pct, 33);
  assert.deepEqual(ogn.sections.map(s => s.key), ['boosters', 'decks']);
  assert.equal(m.outs.find(g => g.key === 'vaults').total, 1);
  assert.equal(m.types.find(t => t.key === 'display').total, 2);
  assert.equal(m.types.length, 7);
  assert.equal(m.refs, 1);
  const owned = screenModel(catalog, items, prices, { mode: 'owned' });
  assert.equal(owned.sets[0].products.length, 1); assert.equal(owned.sets[0].total, 3);
  const f = screenModel(catalog, items, prices, { typeSet: { display: 'SFD' } });
  assert.deepEqual(f.types.find(t => t.key === 'display').products.map(e => e.id), ['4']);
  assert.deepEqual(f.types.find(t => t.key === 'display').filters, ['OGN', 'SFD']);
  const q = screenModel(catalog, items, prices, { query: 'jinx' });
  assert.equal(q.sets[0].products.length, 1);
  assert.equal(tally([]).pct, 0);
});

test('productBadge : précommande, édition limitée', () => {
  assert.equal(productBadge({ name: 'Origins Booster', badges: [] }, { qty: 0, pre: 1 }), 'preorder');
  assert.equal(productBadge({ name: 'K/DA Couture Collection Box', kind: 'coffret', badges: [] }), 'limited');
  assert.equal(productBadge({ name: 'Origins Booster', badges: ['Limited'] }), 'limited');
  assert.equal(productBadge({ name: 'Jinx Champion Deck', kind: 'deck', badges: [] }), null);
});

test('sealedLangGroups : les versions de langue se rangent sous le produit anglais', () => {
  const c = {
    1: { kind: 'display', set: 'OGN', name: 'Origins Booster Box', lang: null },
    2: { kind: 'display', set: 'OGN', name: 'Origins Booster Box (French)', lang: 'FR' },
    3: { kind: 'display', set: 'OGN', name: 'Origins Booster Box (Chinese, Jumbo)', lang: 'CN' },
    4: { kind: 'coffret', set: 'ARC', name: 'Arcane Box Set (Chinese)', lang: 'CN' },
    5: { kind: 'deck', set: 'OGN', name: 'Champion Deck (Jinx)', lang: null },
    6: { kind: 'display', set: 'OGN', name: 'Origins Case (6x Booster Box)', lang: null },
    7: { kind: 'display', set: 'OGN', name: 'Origins Case (French)', lang: 'FR' },
  };
  const g = sealedLangGroups(c);
  assert.deepEqual(g.baseOf, { 2: '1', 3: '1', 7: '6' });
  assert.deepEqual(g.variantsOf[1].map(v => v.label), ['FR', 'CN · Jumbo']);
  assert.deepEqual(Object.keys(sealedMainProducts(c)), ['1', '4', '5', '6']);
});

test('vaultModel : une seule fiche par produit, les exemplaires d\'une autre langue y comptent', () => {
  const c = {
    1: { kind: 'display', set: 'OGN', name: 'Origins Booster Box', lang: null },
    2: { kind: 'display', set: 'OGN', name: 'Origins Booster Box (French)', lang: 'FR' },
  };
  const m = vaultModel(c, [{ id: 'x', cmProductId: 2, qty: 3, name: 'Display', lang: 'FR' }], null);
  assert.equal(m.chapters[0].products.length, 1);
  assert.equal(m.chapters[0].products[0].qty, 3);
  assert.equal(m.chapters[0].total, 1);
});

test('version en langue : son propre prix, et la langue choisie désigne le bon produit', async () => {
  const { productInLang } = await import('../src/lib/sealedCatalog.js');
  const cat = {
    1: { kind: 'display', set: 'OGN', name: 'Origins Booster Box', lang: null }, 2: { kind: 'display', set: 'OGN', name: 'Origins Booster Box (French)', lang: 'FR' },
    3: { kind: 'display', set: 'OGN', name: 'Origins Booster Box (Chinese, Slim)', lang: 'CN' }, 4: { kind: 'display', set: 'OGN', name: 'Origins Booster Box (Chinese, Jumbo)', lang: 'CN' },
  };
  const m = screenModel(cat, [{ id: 'a', cmProductId: 2, qty: 2, name: 'x' }, { id: 'b', cmProductId: 1, qty: 1, name: 'x' }], { sealed: { 1: [100, 90], 2: [60, 50] } });
  const e = m.sets.find(g => g.key === 'OGN').all[0];
  assert.equal(e.unit, 60); assert.equal(e.lang, 'FR'); assert.equal(e.value, 220); assert.equal(m.value, 220);
  assert.equal(productInLang(cat, 1, 'FR'), '2'); assert.equal(productInLang(cat, 2, 'EN'), '1'); assert.equal(productInLang(cat, 2, ''), '2');
  assert.equal(productInLang(cat, 3, 'CN'), '3'); assert.equal(productInLang(cat, 1, 'CN'), '1');
});

test('soon: a missing price alone does not mean « Bientôt »', () => {
  const cat = { 1: { kind: 'display', set: 'OGN', name: 'A Box', lang: null }, 2: { kind: 'display', set: 'OGN', name: 'B Box', lang: null } };
  const prices = { sealed: { 1: [10, 9] } };
  const m = vaultModel(cat, [], prices, { mode: 'all' });
  const all = m.chapters.flatMap(c => c.products);
  assert.equal(all.find(e => e.id === '1').soon, false);
  assert.equal(all.find(e => e.id === '2').soon, false);
});

test('entryShown / sortEntries : souhaits, précommandes, recherche, prix inconnus à la fin', async () => {
  const { entryShown, sortEntries } = await import('../src/lib/sealedVault.js');
  const e = (name, unit, x = {}) => ({ product: { name, nameFr: null }, unit, change: null, owned: false, pre: 0, wanted: false, ...x });
  const list = [e('B', 5), e('A', null), e('C', 20, { wanted: true }), e('D', 1, { pre: 1, owned: true })];
  const names = (l) => l.map(x => x.product.name).join('');
  assert.equal(names(sortEntries(list, 'price-desc')), 'CBDA');
  assert.equal(names(sortEntries(list, 'price-asc')), 'DBCA');
  assert.equal(names(sortEntries(list, 'name')), 'ABCD');
  assert.equal(names(list.filter(x => entryShown(x, 'wanted'))), 'C');
  assert.equal(names(list.filter(x => entryShown(x, 'preorder'))), 'D');
  assert.equal(names(list.filter(x => entryShown(x, 'owned'))), 'D');
  assert.equal(names(list.filter(x => entryShown(x, 'all', 'b'))), 'B');
});

test('topCards: deck list or set cards, sorted by price, unpriced ones dropped', async () => {
  const { topCards } = await import('../src/lib/sealedTopCards.js');
  const cards = [{ id: 'a', name: 'A', set: 'OGN' }, { id: 'b', name: 'B', set: 'OGN' }, { id: 'c', name: 'C', set: 'OGN' }, { id: 'd', name: 'D', set: 'SFD' }];
  const prices = { cards: { a: [5, 9], b: [20, 30], d: [99, 99] } };
  const box = topCards({ kind: 'display', set: 'OGN' }, cards, prices, 5);
  assert.equal(box.source, 'set'); assert.deepEqual(box.cards.map(c => c.id), ['b', 'a']);
  const deck = topCards({ kind: 'deck', set: 'OGN', contents: { decklist: [{ cardId: 'a', n: 3 }, { cardId: 'c', n: 1 }] } }, cards, prices);
  assert.equal(deck.source, 'deck'); assert.deepEqual(deck.cards.map(c => [c.id, c.n]), [['a', 3]]);
  assert.equal(topCards({ kind: 'vault', set: 'OGN' }, cards, prices).source, null);
});

test('upcoming collections: Legacy and The Reckoning (incl. Vayne / Shyvana decks) are « soon » until their release', async () => {
  const { upcomingRelease, UPCOMING } = await import('../src/lib/sealedVault.js');
  const day = (d) => new Date(`${d}T12:00:00Z`).getTime();
  assert.equal(upcomingRelease('legacy', day('2026-12-20')), UPCOMING.legacy);
  assert.equal(upcomingRelease('legacy', day('2027-01-29')), null);
  assert.equal(upcomingRelease('worlds', day('2026-12-20')), null);
  assert.equal(outGroup({ kind: 'deck', set: null, name: 'Vayne Champion Deck' }), 'reckoning');
  const cat = { 1: { kind: 'booster', set: null, name: 'Legacy Booster', lang: null }, 2: { kind: 'booster', set: 'OGN', name: 'Origins Booster', lang: null } };
  const m = screenModel(cat, [], null, { today: day('2026-12-20') });
  assert.equal(m.legacy.find(g => g.key === 'legacy').soon, true);
  assert.equal(m.legacy.find(g => g.key === 'legacy').all[0].soon, true);
  assert.equal(m.sets.find(g => g.key === 'OGN').all[0].soon, false);
});

test('adjustPreorder / receivePreorder : précommander, + / −, annuler, recevoir', () => {
  const today = Date.parse('2026-12-24'); const p = { kind: 'vault', set: null, name: 'The Reckoning Vault' };
  const first = adjustPreorder([], 1, p, 9, today).save;
  assert.equal(first.status, 'preorder'); assert.equal(first.qty, 1); assert.equal(first.dueAt, '2027-04-30');
  const wish = adjustPreorder([{ id: 'w', qty: 0, wanted: true, targetPrice: 30 }], 1, p, 9, today).save;
  assert.equal(wish.id, 'w'); assert.equal(wish.wanted, false); assert.equal(wish.status, 'preorder'); assert.equal(wish.targetPrice, 30);
  const line = { ...first, id: 'x' };
  assert.equal(adjustPreorder([line], 1, p, 9, today).save.qty, 2);
  assert.equal(adjustPreorder([{ ...line, qty: 2 }], -1, p, 9, today).save.qty, 1);
  assert.deepEqual(adjustPreorder([line], -1, p, 9, today), { remove: 'x' });
  assert.equal(adjustPreorder([], -1, p, 9, today), null);
  assert.deepEqual(receivePreorder([line, { id: 's', qty: 1, status: 'stock' }]).map(l => [l.id, l.status, l.dueAt]), [['x', 'stock', null]]);
});
