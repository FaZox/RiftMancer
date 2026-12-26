import test from 'node:test';
import assert from 'node:assert/strict';
import { recentOppLegends } from '../src/lib/oppLegend.js';

const m = (date, oppName, oppLegendId, extra = {}) => ({ date, oppName, oppLegendId, ...extra });

test('les Légendes récentes de cet adversaire, sans doublon, la plus récente d’abord', () => {
  const list = [m(1, 'Léa', 'a'), m(3, ' léa ', 'b'), m(2, 'Léa', 'a'), m(4, 'Tom', 'c'), m(5, 'Léa', null), m(6, 'Léa', 'd', { deleted: true })];
  assert.deepEqual(recentOppLegends(list, 'Léa'), ['b', 'a']);
});

test('adversaire sans nom ou jamais noté : les Légendes adverses récentes', () => {
  const list = [m(1, 'Léa', 'a'), m(2, '', 'b'), m(3, null, 'c')];
  assert.deepEqual(recentOppLegends(list, ''), ['c', 'b', 'a']);
  assert.deepEqual(recentOppLegends(list, 'Inconnu', 2), ['c', 'b']);
});
