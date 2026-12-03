// Client de la salle de tournoi (src/lib/salleClient.js, PLAN § 5 « PC d'abord »).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers.mjs';

const C = await import('../src/lib/salleClient.js');

test('parseSalleQr : JSON du QR, URL ?salle=, ou rien', () => {
  const qr = C.salleQrPayload({ code: 'ABC23K', host: '192.168.1.10', port: 47321 });
  assert.deepEqual(C.parseSalleQr(qr), { code: 'ABC23K', host: '192.168.1.10', port: 47321 });
  assert.deepEqual(C.parseSalleQr('http://192.168.1.10:47322/?salle=abc23k'), { code: 'ABC23K', host: '192.168.1.10', port: 47322 });
  assert.deepEqual(C.parseSalleQr('http://192.168.1.10:47321/#salle=ZZZ999'), { code: 'ZZZ999', host: '192.168.1.10', port: 47321 });
  assert.equal(C.parseSalleQr('{"app":"riftmancer","kind":"salle","code":"ABC23K"}'), null); // host manquant
  assert.equal(C.parseSalleQr('https://example.com/'), null);
  assert.equal(C.parseSalleQr(''), null);
  assert.equal(C.parseSalleQr('texte au hasard'), null);
});

test('salleIdOf : id stable, format accepté par le serveur', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const a = C.salleIdOf(storage);
  const b = C.salleIdOf(storage);
  assert.equal(a, b);
  assert.match(a, /^[a-z0-9-]{8,60}$/i);
});

test('salleMatchesFor : mes matchs à la clôture, id déterministe, adversaire et résultat inversés', () => {
  const snap = {
    code: 'ABC23K', name: 'Soirée', status: 'done',
    players: [{ id: 'me-me-me-me', name: 'Moi' }, { id: 'p2-p2-p2-p2', name: 'Alice' }],
    results: [
      { i: 0, round: 0, a: 'me-me-me-me', b: 'p2-p2-p2-p2', score: '2-1' },
      { i: 1, round: 1, a: 'p2-p2-p2-p2', b: 'me-me-me-me', score: '0-2' },
    ],
  };
  const mine = C.salleMatchesFor(snap, 'me-me-me-me');
  assert.equal(mine.length, 2);
  assert.equal(mine[0].id, 'salle:ABC23K:r0:m0');
  assert.equal(mine[0].result, 'win');
  assert.equal(mine[0].oppName, 'Alice');
  assert.equal(mine[0].games.length, 3);
  assert.equal(mine[0].format, 'bo3');
  assert.equal(mine[0].eventName, 'Soirée');
  assert.equal(mine[1].result, 'win'); // 0-2 du point de vue de l'adversaire → victoire pour moi
  assert.equal(mine[1].games.filter(g => g.result === 'win').length, 2);
  // l'autre joueur ne me voit pas
  assert.equal(C.salleMatchesFor(snap, 'inconnu-inconnu').length, 0);
});
