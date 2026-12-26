import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEATURE_TIPS, tipOfTheDay, hideTips, readTipState, takeMatchTabIntent, setMatchTabIntent, takeMatchDeckIntent, openMatchups } from '../src/lib/featureTips.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('astuce du jour : rotation quotidienne sur les trois fonctions', () => {
  const seen = new Set([0, 1, 2].map(d => tipOfTheDay(d * 864e5, {})));
  assert.deepEqual([...seen].sort(), [...FEATURE_TIPS].sort());
});

test('astuce masquée : mémorisée, plus aucune astuce', () => {
  const s = mem();
  hideTips(s);
  assert.equal(readTipState(s).hidden, true);
  assert.equal(tipOfTheDay(0, readTipState(s)), null);
});

test('onglet de Matchs demandé : consommé une seule fois', () => {
  setMatchTabIntent('stats');
  assert.equal(takeMatchTabIntent(), 'stats');
  assert.equal(takeMatchTabIntent(), null);
});

test('match-ups d’un deck : le deck demandé est consommé une seule fois', () => {
  openMatchups(() => {}, 'd1');
  assert.equal(takeMatchDeckIntent(), 'd1');
  assert.equal(takeMatchDeckIntent(), null);
});
