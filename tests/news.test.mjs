// Actus (PLAN-jeux-pages.md § 6) : src/lib/news.js.
import { test } from 'node:test';

import assert from 'node:assert/strict';
import './helpers.mjs';

const { buildNews, mergeNews, filterNews, relativeDate, NEWS_KINDS, pourToi, decksHitByBan, pinnedBan, filterByTheme, recentNewCardIds, writeNewCards } = await import('../src/lib/news.js');

const NOW = new Date(2026, 10, 29, 12, 0, 0).getTime();
const DAY = 864e5;

test('buildNews : banlist avec pastille « te concerne » quand un deck est touché', () => {
  const ban = { updatedAt: '2026-11-27', formats: { standard: { banned: ['ogn-001-298', { name: 'Some English Name', ids: ['ogn-002-298'] }] } } };
  const decks = [{ id: 'd1', deleted: false, cards: [{ cardId: 'ogn-001-298', quantity: 1 }] }, { id: 'd2', deleted: false, cards: [] }];
  const items = buildNews({ ban, decks, now: NOW });
  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'ban');
  assert.deepEqual(items[0].cards, ['ogn-001-298', 'ogn-002-298'], 'les noms anglais sans id ne passent pas le filtre idLike');
  assert.equal(items[0].concerns.length, 1);
  assert.match(items[0].concerns[0], /deck/);
});

