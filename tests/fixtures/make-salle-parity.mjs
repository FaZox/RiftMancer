// Génère tests/fixtures/salle-parity.json : des scénarios de salle joués par la référence JS
// (src/lib/salleHost.js). Le test Java (tests/java/.../SalleHostParityTest.java) les rejoue
// et doit obtenir les mêmes réponses (appariements, classement, codes d'erreur).
// Lancer : node tests/fixtures/make-salle-parity.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { handleSalleRequest } from '../../src/lib/salleHost.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const CTX = { host: '192.168.50.155', port: 47322 };
const H = 'hote-abcdef12';
const J = ['joueur-22222222', 'joueur-33333333', 'joueur-44444444', 'joueur-55555555', 'joueur-66666666',
  'joueur-77777777', 'joueur-88888888', 'joueur-99999999'];

// Remplace {CODE} par le code réel (JS : celui de la référence ; le fichier garde le jeton).
const sub = (v, code) => {
  if (typeof v === 'string') return v.split('{CODE}').join(code ?? '{CODE}');
  if (Array.isArray(v)) return v.map(x => sub(x, code));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sub(x, code)]));
  return v;
};

const scenarios = [];

function scenario(name, build) {
  const base = 1_800_000_000_000 + scenarios.length * 10_000_000;
  const ctx = { steps: [], state: null, code: null, k: 0 };
  const send = (method, p, opts = {}) => {
    const now = base + 1000 * ctx.k++;
    const req = { method, path: p, query: opts.query ?? '', body: opts.body ?? null };
    const real = sub(req, ctx.code);
    const r = handleSalleRequest(ctx.state, { method, path: p, query: real.query, body: real.body }, CTX, now);
    ctx.state = r.state;
    if (p === '/api/salle/creer' && r.status === 200) ctx.code = r.body.code;
    ctx.steps.push({ now, method, path: p, query: req.query, body: req.body, expect: { status: r.status, body: JSON.parse(JSON.stringify(r.body)) } });
    return r;
  };
  const S = () => ctx.state;
  build({ send, state: S });
  scenarios.push({ name, steps: ctx.steps });
}

const join = (send, ids) => ids.forEach((id, i) => send('POST', '/api/salle/rejoindre', { body: { code: '{CODE}', id, name: `J${i + 1}` } }));
const score = (send, state, match, sc) => {
  const p = state().pairs[match];
  send('POST', '/api/salle/resultat', { body: { code: '{CODE}', match, score: sc, by: p.a } });
  send('POST', '/api/salle/confirmer', { body: { code: '{CODE}', match, by: p.b, ok: true } });
};

