// Salle de tournoi hébergée par le PC (electron/salle.cjs, PLAN § 5 « PC d'abord »).
// (enregistré dans scripts/run-tests.mjs)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../electron/salle.cjs');

test('packaging : tout require(\'../src/…\') d’electron/ est embarqué dans l’asar (build.files)', () => {
  // Sinon l’app packagée plante au démarrage (Cannot find module, vu le 2026-11-30).
  const pkg = require('../package.json');
  const files = pkg.build.files;
  const covered = (rel) => files.some(f => !f.startsWith('!') && (f.endsWith('/**') ? rel.startsWith(f.slice(0, -3)) : rel === f));
  const dir = path.join(__dirname, '..', 'electron');
  let checked = 0;
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.cjs'))) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of src.matchAll(/require\(['"]\.\.\/(src\/[^'"]+)['"]\)/g)) {
      const rel = m[1];
      assert.ok(fs.existsSync(path.join(__dirname, '..', rel)), `${f} → ${rel} existe`);
      assert.ok(covered(rel), `${f} → ${rel} doit être dans build.files (asar)`);
      checked++;
    }
  }
  assert.ok(checked > 0, 'au moins un require ../src testé');
});

const H = 'host-' + 'a'.repeat(8);
const P2 = 'p2-' + 'b'.repeat(8);
const P3 = 'p3-' + 'c'.repeat(8);
const P4 = 'p4-' + 'd'.repeat(8);

const lobby = () => {
  let t = S.createSalle({ name: 'Soirée test', hostId: H, now: 1000, rand: () => Buffer.from([0, 5, 10, 15, 20, 25]) });
  t = S.addPlayer(t, { id: P2, name: 'Alice', now: 1001 }).salle;
  t = S.addPlayer(t, { id: P3, name: 'Bob', now: 1002 }).salle;
  t = S.addPlayer(t, { id: P4, name: 'Chloé', now: 1003 }).salle;
  return t;
};

test('code de salle : 6 caractères sans ambiguïté, validation', () => {
  const code = S.genCode(() => Buffer.from([0, 1, 2, 3, 4, 5]));
  assert.equal(code.length, 6);
  assert.match(code, /^[A-HJKMNP-TV-Z2-9]{6}$/);
  assert.ok(S.isValidCode(code));
  assert.ok(!S.isValidCode('A0O1IL')); // 0/O/1/I/L exclus
  assert.ok(!S.isValidCode('abc23k')); // minuscules refusées
  assert.ok(!S.isValidCode('ABC23')); // trop court
});

test('création + rejoindre (lobby) : idempotent, salle pleine, verrouillée après le départ', () => {
  let t = lobby();
  assert.equal(t.code.length, 6);
  assert.equal(t.status, 'lobby');
  assert.equal(t.players.length, 4);
  const again = S.addPlayer(t, { id: P2, name: 'Alice 2' });
  assert.equal(again.created, false);
  assert.equal(again.salle.players.length, 4);
  assert.equal(again.player.name, 'Alice'); // le nom d'origine est gardé
  assert.throws(() => S.addPlayer(t, { id: 'x' }), /id invalide/);
  const running = S.startRound(lobby(), 2000);
  assert.throws(() => S.addPlayer(running, { id: P4, name: 'X' }), /verrouillée/);
  assert.throws(() => S.removePlayer(running, P2), /verrouillée/);
  assert.throws(() => S.removePlayer(t, H), /hôte/);
  const left = S.removePlayer(t, P4);
  assert.equal(left.players.length, 3);
});

test('ronde 1 tirée au hasard (graine), démarrage 2 joueurs min, minuteur 50 min', () => {
  assert.throws(() => S.startRound(S.createSalle({ name: 'x', hostId: H, rand: () => Buffer.alloc(6) }), 1), /2 joueurs/);
  const t = S.startRound(lobby(), 2000);
  assert.equal(t.status, 'running');
  assert.equal(t.round, 0);
  assert.equal(t.rounds, 3); // 4 joueurs → 3 rondes
  assert.equal(t.pairs.length, 2);
  assert.equal(t.timerEndsAt, 2000 + S.ROUND_MS);
  assert.equal(S.ROUND_MS, 50 * 60 * 1000);
  // déterministe : même graine → mêmes appariements
  const t2 = S.startRound(lobby(), 2000);
  assert.deepEqual(t.pairs.map(p => [p.a, p.b]), t2.pairs.map(p => [p.a, p.b]));
});

