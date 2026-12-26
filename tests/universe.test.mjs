// Deux univers (PLAN-jeux-arene.md, lot 1) : rf_universe + dernier onglet par univers (src/lib/universe.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  readUniverse, writeUniverse, readLastTab, writeLastTab, tabUniverse, normalizeUniverse,
  UNIVERSE_KEY, LAST_TAB_KEY, TABS_PC, TABS_MOBILE,
} from '../src/lib/universe.js';

const store = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

test('readLastTab : l’ancien onglet « matchs » est lu « matches »', () => {
  const s = store();
  s.setItem(LAST_TAB_KEY.jeux, 'matchs');
  assert.equal(readLastTab('jeux', s), 'matches');
});

test('rf_universe : premier lancement → collection, valeurs inconnues → collection', () => {
  const s = store();
  assert.equal(readUniverse(s), 'collection', 'rien en stock : collection');
  writeUniverse('jeux', s);
  assert.equal(readUniverse(s), 'jeux');
  assert.equal(s.getItem(UNIVERSE_KEY), 'jeux');
  writeUniverse('nimportequoi', s);
  assert.equal(readUniverse(s), 'collection', 'valeur inconnue → collection');
  assert.equal(normalizeUniverse('jeux'), 'jeux');
  assert.equal(normalizeUniverse(undefined), 'collection');
  assert.equal(normalizeUniverse(null), 'collection');
  // stockage indisponible : jamais d'exception
  assert.equal(readUniverse(null), 'collection');
});

test('dernier onglet mémorisé par univers (rf_last_tab_*)', () => {
  const s = store();
  assert.equal(readLastTab('jeux', s), null);
  writeLastTab('jeux', 'qg', s);
  writeLastTab('collection', 'scan', s);
  assert.equal(readLastTab('jeux', s), 'qg');
  assert.equal(readLastTab('collection', s), 'scan');
  assert.equal(s.getItem(LAST_TAB_KEY.jeux), 'qg');
  assert.equal(s.getItem(LAST_TAB_KEY.collection), 'scan');
  writeLastTab('jeux', 'decks', s);
  assert.equal(readLastTab('jeux', s), 'decks', 'écrasé au prochain onglet vu');
});

test('tabUniverse : decks / matchs / qg / table côté jeux, le reste côté collection', () => {
  for (const t of ['qg', 'decks', 'legendes', 'matches', 'table', 'tournois', 'meta', 'actus', 'codex', 'cercle', 'compet']) assert.equal(tabUniverse(t), 'jeux', t);
  for (const t of ['cards', 'collection', 'wishlist', 'value', 'scan', 'boxes', 'loans', 'trades']) assert.equal(tabUniverse(t), 'collection', t);
  for (const t of ['settings', 'more']) assert.equal(tabUniverse(t), null, t); // onglets communs aux deux univers
  assert.equal(tabUniverse('inconnu'), null);
  assert.deepEqual(TABS_PC.jeux, ['qg', 'decks', 'legendes', 'matches', 'tournois', 'meta', 'actus', 'codex', 'cercle', 'compet']);
  assert.deepEqual(TABS_MOBILE.jeux, ['qg', 'decks', 'table', 'matches', 'more']);
  assert.deepEqual(TABS_MOBILE.collection, ['collection', 'cards', 'scan', 'value', 'more']);
});
