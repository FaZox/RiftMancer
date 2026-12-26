// L18 — modules purs peu couverts : exporteurs CSV, statistiques de scan, demande d'ouverture d'un tournoi.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { generateCSV, getFormat, previewCSV, validateForExport, EXPORT_FORMATS, DEFAULT_FORMAT, downloadCSV } = await import('../src/lib/exporters/index.js');
const { escapeCSV, titleCase } = await import('../src/lib/exporters/csvUtils.js');
const { countScan, getScanStats, resetScanStats, recordBatchRate, getBatchRates } = await import('../src/lib/scanStats.js');
const { requestWorldEvent, peekWorldEvent, takeWorldEvent, onWorldEvent } = await import('../src/lib/worldNav.js');

const cards = [
  { quantity: 2, foil: false, condition: 'NM', cardData: { name: 'Jinx, Loose Cannon', set: 'OGN', collectorNumber: '299*', domains: ['fury', 'chaos'], type: 'LEGEND', rarity: 'epic' } },
  { quantity: 1, foil: true, promo: true, cardData: { name: 'Ember "Monk"', collectorNumber: '167' } },
  { quantity: 3, foil: true, cardData: { set: 'OGN', collectorNumber: '299*', name: 'x' } },
];

test('escapeCSV et titleCase', () => {
  assert.equal(escapeCSV('a,b'), '"a,b"');
  assert.equal(escapeCSV('a"b'), '"a""b"');
  assert.equal(escapeCSV('simple'), 'simple');
  assert.equal(titleCase('MONSTER'), 'Monster');
  assert.equal(titleCase(''), '');
});

test('format CardNexus : une ligne par carte, « * » retiré, promo en OGNX', () => {
  const lines = generateCSV(cards, 'cardnexus').split('\r\n');
  assert.equal(lines.length, 4);
  assert.match(lines[1], /^2,"Jinx, Loose Cannon",299,OGN,/);
  assert.match(lines[1], /Fury\/Chaos/);
  assert.match(lines[2], /"Ember ""Monk""",167,OGNX/);
  assert.match(lines[2], /Foil/);
});

test('format Riftmana : regroupe par identifiant, normal et foil séparés', () => {
  const lines = generateCSV(cards, 'riftmana').split('\r\n');
  assert.equal(lines[0], 'Card ID,Normal,Foil');
  assert.ok(lines.includes('OGN-299*,2,3'));
  assert.ok(lines.includes('OGNX-167,0,1'));
});

test('registre : format inconnu → format par défaut, aperçu limité', () => {
  assert.equal(getFormat('inconnu').id, DEFAULT_FORMAT);
  assert.ok(EXPORT_FORMATS.length >= 2);
  assert.equal(previewCSV(cards, 'riftmana', 1).split('\r\n').length, 2);
});

test('validateForExport signale les lignes incomplètes', () => {
  assert.equal(validateForExport([cards[0]]).valid, true);
  const r = validateForExport([{ cardData: {}, quantity: 0 }]);
  assert.equal(r.valid, false);
  assert.equal(r.errors.length, 3);
});

test('downloadCSV : rien à exporter → false ; sinon crée puis retire le lien', async () => {
  assert.equal(downloadCSV([]), false);
  const clicked = [];
  const link = { style: {}, click: () => clicked.push(link.download), remove() {} };
  globalThis.document = { createElement: () => link, body: { appendChild() {} } };
  globalThis.URL.createObjectURL = () => 'blob:x';
  globalThis.URL.revokeObjectURL = () => {};
  assert.equal(downloadCSV(cards, 'riftmana', 'mes-cartes.csv'), true);
  assert.deepEqual(clicked, ['mes-cartes.csv']);
  await new Promise(r => setTimeout(r, 150));
});

test('scanStats : compte la session et le total, remise à zéro', () => {
  resetScanStats();
  countScan('scans'); countScan('scans'); countScan('fail');
  const s = getScanStats();
  assert.equal(s.session.scans, 2);
  assert.equal(s.total.fail, 1);
  resetScanStats();
  assert.equal(getScanStats().total.scans, 0);
});

test('scanStats : historique des taux de lots borné à 50', () => {
  for (let i = 0; i < 55; i++) recordBatchRate(i / 100, 10);
  const h = getBatchRates();
  assert.equal(h.length, 50);
  assert.equal(h.at(-1).rate, 0.54);
});

test('worldNav : demande en attente, abonnés, retrait', () => {
  const seen = [];
  const off = onWorldEvent(id => seen.push(id));
  requestWorldEvent('rfr:1');
  assert.equal(peekWorldEvent(), 'rfr:1');
  assert.equal(takeWorldEvent(), 'rfr:1');
  assert.equal(takeWorldEvent(), null);
  requestWorldEvent('');
  off();
  requestWorldEvent('rfr:2');
  assert.deepEqual(seen, ['rfr:1']);
  takeWorldEvent();
});