test('saisie des scores : Bo3 uniquement, seulement un joueur du match ou l’hôte', () => {
  let t = S.startRound(lobby(), 2000);
  const m0 = t.pairs[0];
  assert.throws(() => S.reportScore(t, { match: 0, score: '9-9', by: m0.a }), /Bo3/);
  assert.throws(() => S.reportScore(t, { match: 0, score: '2-0', by: P4 + 'x' }), /pas un joueur/);
  assert.throws(() => S.reportScore(t, { match: 99, score: '2-0', by: m0.a }), /inconnu/);
  t = S.reportScore(t, { match: 0, score: '2-1', by: m0.a }, 3000);
  assert.deepEqual([t.pairs[0].score, t.pairs[0].pending], [null, '2-1']); // à confirmer
  t = S.confirmScore(t, { match: 0, by: m0.b }, 3100);
  assert.equal(t.pairs[0].score, '2-1');
  assert.throws(() => S.nextRound(t, 3500), /manquants/); // le match 1 n'a pas de score
  t = S.reportScore(t, { match: 1, score: '0-2', by: t.pairs[1].b }, 3600);
  t = S.confirmScore(t, { match: 1, by: t.hostId }, 3700); // l'hôte peut valider à la place de l'adversaire
  t = S.nextRound(t, 4000);
  assert.equal(t.round, 1);
  assert.ok(t.pairs.every(p => p.score === null));
  assert.equal(t.timerEndsAt, 4000 + S.ROUND_MS);
  // l'historique garde les résultats de la ronde 0 (pas de perte au changement de ronde)
  assert.equal(t.history.length, 2);
  assert.equal(S.resultsOf(t).length, 2);
});

test('classement + clôture + matchs pour org.matches (id déterministe, pas de doublon)', () => {
  let t = S.startRound(lobby(), 2000);
  t = S.reportScore(t, { match: 0, score: '2-0', by: t.pairs[0].a }, 3000);
  t = S.reportScore(t, { match: 1, score: '2-1', by: t.pairs[1].a }, 3100);
  t = S.confirmScore(t, { match: 0, by: t.pairs[0].b }, 3200);
  const st = S.standingsOf(t);
  assert.equal(st.length, 4);
  assert.equal(st[0].pts, 3);
  const done = S.closeSalle(t, 5000);
  assert.equal(done.status, 'done');
  assert.equal(done.results.length, 2);
  const mA = S.matchesFor(done, t.pairs[0].a);
  assert.equal(mA.length, 1);
  assert.equal(mA[0].format, 'bo3');
  assert.equal(mA[0].result, 'win');
  assert.equal(mA[0].games.length, 2);
  assert.equal(mA[0].eventName, 'Soirée test');
  assert.match(mA[0].id, /^salle:[A-Z2-9]{6}:r0:m0$/);
  const mB = S.matchesFor(done, t.pairs[0].b);
  assert.equal(mB[0].result, 'loss'); // le perdant voit « loss »
  assert.deepEqual(S.matchesFor(done, P4).filter(m => m.oppName), S.matchesFor(done, P4));
});

