import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleSalleRequest, createSalle, isValidCode } from '../src/lib/salleHost.js';

const HOST = 'hote-abcdef12';
const J2 = 'joueur-22222222';
const J3 = 'joueur-33333333';
const J4 = 'joueur-44444444';
const NOW = 1_800_000_000_000;
const CTX = { host: '192.168.50.155', port: 47322 };

const post = (state, path, body, now = NOW) => handleSalleRequest(state, { method: 'POST', path, body }, CTX, now);
const get = (state, path, query, now = NOW) => handleSalleRequest(state, { method: 'GET', path, query }, CTX, now);

/** Salle à 4 joueurs en lobby. */
function lobby4() {
  const c = post(null, '/api/salle/creer', { hostId: HOST, hostName: 'Léo', name: 'Jeudi' });
  let s = c.state;
  for (const [id, name] of [[J2, 'Ana'], [J3, 'Bo'], [J4, 'Cy']]) {
    s = post(s, '/api/salle/rejoindre', { code: s.code, id, name }).state;
  }
  return { state: s, code: s.code };
}

test('creer : crée la salle, l’hôte est le premier joueur, code valide, adresse dans le QR', () => {
  const r = post(null, '/api/salle/creer', { hostId: HOST, hostName: 'Léo', name: 'Jeudi' });
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.ok(isValidCode(r.body.code));
  assert.equal(r.state.code, r.body.code);
  assert.equal(r.body.host, CTX.host);
  assert.equal(r.body.port, CTX.port);
  assert.deepEqual(JSON.parse(r.body.qr), { app: 'riftmancer', kind: 'salle', code: r.body.code, host: CTX.host, port: CTX.port });
  assert.equal(r.body.salle.players.length, 1);
  assert.equal(r.body.salle.players[0].host, true);
  assert.equal(r.body.salle.status, 'lobby');
});

test('creer : id d’hôte invalide refusé', () => {
  const r = post(null, '/api/salle/creer', { hostId: 'x' });
  assert.equal(r.status, 404);
  assert.equal(r.state, null);
});

test('creer : remplace une salle non terminée (comme le PC)', () => {
  const first = post(null, '/api/salle/creer', { hostId: HOST });
  const second = post(first.state, '/api/salle/creer', { hostId: J2 });
  assert.notEqual(second.body.code, first.body.code);
  assert.equal(second.state.hostId, J2);
});

test('etat : bon code → snapshot ; mauvais code → 404 générique', () => {
  const created = post(null, '/api/salle/creer', { hostId: HOST });
  const code = created.body.code;
  const ok = get(created.state, '/api/salle/etat', `code=${code}&joueur=${J2}`);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.me, J2);
  assert.equal(ok.body.salle.code, code);
  const ko = get(created.state, '/api/salle/etat', 'code=ZZZZZZ');
  assert.equal(ko.status, 404);
  assert.deepEqual(ko.body, { error: 'not found' });
});

test('etat sans salle → 404', () => {
  const r = get(null, '/api/salle/etat', 'code=ABCDEF');
  assert.equal(r.status, 404);
});

test('rejoindre : ajoute le joueur une fois (idempotent), mauvais code refusé', () => {
  const created = post(null, '/api/salle/creer', { hostId: HOST });
  const code = created.body.code;
  const j = post(created.state, '/api/salle/rejoindre', { code, id: J2, name: 'Ana' });
  assert.equal(j.status, 200);
  assert.equal(j.body.salle.players.length, 2);
  const again = post(j.state, '/api/salle/rejoindre', { code, id: J2, name: 'Ana' });
  assert.equal(again.body.salle.players.length, 2);
  const bad = post(j.state, '/api/salle/rejoindre', { code: 'ZZZZZZ', id: J2 });
  assert.equal(bad.status, 404);
});

test('rejoindre : salle verrouillée (hors lobby) → 409', () => {
  const s = { ...createSalle({ hostId: HOST, now: NOW }), status: 'running' };
  const r = post(s, '/api/salle/rejoindre', { code: s.code, id: J2 });
  assert.equal(r.status, 409);
  assert.equal(r.body.error, 'locked');
});

