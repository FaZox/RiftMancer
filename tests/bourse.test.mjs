import test from 'node:test';
import assert from 'node:assert/strict';

import { lendersFor, autoPicks, togglePick, pickedByLender, borrowedFor, defaultSoiree, dueAfter, loanMessage, borrowRecord, loanReminders, isoDay } from '../src/lib/bourse.js';

// deux impressions d'une même carte : « defy » et « defy-alt »
const keyOf = (id) => id.replace(/-alt$/, '');
const seals = [
  { id: 's-leo', name: 'Léo', exportedAt: 1, doubles: [{ cardId: 'defy', quantity: 2 }, { cardId: 'gust', quantity: 1 }] },
  { id: 's-nina', name: 'Nina', exportedAt: 2, doubles: [{ cardId: 'defy-alt', quantity: 1 }, { cardId: 'gust', quantity: 2 }, { cardId: 'disc', quantity: 3 }] },
  { id: 'moi', name: 'Moi', exportedAt: 3, doubles: [{ cardId: 'charm', quantity: 9 }] },
];
const missing = [{ cardId: 'charm', quantity: 1 }, { cardId: 'defy', quantity: 2 }, { cardId: 'gust', quantity: 2 }, { cardId: 'disc', quantity: 1 }];
const rowsOf = (extra) => lendersFor(missing, seals, { keyOf, selfId: 'moi', ...extra });

test('lendersFor : toutes impressions, jamais mon sceau, introuvables en dernier', () => {
  const rows = rowsOf();
  assert.deepEqual(rows.map(r => r.key), ['defy', 'gust', 'disc', 'charm']);
  assert.deepEqual(rows[0].lenders.map(l => [l.name, l.have]), [['Nina', 1], ['Léo', 2]]);
  assert.equal(rows[3].lenders.length, 0);
});

test('précochage : le membre le plus utile d’abord, jamais plus que le besoin', () => {
  const rows = rowsOf();
  const groups = pickedByLender(rows, autoPicks(rows));
  assert.deepEqual(groups.map(g => [g.name, g.total]), [['Nina', 4], ['Léo', 1]]);
  assert.deepEqual(groups[0].items[0], { cardId: 'defy-alt', quantity: 1 });
});

test('togglePick : décocher, puis déplacer vers un autre membre', () => {
  const rows = rowsOf();
  const gust = rows.find(r => r.key === 'gust');
  let picks = autoPicks(rows);
  assert.deepEqual(picks.gust, { 's-nina': 2 });
  picks = togglePick(gust, picks, 's-leo');
  assert.deepEqual(picks.gust, { 's-nina': 1, 's-leo': 1 });
  picks = togglePick(gust, picks, 's-leo');
  assert.deepEqual(picks.gust, { 's-nina': 1 });
  assert.equal(togglePick(gust, picks, 'inconnu'), picks);
});

test('les cartes déjà empruntées pour le deck ne sont plus cherchées', () => {
  const loans = [
    { id: 'a', dir: 'in', deckId: 'd1', returnedAt: null, items: [{ cardId: 'defy-alt', quantity: 2 }] },
    { id: 'b', dir: 'in', deckId: 'd1', returnedAt: 5, items: [{ cardId: 'disc', quantity: 1 }] },
    { id: 'c', deckId: 'd1', returnedAt: null, cardIds: ['gust'] },
  ];
  const borrowed = borrowedFor(loans, 'd1', keyOf);
  assert.deepEqual([...borrowed], [['defy', 2]]);
  assert.deepEqual(rowsOf({ borrowed }).map(r => r.key), ['gust', 'disc', 'charm']);
});

test('échéance : le lendemain de la soirée à 11 h', () => {
  const now = new Date(2026, 11, 4, 20, 0).getTime();
  assert.equal(defaultSoiree(null, now), '2026-12-04');
  assert.equal(defaultSoiree({ dateIso: new Date(2026, 11, 5, 19).toISOString() }, now), '2026-12-05');
  assert.equal(defaultSoiree({ dateIso: new Date(2026, 10, 1).toISOString() }, now), '2026-12-04');
  const due = new Date(dueAfter('2026-12-31'));
  assert.equal(isoDay(due.getTime()), '2027-01-01');
  assert.equal(due.getHours(), 11);
  assert.equal(dueAfter(''), null);
});

test('message, emprunt et rappels', () => {
  const nameOf = (id) => ({ defy: 'Defy', 'defy-alt': 'Defy', gust: 'Gust' }[id]);
  const items = [{ cardId: 'defy', quantity: 1 }, { cardId: 'defy-alt', quantity: 1 }, { cardId: 'gust', quantity: 1 }];
  assert.equal(loanMessage({ name: 'Léo', items }, nameOf, '2026-12-05'), 'Salut Léo, tu pourrais m’apporter samedi 5 décembre : 2× Defy, 1× Gust ?');
  const rec = { id: 'x', ...borrowRecord({ personId: 'p', deckId: 'd1', items, day: '2026-12-05', now: 1 }) };
  assert.equal(rec.dir, 'in');
  assert.deepEqual(rec.cardIds, []);
  const opts = { personName: () => 'Léo', nameOf, deckName: () => 'Riven', now: 1 };
  const [r] = loanReminders([rec, { ...rec, id: 'y', returnedAt: 2 }, { id: 'z', cardIds: [] }], opts);
  assert.equal(r.title, 'À rendre à Léo : 3 cartes');
  assert.equal(r.body, '2× Defy, 1× Gust (Riven)');
  assert.ok(Number.isInteger(r.id) && r.id >= 0);
  assert.equal(loanReminders([rec], { ...opts, now: rec.dueAt + 1 }).length, 0);
});