test('routes HTTP /api/salle/* : créer → rejoindre → démarrer → résultat → ronde → terminer (code requis)', async () => {
  const { createServer } = require('../electron/server.cjs');
  const metas = {};
  const store = { getMeta: (k, d) => (k in metas ? metas[k] : d), setMeta: (k, v) => { metas[k] = v; } };
  const { server } = createServer({ store, distDir: 'dist', getName: () => 'PC Test', getPrices: () => null, port: 0 });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = async (p, body) => {
    const r = await fetch(`${base}/api/salle/${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  try {
    // créer
    const c = await post('creer', { hostId: H, name: 'Soirée HTTP' });
    assert.equal(c.status, 200);
    assert.equal(c.json.ok, true);
    const code = c.json.code;
    assert.ok(c.json.qr.includes(code));
    assert.equal(c.json.salle.status, 'lobby');
    // mauvais code → 404 générique
    assert.equal((await post('rejoindre', { code: 'ZZZZZZ', id: P2, name: 'Alice' })).status, 404);
    // rejoindre x2
    const j1 = await post('rejoindre', { code, id: P2, name: 'Alice' });
    assert.equal(j1.json.ok, true);
    assert.equal(j1.json.salle.players.length, 2);
    const j2 = await post('rejoindre', { code, id: P3, name: 'Bob' });
    assert.equal(j2.json.salle.players.length, 3);
    const j3 = await post('rejoindre', { code, id: P4, name: 'Chloé' });
    assert.equal(j3.json.salle.players.length, 4);
    // etat en GET
    const et = await fetch(`${base}/api/salle/etat?code=${code}&joueur=${P2}`);
    assert.equal(et.status, 200);
    assert.equal((await et.json()).me, P2);
    // démarrer (hôte uniquement)
    assert.equal((await post('demarrer', { code, hostId: P2 })).status, 404); // pas l'hôte
    const d = await post('demarrer', { code, hostId: H });
    assert.equal(d.json.salle.status, 'running');
    assert.equal(d.json.salle.round, 0);
    // résultat par un joueur du match
    const m0 = d.json.salle.pairs[0];
    const by = m0.a === H ? m0.b : m0.a;
    const r = await post('resultat', { code, by, match: 0, score: '2-1' });
    assert.equal(r.json.salle.pairs[0].pending, '2-1');
    // appel arbitre puis « J'y vais », et confirmation par l'adversaire
    const call = await post('appel', { code, by });
    assert.equal(call.json.salle.calls.length, 1);
    assert.equal((await post('appel-fin', { code, by: H, match: 0 })).json.salle.calls.length, 0);
    assert.equal((await post('confirmer', { code, by: H, match: 0 })).json.salle.pairs[0].score, '2-1');
    // score invalide → 409
    const bad = await post('resultat', { code, by, match: 1, score: '7-7' });
    assert.equal(bad.status, 409);
    // ronde suivante seulement quand tout est saisi (4 joueurs = 2 matchs)
    assert.equal(d.json.salle.pairs.length, 2);
    assert.equal((await post('ronde', { code, hostId: H })).status, 409);
    await post('resultat', { code, by: H, match: 1, score: '0-2' });
    await post('confirmer', { code, by: H, match: 1 }); // sans effet (409) si le résultat était déjà définitif
    const n = await post('ronde', { code, hostId: H });
    assert.equal(n.json.salle.round, 1);
    // terminer → résultats pour org.matches
    const fin = await post('terminer', { code, hostId: H });
    assert.equal(fin.json.salle.status, 'done');
    assert.equal(fin.json.results.length, 2);
    // la salle « done » est retirée au prochain démarrage (persistée puis nettoyée)
    assert.ok(metas.salleActuelle.includes('"done"'));
  } finally {
    server.close();
  }
});

test('snapshot + persistance : JSON aller-retour, entrée invalide rejetée', () => {
  const t = S.startRound(lobby(), 2000);
  const snap = S.snapshot(t, 2500);
  assert.equal(snap.serverNow, 2500);
  assert.equal(snap.code, t.code);
  assert.equal(snap.pairs.length, 2);
  assert.equal(snap.players.length, 4);
  assert.ok(Array.isArray(snap.standings));
  const back = S.deserialize(S.serialize(t));
  assert.equal(back.code, t.code);
  assert.equal(back.players.length, 4);
  assert.equal(S.deserialize('{"code":"BAD"}'), null);
  assert.equal(S.deserialize('nimp'), null);
  assert.equal(S.serialize(null), null);
});
