// @needs-card-content
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { latestSession, tournamentBinding, bindingState, preparedList, nextStep } from '../src/lib/playerReview.js';
import { saveVersion } from '../src/lib/deckVersions.js';
import { loadCatalog } from './helpers.mjs';
import { eventTime } from '../src/lib/eventDate.js';
await loadCatalog();
const { readNextEvent, writeNextEvent } = await import('../src/lib/arena.js');
const { championAddition } = await import('../src/lib/championAddition.js');

test('legacy evenings survive tournament edits, removal and storage failures', () => {
  const values = new Map();
  const storage = { getItem: k => values.get(k), setItem: (k,v) => values.set(k,v), removeItem: k => values.delete(k) };
  const party = { dateIso: '2027-01-02', name: 'A' };
  const tournament = { ...party, name: 'B', deckId: 'd' };
  writeNextEvent(party, storage);
  assert.equal(readNextEvent(storage, 'compet'), null);
  writeNextEvent(tournament, storage, 'compet');
  assert.deepEqual(readNextEvent(storage, 'compet'), tournament);
  writeNextEvent(null, storage, 'compet');
  assert.deepEqual(readNextEvent(storage), party);
  assert.equal(writeNextEvent(party, {}, 'compet'), false);
});

test('registration stays tied to the selected deck and flags edits even before a first version', () => {
  const deck = { id: 'a', cards: [{ cardId: 'x', zone: 'main', quantity: 1 }] };
  for (const list of [deck, saveVersion(deck)]) {
    const event = tournamentBinding(list);
    assert.equal(bindingState(event, list), 'current');
    assert.equal(bindingState(event, { ...list, cards: [] }), 'changed');
    assert.equal(bindingState(event, { ...list, id: 'b' }), 'missing');
    assert.equal(bindingState(event, null), 'missing');
  }
});

test('invalid civil dates and local end of day', () => {
  for (const raw of ['2027-02-29', '2026-02-30T12:15', '2026-12-01T24:00']) assert.ok(Number.isNaN(eventTime(raw)));
  assert.equal(eventTime('2028-02-29'), new Date(2028,1,29,23,59,59,999).getTime());
});

test('session excludes deleted matches and ends on inactivity or event change', () => {
  const m = { date: 10e6, result: 'win', oppLegendId: 'a' };
  const session = latestSession([m, { ...m, date: 9e6, result: 'loss' }, { ...m, date: 1 }, { ...m, deleted: true }]);
  assert.equal(session.n, 2);
  assert.equal(session.opponent, 'a');
  assert.equal(latestSession([m,{ ...m, date: 9e6, eventName: 'other' }]).n, 1);
  assert.equal(latestSession([]), null);
});

test('39 main cards may need an additional designated copy but never count the Legend', () => {
  const deck = { championId: 'c', legendId: 'l', cards: [{cardId:'c', zone:'main', quantity:2}] };
  const check = { champion:{id:'c'}, counts:{main:39}, errors:[] };
  assert.equal(championAddition(deck,check, d => ({ counts:{main:37+d.cards[0].quantity}, errors:[] })), true);
  assert.equal(championAddition(deck,check, () => ({ counts:{main:40}, errors:['limit'] })), false);
  assert.equal(championAddition(deck,{ ...check, counts:{main:40} }),false);
  assert.equal(championAddition({...deck,championId:null},check),false);
  assert.equal(deck.cards[0].quantity,2);
});

test('comparison and suggested actions follow tournament context', () => {
  const deck = { id: 'a', cards: [{ cardId: 'x', zone: 'main', quantity: 2 }] };
  assert.deepEqual(preparedList(tournamentBinding(deck)).cards, deck.cards);
  assert.equal(nextStep({competition:true, planned:true, changed:true, missing:2}), 'review');
  assert.equal(nextStep({missing:2}), 'stock');
  assert.equal(nextStep({missing:15}), 'explore');
});

test('tournament main size is exact and the chosen champion must be physically present', async () => {
  const { tournamentPrep } = await import('../src/lib/tournamentPrep.js');
  const { validateDeck } = await import('../src/lib/deckRules.js');
  const deck = { legendId: 'ogn-251-298', championId:'ogn-030-298', cards:[] };
  const check = validateDeck(deck);
  assert.ok(check.errors.some(e => e.includes('champion choisi doit aussi')));
  for (const main of [39,40,41]) {
    const rows = tournamentPrep({ event:{dateIso:'2030-06-03'}, now:1, deck,
      ban:{ updatedAt:'2026-01-01', formats:{standard:{}} },
      validate:()=>({ok:true,counts:{main,side:0}}) });
    assert.equal(rows.find(row => row.id === 'rules').status, main===40?'ok':'blocked');
  }
});

test('wish filter counts distinct wishes per deck, including variants and matching legends', async () => {
  const { wishDeckIndex } = await import('../src/lib/deckWishes.js');
  const get = id => ({ id, oracle: id.split('-')[0] });
  const wishes = ['a-alt','b','c'].map(cardId => ({cardId}));
  const decks = [
    {id:'one',name:'Mirror',cards:[{cardId:'a'},{cardId:'a-alt'}],legendId:'b'},
    {id:'two',name:'Mirror',cards:[{cardId:'a'}]},
    {id:'three',deleted:true,legendId:'c'},
  ];
  const {links,counts} = wishDeckIndex(wishes,decks,get);
  assert.deepEqual(links.get('a-alt'), ['one','two']);
  assert.equal(links.has('c'), false);
  assert.deepEqual([...counts], [['one',2],['two',1]]);
  assert.equal(wishDeckIndex([{cardId:'a',deleted:true}],decks,get).links.size, 0);
});

test('S09: at most three matchups, weak results told apart from lack of practice', async () => {
  const { trainingMatchups } = await import('../src/lib/trainingMatchups.js');
  const mk = (opp, result, i) => ({ id: `${opp}${i}`, oppLegendId: opp, result, deckId: 'd' });
  const rows = [
    ...[0, 1, 2, 3, 4].map(i => mk('weak', i === 0 ? 'win' : 'loss', i)),
    ...[0, 1, 2, 3, 4].map(i => mk('good', 'win', i)),
    mk('few', 'loss', 0), mk('few', 'loss', 1),
    { id: 'x', result: 'loss' },
    { ...mk('gone', 'loss', 0), deleted: true },
  ];
  const out = trainingMatchups(rows, { expected: ['meta', 'good'] });
  assert.deepEqual(out.map(r => [r.legendId, r.reason]), [['weak', 'weak'], ['meta', 'practice'], ['few', 'practice']]);
  assert.equal(trainingMatchups([], { expected: [] }).length, 0);
});
