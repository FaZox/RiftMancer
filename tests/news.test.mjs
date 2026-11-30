// Actus (PLAN-jeux-pages.md § 6) : src/lib/news.js.
import { test } from 'node:test';

import assert from 'node:assert/strict';

const { buildNews, mergeNews, filterNews, relativeDate, NEWS_KINDS } = await import('../src/lib/news.js');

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