scenario('4 joueurs, 2 rondes, erreurs de droits et de statut', (t) => {
  t.send('POST', '/api/salle/creer', { body: { hostId: H, hostName: 'Léo', name: 'Jeudi' } });
  join(t.send, J.slice(0, 3));
  t.send('POST', '/api/salle/rejoindre', { body: { code: '{CODE}', id: J[2], name: 'Cy' } }); // idempotent
  t.send('POST', '/api/salle/demarrer', { body: { code: '{CODE}', hostId: J[0] } }); // pas l'hôte
  t.send('POST', '/api/salle/demarrer', { body: { code: '{CODE}', hostId: H } });
  t.send('POST', '/api/salle/ronde', { body: { code: '{CODE}', hostId: H } }); // pending
  t.send('POST', '/api/salle/rejoindre', { body: { code: '{CODE}', id: J[3], name: 'Dee' } }); // locked
  score(t.send, t.state, 0, '2-1');
  t.send('POST', '/api/salle/resultat', { body: { code: '{CODE}', match: 0, score: '2-0', by: 'joueur-99999999' } }); // not-in-match
  t.send('POST', '/api/salle/resultat', { body: { code: '{CODE}', match: 0, score: '3-0', by: H } }); // bad-score
  t.send('POST', '/api/salle/resultat', { body: { code: '{CODE}', match: 7, score: '2-0', by: H } }); // no-match
  const p1 = t.state().pairs[1];
  t.send('POST', '/api/salle/resultat', { body: { code: '{CODE}', match: 1, score: '1-2', by: p1.b } });
  t.send('POST', '/api/salle/ronde', { body: { code: '{CODE}', hostId: H } }); // pending (à confirmer)
  t.send('POST', '/api/salle/confirmer', { body: { code: '{CODE}', match: 1, by: p1.b } }); // pas à soi
  t.send('POST', '/api/salle/confirmer', { body: { code: '{CODE}', match: 1, by: p1.a } });
  t.send('POST', '/api/salle/confirmer', { body: { code: '{CODE}', match: 1, by: p1.a } }); // nothing
  t.send('POST', '/api/salle/resultat', { body: { code: '{CODE}', match: 1, score: '2-0', by: p1.a === H ? p1.b : p1.a } }); // done
  t.send('POST', '/api/salle/ronde', { body: { code: '{CODE}', hostId: H } }); // round 2
  t.send('GET', '/api/salle/etat', { query: 'code={CODE}&joueur=' + J[1] });
  t.send('POST', '/api/salle/ronde', { body: { code: '{CODE}', hostId: H } }); // pending (ronde 2 non notée)
  score(t.send, t.state, 0, '1-2');
  score(t.send, t.state, 1, '2-0');
  t.send('POST', '/api/salle/ronde', { body: { code: '{CODE}', hostId: H } }); // round 3
  t.send('POST', '/api/salle/terminer', { body: { code: '{CODE}', hostId: H } });
  t.send('POST', '/api/salle/supprimer', { body: { code: '{CODE}', hostId: H } });
  t.send('GET', '/api/salle/etat', { query: 'code={CODE}&joueur=x' }); // salle supprimée → 404
});

// Joue toutes les rondes ; les scores alternent (2-0 / 1-2 / 2-1) pour faire bouger le classement.
const fullRounds = (t, rounds) => {
  const scores = ['2-0', '1-2', '2-1'];
  for (let round = 0; round < rounds; round++) {
    t.state().pairs.forEach((p, i) => {
      if (p.b) score(t.send, t.state, i, scores[round % 3]);
    });
    if (round < rounds - 1) t.send('POST', '/api/salle/ronde', { body: { code: '{CODE}', hostId: H } });
  }
  t.send('POST', '/api/salle/ronde', { body: { code: '{CODE}', hostId: H } }); // dernière ronde → last
  t.send('POST', '/api/salle/terminer', { body: { code: '{CODE}', hostId: H } });
};

scenario('5 joueurs au total (bye), 3 rondes complètes', (t) => {
  t.send('POST', '/api/salle/creer', { body: { hostId: H, hostName: 'Léo', name: 'Mardi' } });
  join(t.send, J.slice(0, 4));
  t.send('POST', '/api/salle/demarrer', { body: { code: '{CODE}', hostId: H } });
  fullRounds(t, 3);
});

scenario('8 joueurs au total, 3 rondes complètes', (t) => {
  t.send('POST', '/api/salle/creer', { body: { hostId: H, hostName: 'Léo', name: 'Samedi' } });
  join(t.send, J.slice(0, 7));
  t.send('POST', '/api/salle/demarrer', { body: { code: '{CODE}', hostId: H } });
  fullRounds(t, 3);
});

scenario('quitter le lobby et refus de l’hôte', (t) => {
  t.send('POST', '/api/salle/creer', { body: { hostId: H, hostName: 'Léo', name: '' } });
  join(t.send, J.slice(0, 2));
  t.send('POST', '/api/salle/quitter', { body: { code: '{CODE}', id: J[1] } });
  t.send('POST', '/api/salle/quitter', { body: { code: '{CODE}', id: H } }); // host
  t.send('POST', '/api/salle/quitter', { body: { code: '{CODE}', id: 'joueur-inconnu-1' } }); // no-player
  t.send('POST', '/api/salle/quitter', { body: { code: '{CODE}', id: J[0] } });
  t.send('POST', '/api/salle/quitter', { body: { code: '{CODE}', id: H } }); // seul : host → host error
});