test('quitter : un joueur quitte le lobby ; l’hôte ne peut pas quitter', () => {
  const { state, code } = lobby4();
  const q = post(state, '/api/salle/quitter', { code, id: J4 });
  assert.equal(q.body.salle.players.length, 3);
  const h = post(q.state, '/api/salle/quitter', { code, id: HOST });
  assert.equal(h.status, 409);
  assert.equal(h.body.error, 'host');
});

test('demarrer : seul l’hôte peut lancer ; la ronde 1 a des matchs', () => {
  const { state, code } = lobby4();
  const notHost = post(state, '/api/salle/demarrer', { code, hostId: J2 });
  assert.equal(notHost.status, 404);
  const r = post(state, '/api/salle/demarrer', { code, hostId: HOST });
  assert.equal(r.status, 200);
  assert.equal(r.body.salle.status, 'running');
  assert.equal(r.body.salle.round, 0);
  assert.equal(r.body.salle.pairs.length, 2); // 4 joueurs → 2 matchs
});

test('resultat : un joueur du match saisit un Bo3 ; un inconnu est refusé', () => {
  const { state, code } = lobby4();
  const started = post(state, '/api/salle/demarrer', { code, hostId: HOST }).state;
  const pair = started.pairs[0];
  const ok = post(started, '/api/salle/resultat', { code, match: 0, score: '2-1', by: pair.a });
  assert.equal(ok.status, 200);
  assert.equal(ok.state.pairs[0].score, '2-1');
  const stranger = post(started, '/api/salle/resultat', { code, match: 0, score: '2-0', by: 'joueur-99999999' });
  assert.equal(stranger.status, 409);
  assert.equal(stranger.body.error, 'not-in-match');
  const bad = post(started, '/api/salle/resultat', { code, match: 0, score: '3-0', by: pair.a });
  assert.equal(bad.body.error, 'bad-score');
});

test('ronde : refusée tant qu’un match n’a pas de score, puis ronde 2 après tous les scores', () => {
  const { state, code } = lobby4();
  let s = post(state, '/api/salle/demarrer', { code, hostId: HOST }).state;
  const pending = post(s, '/api/salle/ronde', { code, hostId: HOST });
  assert.equal(pending.body.error, 'pending');
  s = post(s, '/api/salle/resultat', { code, match: 0, score: '2-0', by: s.pairs[0].a }).state;
  s = post(s, '/api/salle/resultat', { code, match: 1, score: '1-2', by: s.pairs[1].a }).state;
  const next = post(s, '/api/salle/ronde', { code, hostId: HOST });
  assert.equal(next.status, 200);
  assert.equal(next.body.salle.round, 1);
  assert.equal(next.body.salle.results.length, 2);
  // Deux vainqueurs de match (3 pts chacun) après les deux résultats.
  assert.equal(next.body.salle.standings.filter(r => r.pts === 3).length, 2);
});

test('terminer : passe la salle en done avec ses résultats ; supprimer la supprime', () => {
  const { state, code } = lobby4();
  let s = post(state, '/api/salle/demarrer', { code, hostId: HOST }).state;
  s = post(s, '/api/salle/resultat', { code, match: 0, score: '2-0', by: s.pairs[0].a }).state;
  const t = post(s, '/api/salle/terminer', { code, hostId: HOST });
  assert.equal(t.status, 200);
  assert.equal(t.state.status, 'done');
  assert.equal(t.body.results.length, 1);
  const d = post(t.state, '/api/salle/supprimer', { code, hostId: HOST });
  assert.equal(d.status, 200);
  assert.equal(d.state, null);
});

test('route inconnue → 404 sans toucher à l’état', () => {
  const s = createSalle({ hostId: HOST, now: NOW });
  const r = handleSalleRequest(s, { method: 'DELETE', path: '/api/salle/tout' }, CTX, NOW);
  assert.equal(r.status, 404);
  assert.equal(r.state, s);
});