test('buildNews : contenu, prochaine soirée, sceaux', () => {
  const items = buildNews({
    notices: { cartes: { added: 12, count: 1408 } },
    event: { name: 'Soirée #7', dateIso: '2026-12-04T20:00:00', place: 'chez Hugo', format: 'Suisse' },
    seals: [{ id: 'h', name: 'Hugo', exportedAt: NOW - DAY }],
    now: NOW,
  });
  assert.deepEqual(items.map(i => i.kind).sort(), ['cer', 'cer', 'off']);
  const ev = items.find(i => i.id.startsWith('event-'));
  assert.match(ev.title, /Soirée #7/);
  assert.match(ev.text, /chez Hugo/);
});

test('mergeNews : dédoublonne par id et trie par date décroissante', () => {
  const a = [{ id: 'x', date: 1, kind: 'off' }, { id: 'y', date: 3, kind: 'ban' }];
  const b = [{ id: 'x', date: 99, kind: 'off' }];
  const merged = mergeNews(a, b);
  assert.equal(merged.length, 2);
  assert.deepEqual(merged.map(i => i.id), ['y', 'x']);
});

test('filterNews : onglets de la maquette', () => {
  const items = [{ id: '1', kind: 'ban' }, { id: '2', kind: 'cer' }, { id: '3', kind: 'ban' }];
  assert.deepEqual(NEWS_KINDS, ['tout', 'ban', 'spo', 'res', 'off', 'cer']);
  assert.equal(filterNews(items, 'tout').length, 3);
  assert.deepEqual(filterNews(items, 'ban').map(i => i.id), ['1', '3']);
  assert.equal(filterNews(items, 'spo').length, 0);
});

test('relativeDate : aujourd’hui / hier / il y a n jours / date', () => {
  assert.equal(relativeDate(NOW, NOW), 'aujourd’hui');
  assert.equal(relativeDate(NOW - DAY + 3600e3, NOW), 'aujourd’hui');
  assert.equal(relativeDate(NOW - DAY, NOW), 'hier');
  assert.equal(relativeDate(NOW - 3 * DAY, NOW), 'il y a 3 jours');
  assert.match(relativeDate(NOW - 40 * DAY, NOW), /oct/);
});


test('decksHitByBan : Standard uniquement, comparaison par oracle (Q1)', () => {
  const getCard = (id) => ({ id, oracle: id === 'ogn-001-298' || id === 'ogn-001-298b' ? 'O1' : null, code: id });
  const ban = { updatedAt: '2026-11-23', formats: { standard: { banned: ['ogn-001-298'] }, '2v2': { banned: ['ven-002-166'] } } };
  const decks = [
    { id: 'd1', deleted: false, cards: [{ cardId: 'ogn-001-298b', quantity: 1 }] },   // même oracle → touché
    { id: 'd2', deleted: false, cards: [{ cardId: 'ven-002-166', quantity: 1 }] },      // bannie en 2v2 seulement → PAS touché
    { id: 'd3', deleted: true, cards: [{ cardId: 'ogn-001-298', quantity: 1 }] },       // supprimé → ignoré
    { id: 'd4', deleted: false, cards: [] },
  ];
  const hit = decksHitByBan(ban, decks, getCard);
  assert.deepEqual(hit.map(h => h.deckId), ['d1']);
  assert.deepEqual(hit[0].cards, ['ogn-001-298b']);
});

test('pourToi : priorité banlist > cartes > soirée, 3 max (2 sur téléphone)', () => {
  const ban ={ updatedAt: '2026-11-23', formats: { standard: { banned: ['ogn-001-298'] } } };
  const decks = [{ id: 'd1', deleted: false, cards: [{ cardId: 'ogn-001-298' }] }];
  const event = { name: 'Soirée #7', dateIso: new Date(NOW + 2 * DAY).toISOString(), place: 'chez Max', format: 'Standard' };
  const all = pourToi({ ban, decks, newCards: ['ogn-005-298'], wishlist: { byCard: { 'ogn-005-298': 1 } }, event, now: NOW }, );
  // decksHitByBan a besoin du matcher : sans carte connue, aucun deck touché → alerte ban absente
  assert.ok(all.every(a => a.kind !== 'ban'), 'sans carte du catalogue, pas d’alerte ban');
  assert.ok(all.some(a => a.kind === 'cards'), 'alerte nouvelles cartes');
  assert.ok(all.some(a => a.kind === 'event'), 'alerte soirée');
  assert.ok(all.length <= 3);
  assert.equal(pourToi({ event, now: NOW }, ).length, 1);
  assert.deepEqual(pourToi({}, NOW ? { now: NOW } : {}), []);
  // max = 2 (téléphone)
  const many = pourToi({ ban: null, newCards: ['a-1-1'], wishlist: null, event, now: NOW, max: 2 });
  assert.ok(many.length <= 2);
  // nouvelles cartes SANS souhait → pas d'alerte (la carte discrète du fil suffit, § 6.3)
  assert.ok(pourToi({ newCards: ['ogn-005-298'], wishlist: { byCard: {} }, now: NOW }).every(a => a.kind !== 'cards'));
  assert.equal(all.find(a => a.kind === 'cards').cardId, 'ogn-005-298');
});

test('pinnedBan : la banlist la plus récente est épinglée', () => {
  const items = [
    { id: 'b1', flags: ['ban'], date: NOW - 90 * DAY },
    { id: 'b2', flags: ['ban'], date: NOW - 5 * DAY },
    { id: 'x', flags: [], date: NOW - DAY },
  ];
  assert.equal(pinnedBan(items).id, 'b2');
  assert.equal(pinnedBan([{ id: 'y', flags: [] }]), null);
  assert.equal(pinnedBan([]), null);
});

test('filterByTheme + nouvelles cartes installées (rf_new_cards, ≤ 14 j)', () => {
  const items = [{ id: '1', theme: 'rules' }, { id: '2', theme: 'comp' }, { id: '3', kind: 'fr' }];
  assert.equal(filterByTheme(items, 'tout').length, 3);
  assert.deepEqual(filterByTheme(items, 'rules').map(i => i.id), ['1']);
  assert.deepEqual(filterByTheme(items, 'fr').map(i => i.id), ['3']);
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  writeNewCards(['ogn-001-298', 'bad id'], NOW - 2 * DAY, storage);
  writeNewCards(['ven-002-166'], NOW - 20 * DAY, storage);   // trop vieille
  assert.deepEqual(recentNewCardIds(NOW, storage), ['ogn-001-298'], 'seules les ≤ 14 j, ids valides');
});

test('notifications PC (actusNotify) : listes renvoyées par refreshWorld, une fois par annonce, rien au premier lancement', async () => {
  const { notifyNewActus, notifyAfterRefresh } = await import('../src/lib/actusNotify.js');
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  const today = new Date(NOW).toISOString().slice(0, 10);
  const ban = { id: 'prb:new-ban', date: today, flags: ['ban'], theme: 'rules', level: 'main', title: 'Nouvelle liste' };
  const fired = [];
  const notify = (t, b) => fired.push([t, b]);
  assert.deepEqual(notifyNewActus(null, [ban], { storage, notify, now: NOW }), [], 'couche précédente sans items : rien');
  assert.equal(notifyNewActus([], [ban], { storage, notify, now: NOW }).length, 1);
  assert.equal(fired.length, 1);
  assert.equal(notifyNewActus([], [ban], { storage, notify, now: NOW }).length, 0, 'déjà notifiée');
  assert.deepEqual(notifyAfterRefresh({ ok: true, cached: true }), [], 'lecture en cache : rien');
});
