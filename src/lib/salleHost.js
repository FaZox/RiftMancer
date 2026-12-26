// @ts-check
import { standings, pairRound, proposeRounds, BO3 } from './swiss.js';

/**
 * Salle de tournoi hébergée par un téléphone (ETUDE-hebergement-telephone.md).
 * Port de electron/salle.cjs + routes de electron/server.cjs (/api/salle/*),
 * pour que l'interface hôte et les joueurs restent identiques quel que soit
 * l'appareil qui héberge.
 *
 * Pur : aucun accès réseau ni natif. Le pont natif (salleHostBridge.js)
 * transmet les requêtes HTTP du plugin RiftboundHost à `handleSalleRequest`.
 * Testé sous Node (tests/salleHost.test.mjs).
 */

export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans 0/O/1/I/L
export const CODE_LEN = 6;
export const MAX_PLAYERS = 32;
export const ROUND_MS = 50 * 60 * 1000; // 50 min par ronde, comme le PC
const MAX_NAME = 40;

export class HostError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const randomBytes = (n) => {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
};

export const genCode = (rand = () => randomBytes(CODE_LEN)) => {
  const b = rand();
  let out = '';
  for (let i = 0; i < CODE_LEN; i++) out += CODE_ALPHABET[b[i] % CODE_ALPHABET.length];
  return out;
};

export const isValidCode = (code) => typeof code === 'string' && code.length === CODE_LEN && [...code].every(c => CODE_ALPHABET.includes(c));
export const isValidId = (id) => typeof id === 'string' && /^[a-z0-9-]{8,60}$/i.test(id);

