import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleSalleRequest, createSalle, isValidCode } from '../src/lib/salleHost.js';

const HOST = 'hote-abcdef12';
const J2 = 'joueur-22222222';
const NOW = 1_800_000_000_000;

test('creer : crée la salle, l’hôte est le premier joueur, code valide', () => {
  const r = handleSalleRequest(null, { method: 'POST', path: '/api/salle/creer', body: { hostId: HOST, hostName: 'Léo', name: 'Jeudi' } }, NOW);
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.ok(isValidCode(r.body.code));
  assert.equal(r.state.code, r.body.code);
  assert.equal(r.body.salle.players.length, 1);
  assert.equal(r.body.salle.players[0].host, true);
  assert.equal(r.body.salle.status, 'lobby');
});

test('creer : id d’hôte invalide refusé', () => {
  const r = handleSalleRequest(null, { method: 'POST', path: '/api/salle/creer', body: { hostId: 'x' } }, NOW);
  assert.equal(r.status, 404);
  assert.equal(r.state, null);
});

test('etat : bon code → snapshot ; mauvais code → 404 générique', () => {
  const created = handleSalleRequest(null, { method: 'POST', path: '/api/salle/creer', body: { hostId: HOST } }, NOW);
  const code = created.body.code;
  const ok = handleSalleRequest(created.state, { method: 'GET', path: '/api/salle/etat', query: `code=${code}&joueur=${J2}` }, NOW);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.me, J2);
  assert.equal(ok.body.salle.code, code);
  const ko = handleSalleRequest(created.state, { method: 'GET', path: '/api/salle/etat', query: 'code=ZZZZZZ' }, NOW);
  assert.equal(ko.status, 404);
  assert.deepEqual(ko.body, { error: 'not found' });
});

test('etat sans salle → 404', () => {
  const r = handleSalleRequest(null, { method: 'GET', path: '/api/salle/etat', query: 'code=ABCDEF' }, NOW);
  assert.equal(r.status, 404);
});

test('rejoindre : ajoute le joueur une fois (idempotent), mauvais code refusé', () => {
  const created = handleSalleRequest(null, { method: 'POST', path: '/api/salle/creer', body: { hostId: HOST } }, NOW);
  const code = created.body.code;
  const j = handleSalleRequest(created.state, { method: 'POST', path: '/api/salle/rejoindre', body: { code, id: J2, name: 'Ana' } }, NOW);
  assert.equal(j.status, 200);
  assert.equal(j.body.salle.players.length, 2);
  const again = handleSalleRequest(j.state, { method: 'POST', path: '/api/salle/rejoindre', body: { code, id: J2, name: 'Ana' } }, NOW);
  assert.equal(again.body.salle.players.length, 2);
  const bad = handleSalleRequest(j.state, { method: 'POST', path: '/api/salle/rejoindre', body: { code: 'ZZZZZZ', id: J2 } }, NOW);
  assert.equal(bad.status, 404);
});

test('rejoindre : salle verrouillée (hors lobby) → 409', () => {
  const s = { ...createSalle({ hostId: HOST, now: NOW }), status: 'running' };
  const r = handleSalleRequest(s, { method: 'POST', path: '/api/salle/rejoindre', body: { code: s.code, id: J2 } }, NOW);
  assert.equal(r.status, 409);
  assert.equal(r.body.error, 'locked');
});

test('route inconnue → 404 sans toucher à l’état', () => {
  const s = createSalle({ hostId: HOST, now: NOW });
  const r = handleSalleRequest(s, { method: 'DELETE', path: '/api/salle/tout' }, NOW);
  assert.equal(r.status, 404);
  assert.equal(r.state, s);
});