scenario('erreurs d’entrée', (t) => {
  t.send('POST', '/api/salle/creer', { body: { hostId: 'x' } }); // bad-host → 404
  t.send('GET', '/api/salle/etat', { query: 'code=ZZZZZZ' });
  t.send('POST', '/api/salle/creer', { body: { hostId: H, hostName: '  Léo\u0001  ', name: '   ' } });
  t.send('POST', '/api/salle/rejoindre', { body: { code: '{CODE}', id: 'court' } }); // bad-id
  t.send('POST', '/api/salle/rejoindre', { body: { code: 'ZZZZZZ', id: J[0] } });
  t.send('DELETE', '/api/salle/tout');
});

scenario('appels arbitre, contestation, validation par l’hôte, clôture', (t) => {
  t.send('POST', '/api/salle/creer', { body: { hostId: H, hostName: 'Léo', name: 'Appels' } });
  join(t.send, J.slice(0, 3));
  t.send('POST', '/api/salle/appel', { body: { code: '{CODE}', by: H } }); // pas de ronde
  t.send('POST', '/api/salle/demarrer', { body: { code: '{CODE}', hostId: H } });
  const [p0, p1] = t.state().pairs;
  const guest = (p) => (p.a === H ? p.b : p.a);
  t.send('POST', '/api/salle/appel', { body: { code: '{CODE}', by: guest(p0) } });
  t.send('POST', '/api/salle/appel', { body: { code: '{CODE}', by: guest(p0) } }); // idempotent
  t.send('POST', '/api/salle/appel', { body: { code: '{CODE}', by: 'joueur-inconnu-1' } }); // no-match
  t.send('POST', '/api/salle/appel-fin', { body: { code: '{CODE}', match: 0, by: 'joueur-inconnu-1' } });
  t.send('POST', '/api/salle/appel-fin', { body: { code: '{CODE}', match: 0, by: H } });
  t.send('POST', '/api/salle/appel-fin', { body: { code: '{CODE}', by: H } }); // sans match
  t.send('POST', '/api/salle/resultat', { body: { code: '{CODE}', match: 0, score: '2-1', by: p0.a } });
  t.send('POST', '/api/salle/confirmer', { body: { code: '{CODE}', match: 0, by: p0.b, ok: false } }); // contesté
  t.send('GET', '/api/salle/etat', { query: 'code={CODE}&joueur=x' });
  t.send('POST', '/api/salle/resultat', { body: { code: '{CODE}', match: 0, score: '1-2', by: p0.b } });
  t.send('POST', '/api/salle/confirmer', { body: { code: '{CODE}', match: 0, by: H } }); // l'hôte valide
  t.send('POST', '/api/salle/resultat', { body: { code: '{CODE}', match: 1, score: '2-0', by: p1.a } });
  t.send('POST', '/api/salle/confirmer', { body: { code: '{CODE}', match: 1, by: H, ok: false } }); // l'hôte efface
  t.send('POST', '/api/salle/resultat', { body: { code: '{CODE}', match: 1, score: '0-2', by: p1.b } });
  t.send('POST', '/api/salle/appel', { body: { code: '{CODE}', by: p1.a } });
  t.send('POST', '/api/salle/terminer', { body: { code: '{CODE}', hostId: H } }); // le résultat en attente compte
});

const out = { note: 'généré par tests/fixtures/make-salle-parity.mjs — ne pas éditer à la main', scenarios };
writeFileSync(path.join(here, 'salle-parity.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`salle-parity.json : ${scenarios.length} scénarios, ${scenarios.reduce((n, s) => n + s.steps.length, 0)} requêtes`);