const cleanName = (n, fallback) => {
  // eslint-disable-next-line no-control-regex -- on retire les caractères de contrôle
  const s = String(n || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  return s || fallback;
};

/** Nouvelle salle (lobby) : l'hôte est le premier joueur. */
export function createSalle({ name, hostId, hostName, now = Date.now(), rand } = /** @type {any} */ ({})) {
  if (!isValidId(hostId)) throw new HostError('bad-host', 'host id invalide');
  return {
    code: genCode(rand),
    name: cleanName(name, 'Soirée'),
    hostId,
    players: [{ id: hostId, name: cleanName(hostName, 'Hôte'), host: true, joinedAt: now }],
    seed: `salle|${now}`,
    rounds: 0,
    round: -1, // -1 = lobby
    status: 'lobby', // lobby | running | done
    pairs: [], // ronde en cours : [{ a, b|null, score|null, pending|null, by|null }]
    calls: [], // appels arbitre de la ronde : [{ match, by, at, reason }]
    history: [], // résultats des rondes terminées : [{ i, round, a, b, score }]
    timerEndsAt: null,
    createdAt: now,
    updatedAt: now,
    closedAt: null,
  };
}

/** Rejoint la salle (lobby uniquement). Retourne { salle, player }. */
export function addPlayer(s, { id, name, now = Date.now() } = /** @type {any} */ ({})) {
  if (!s || s.status !== 'lobby') throw new HostError('locked', 'salle verrouillée');
  if (!isValidId(id)) throw new HostError('bad-id', 'id invalide');
  const existing = s.players.find(p => p.id === id);
  if (existing) return { salle: s, player: existing };
  if (s.players.length >= MAX_PLAYERS) throw new HostError('full', 'salle pleine');
  const player = { id, name: cleanName(name, `J${s.players.length + 1}`), host: false, joinedAt: now };
  return { salle: { ...s, players: [...s.players, player], updatedAt: now }, player };
}

/** Quitte la salle (lobby, pas l'hôte). */
export function removePlayer(s, id, now = Date.now()) {
  if (!s || s.status !== 'lobby') throw new HostError('locked', 'salle verrouillée');
  if (id === s.hostId) throw new HostError('host', 'l’hôte ne quitte pas');
  if (!s.players.some(p => p.id === id)) throw new HostError('no-player', 'joueur inconnu');
  return { ...s, players: s.players.filter(p => p.id !== id), updatedAt: now };
}

/** Démarre la ronde 1 (lobby → running, 2 joueurs min). */
export function startRound(s, now = Date.now()) {
  if (!s || s.status !== 'lobby') throw new HostError('locked', 'salle verrouillée');
  if (s.players.length < 2) throw new HostError('too-few', '2 joueurs minimum');
  const rounds = proposeRounds(s.players.length);
  const pairs = pairRound(s.players, [], new Map(), 0, s.seed).map(p => ({ ...p, score: null, pending: null, by: null }));
  return { ...s, status: 'running', round: 0, rounds, pairs, calls: [], timerEndsAt: now + ROUND_MS, updatedAt: now };
}

/** Tous les résultats (rondes terminées + ronde en cours scorée). */
export const resultsOf = (s) => [
  ...(s.history || []),
  ...(s.pairs || []).filter(p => p.b && p.score).map((p, i) => ({ i, round: s.round, a: p.a, b: p.b, score: p.score })),
];
const playedOf = (s) => [
  ...(s.history || []).map(r => ({ a: r.a, b: r.b })),
  ...(s.pairs || []).filter(p => p.b).map(p => ({ a: p.a, b: p.b })),
];
const allScored = (s) => (s.pairs || []).every(p => !p.b || p.score);

/** La paire n° `match` de la ronde en cours (hors bye), avec son index. */
function matchOf(s, match) {
  if (!s || s.status !== 'running') throw new HostError('locked', 'pas de ronde en cours');
  const i = Number(match);
  const p = s.pairs[i];
  if (!p || !p.b) throw new HostError('no-match', 'match inconnu');
  return { i, p };
}
const inMatch = (p, id) => id === p.a || id === p.b;
const setPair = (s, i, patch) => s.pairs.map((q, k) => (k === i ? { ...q, ...patch } : q));
const callsWithout = (s, i) => (s.calls || []).filter(c => c.match !== i);
/** Un résultat devenu définitif clôt la contestation de la table. */
const callsSettled = (s, i) => (s.calls || []).filter(c => c.match !== i || c.reason !== 'dispute');

/**
 * Saisit le score Bo3 d'un match de la ronde en cours. `by` doit être l'un des
 * deux joueurs du match ou l'hôte. Le score est du point de vue de `a`.
 * Saisi par un joueur du match : en attente de confirmation (`pending`) ;
 * saisi par l'hôte hors du match (ou pour corriger son propre résultat confirmé) : définitif.
 */
export function reportScore(s, { match, score, by }, now = Date.now()) {
  const { i, p } = matchOf(s, match);
  if (!BO3.includes(score)) throw new HostError('bad-score', 'score Bo3 attendu');
  if (!inMatch(p, by) && by !== s.hostId) throw new HostError('not-in-match', 'pas un joueur de ce match');
  if (p.score && by !== s.hostId) throw new HostError('done', 'résultat déjà confirmé');
  if (inMatch(p, by) && !(by === s.hostId && p.score)) {
    return { ...s, pairs: setPair(s, i, { score: null, pending: score, by }), updatedAt: now };
  }
  return { ...s, pairs: setPair(s, i, { score, pending: null, by }), calls: callsSettled(s, i), updatedAt: now };
}

/** Confirme (ou conteste, `ok: false`) le résultat en attente : l'adversaire ou l'hôte. */
export function confirmScore(s, { match, by, ok = true }, now = Date.now()) {
  const { i, p } = matchOf(s, match);
  if (!p.pending) throw new HostError('nothing', 'aucun résultat à confirmer');
  if (by !== s.hostId && !(inMatch(p, by) && by !== p.by)) throw new HostError('not-in-match', 'à l’adversaire de confirmer');
  if (ok !== false) return { ...s, pairs: setPair(s, i, { score: p.pending, pending: null }), calls: callsSettled(s, i), updatedAt: now };
  const calls = by === s.hostId ? callsSettled(s, i) : [...callsWithout(s, i), { match: i, by, at: now, reason: 'dispute' }];
  return { ...s, pairs: setPair(s, i, { pending: null, by: null }), calls, updatedAt: now };
}

/** Un joueur appelle l'arbitre à sa table (un seul appel par table). */
export function callJudge(s, { by }, now = Date.now()) {
  if (!s || s.status !== 'running') throw new HostError('locked', 'pas de ronde en cours');
  const i = s.pairs.findIndex(p => p.b && inMatch(p, by));
  if (i < 0) throw new HostError('no-match', 'match inconnu');
  if ((s.calls || []).some(c => c.match === i)) return s;
  return { ...s, calls: [...(s.calls || []), { match: i, by, at: now, reason: 'call' }], updatedAt: now };
}

/** Fin d'un appel : l'hôte (« J'y vais ») ou un joueur de la table (annulation). */
export function endCall(s, { match, by }, now = Date.now()) {
  const { i, p } = matchOf(s, match);
  if (!inMatch(p, by) && by !== s.hostId) throw new HostError('not-in-match', 'pas un joueur de ce match');
  return { ...s, calls: callsWithout(s, i), updatedAt: now };
}

/** Ronde suivante (tous les matchs de la ronde ont un score). */
export function nextRound(s, now = Date.now()) {
  if (!s || s.status !== 'running') throw new HostError('locked', 'pas de ronde en cours');
  if (!allScored(s)) throw new HostError('pending', 'résultats manquants');
  if (s.round + 1 >= s.rounds) throw new HostError('last', 'dernière ronde');
  const history = [...(s.history || []), ...(s.pairs || []).filter(p => p.b && p.score).map((p, i) => ({ i, round: s.round, a: p.a, b: p.b, score: p.score }))];
  // Classement et matchs joués calculés AVANT la mise à jour de l'historique (comme salle.cjs) : pas de double comptage.
  const pts = new Map(standings(s.players, resultsOf(s).map(r => ({ a: r.a, b: r.b, score: r.score }))).map(r => [r.id, r.pts]));
  const pairs = pairRound(s.players, playedOf(s), pts, s.round + 1, s.seed).map(p => ({ ...p, score: null, pending: null, by: null }));
  return { ...s, round: s.round + 1, pairs, calls: [], history, timerEndsAt: now + ROUND_MS, updatedAt: now };
}

/** Classement courant. */
export function standingsOf(s) {
  return standings(s.players, resultsOf(s).map(r => ({ a: r.a, b: r.b, score: r.score })));
}

/** Vue envoyée aux clients (tout le monde voit tout : tournoi entre amis, en local). */
export function snapshot(s, now = Date.now()) {
  return {
    code: s.code, name: s.name, hostId: s.hostId, status: s.status,
    round: s.round, rounds: s.rounds, players: s.players,
    pairs: s.pairs.map(p => ({ a: p.a, b: p.b, score: p.score, pending: p.pending ?? null, by: p.by ?? null })),
    calls: (s.calls || []).map(c => ({ match: c.match, by: c.by, at: c.at, reason: c.reason })),
    results: resultsOf(s),
    standings: standingsOf(s),
    timerEndsAt: s.timerEndsAt,
    serverNow: now,
  };
}

/** Clôture (hôte) : retourne la salle « done » avec ses résultats. */
export function closeSalle(s, now = Date.now()) {
  if (!s || s.hostId === undefined) throw new HostError('no-salle', 'pas de salle');
  // Les résultats saisis et jamais contestés sont comptés.
  const closed = { ...s, pairs: (s.pairs || []).map(p => (p.pending ? { ...p, score: p.pending, pending: null } : p)), calls: [] };
  return { ...closed, status: 'done', closedAt: now, updatedAt: now, results: resultsOf(closed) };
}

const json = (status, obj) => ({ status, body: obj });
// Même réponse qu'un mauvais code (rien ne fuite).
const refused = (state) => ({ state, ...json(404, { error: 'not found' }) });

const GET = 'GET';
const POST = 'POST';

/**
 * Routage des requêtes entrantes. `req` = { method, path, query, body }.
 * `ctx` = { host, port } : l'adresse LAN du téléphone, transmise au créateur de salle (QR).
 * Retourne { state, status, body } : le nouvel état de la salle et la réponse HTTP.
 */
export function handleSalleRequest(state, req, ctx = {}, now = Date.now()) {
  const query = req.query instanceof URLSearchParams ? req.query : new URLSearchParams(req.query || {});
  const body = req.body && typeof req.body === 'object' ? req.body : null;
  const path = req.path;
  const method = req.method;

  try {
    if (path === '/api/salle/creer' && method === POST) {
      if (!body || !isValidId(body.hostId)) return refused(state);
      let base = state;
      if (base && base.status !== 'done') base = closeSalle(base, now); // remplacée
      const salle = createSalle({ name: body.name, hostId: body.hostId, hostName: body.hostName, now });
      const host = ctx.host ?? null;
      const port = ctx.port ?? null;
      return {
        state: salle,
        ...json(200, {
          ok: true, code: salle.code, host, port,
          qr: JSON.stringify({ app: 'riftmancer', kind: 'salle', code: salle.code, host, port }),
          salle: snapshot(salle, now),
        }),
      };
    }

    if (path === '/api/salle/etat' && method === GET) {
      const code = query.get('code');
      if (!isValidCode(code) || !state || state.code !== code) return refused(state);
      return { state, ...json(200, { ok: true, salle: snapshot(state, now), me: query.get('joueur') }) };
    }

    if (method !== POST) return refused(state);

    // Toutes les autres routes POST exigent le code de la salle en cours.
    if (!body || !isValidCode(body.code) || !state || state.code !== body.code) return refused(state);

    if (path === '/api/salle/rejoindre') {
      const { salle, player } = addPlayer(state, { id: body.id, name: body.name, now });
      return { state: salle, ...json(200, { ok: true, player, salle: snapshot(salle, now) }) };
    }

    if (path === '/api/salle/quitter') {
      const next = removePlayer(state, body.id, now);
      const alive = next.players.length ? next : null;
      return { state: alive, ...json(200, { ok: true, salle: alive ? snapshot(alive, now) : null }) };
    }

    const hostOnly = body.hostId === state.hostId;
    if (path === '/api/salle/demarrer') {
      if (!hostOnly) return refused(state);
      const next = startRound(state, now);
      return { state: next, ...json(200, { ok: true, salle: snapshot(next, now) }) };
    }
    if (path === '/api/salle/ronde') {
      if (!hostOnly) return refused(state);
      const next = nextRound(state, now);
      return { state: next, ...json(200, { ok: true, salle: snapshot(next, now) }) };
    }
    if (path === '/api/salle/resultat') {
      const next = reportScore(state, { match: body.match, score: body.score, by: body.by }, now);
      return { state: next, ...json(200, { ok: true, salle: snapshot(next, now) }) };
    }
    if (path === '/api/salle/confirmer') {
      const next = confirmScore(state, { match: body.match, by: body.by, ok: body.ok !== false }, now);
      return { state: next, ...json(200, { ok: true, salle: snapshot(next, now) }) };
    }
    if (path === '/api/salle/appel') {
      const next = callJudge(state, { by: body.by }, now);
      return { state: next, ...json(200, { ok: true, salle: snapshot(next, now) }) };
    }
    if (path === '/api/salle/appel-fin') {
      const next = endCall(state, { match: body.match, by: body.by }, now);
      return { state: next, ...json(200, { ok: true, salle: snapshot(next, now) }) };
    }
    if (path === '/api/salle/terminer') {
      if (!hostOnly) return refused(state);
      const next = closeSalle(state, now);
      return { state: next, ...json(200, { ok: true, salle: snapshot(next, now), results: resultsOf(next) }) };
    }
    if (path === '/api/salle/supprimer') {
      if (!hostOnly) return refused(state);
      return { state: null, ...json(200, { ok: true }) };
    }
    return refused(state);
  } catch (e) {
    if (e instanceof HostError) return { state, ...json(409, { error: e.code, message: e.message }) };
    throw e;
  }
}
