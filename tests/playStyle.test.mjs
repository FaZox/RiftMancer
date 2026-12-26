import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPlayStyle, writePlayStyle, needsStyleChoice, styleShows, tournamentCardVisible } from '../src/lib/playStyle.js';

const storage = () => { const data = new Map(); return { getItem: k => data.get(k) ?? null, setItem: (k,v) => data.set(k,String(v)) }; };

test('play style stores amis or compet and asks only when missing', () => {
  const s = storage();
  assert.equal(readPlayStyle(s), null); assert.equal(needsStyleChoice(null), true);
  writePlayStyle('amis', s); assert.equal(readPlayStyle(s), 'amis'); assert.equal(needsStyleChoice('amis'), false);
  writePlayStyle('bad', s); assert.equal(readPlayStyle(s), 'amis');
});

test('style decisions default to amis and reveal competitive details only in compet', () => {
  for (const what of ['elo','ticker','blink','metaFull','expectedScore','tournamentCard']) assert.equal(styleShows(null, what), false);
  assert.equal(styleShows('compet', 'elo'), true); assert.equal(styleShows('amis', 'elo'), false);
});

test('tournament card is always shown in compet and only within seven days in amis', () => {
  const now = Date.parse('2026-12-05T00:00:00Z');
  assert.equal(tournamentCardVisible('compet', null, now), true);
  assert.equal(tournamentCardVisible('amis', { dateIso: '2026-12-12T00:00:00Z' }, now), true);
  assert.equal(tournamentCardVisible('amis', { dateIso: '2026-12-13T00:00:00Z' }, now), false);
});

test('L2: chaque intention fixe le style ; un profil neuf n’a plus à choisir', async () => {
  const { resolveStartIntent, INTENT_STYLE } = await import('../src/lib/startIntent.js');
  const { needsStyleChoice, markStyleChoiceSeen, readStyleChoiceSeen } = await import('../src/lib/playStyle.js');
  assert.deepEqual(INTENT_STYLE, { collection: 'amis', deck: 'amis', friends: 'amis', tournament: 'compet' });
  for (const [intent, style] of Object.entries(INTENT_STYLE)) assert.equal(resolveStartIntent(intent).style, style);
  const s = storage();
  assert.equal(needsStyleChoice(readPlayStyle(s)), true, 'profil neuf');
  writePlayStyle(INTENT_STYLE.tournament, s);
  markStyleChoiceSeen(s);
  assert.equal(needsStyleChoice(readPlayStyle(s)), false);
  assert.equal(readStyleChoiceSeen(s), true);
  writePlayStyle(resolveStartIntent('friends').style, s);
  assert.equal(readPlayStyle(s), 'amis');
  assert.equal(resolveStartIntent('unknown'), null);
});
