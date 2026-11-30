import { standings, proposeRounds } from './swiss.js';

/**
 * Prototype « hébergement téléphone » (archive/maquettes/ETUDE-hebergement-telephone.md § 6).
 * Sous-ensemble de electron/salle.cjs : créer, état, rejoindre. Le reste
 * (démarrer, ronde, résultat, terminer) viendra après le test sur appareil.
 *
 * Pur : aucun accès réseau ni natif ici. Le pont natif (salleHostBridge.js)
 * transmet les requêtes HTTP du plugin RiftboundHost à `handleSalleRequest`.
 * Testé sous Node (tests/salleHost.test.mjs).
 */

export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans 0/O/1/I/L
export const CODE_LEN = 6;
export const MAX_PLAYERS = 32;
const MAX_NAME = 40;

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

/** Nouvelle salle (lobby) : l'hôte est le premier joueur. Lève une erreur si l'id est invalide. */
export function createSalle({ name, hostId, hostName, now = Date.now(), rand } = {}) {
  if (!isValidId(hostId)) throw new HostError('bad-host', 'host id invalide');
  return {
    code: genCode(rand),
    name: cleanName(name, 'Soirée'),
    hostId,
    players: [{ id: hostId, name: cleanName(hostName, 'Hôte'), host: true, joinedAt: now }],
    seed: `salle|${now}`,
    rounds: proposeRounds(1),
    round: -1,
    status: 'lobby',
    pairs: [],
    history: [],
    timerEndsAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

/** Rejoint une salle en lobby. Retourne { salle, player }. */
export function addPlayer(s, { id, name, now = Date.now() } = {}) {
  if (!s || s.status !== 'lobby') throw new HostError('locked', 'salle verrouillée');
  if (!isValidId(id)) throw new HostError('bad-id', 'id invalide');
  const existing = s.players.find(p => p.id === id);
  if (existing) return { salle: s, player: existing };
  if (s.players.length >= MAX_PLAYERS) throw new HostError('full', 'salle pleine');
  const player = { id, name: cleanName(name, `J${s.players.length + 1}`), host: false, joinedAt: now };
  return { salle: { ...s, players: [...s.players, player], updatedAt: now }, player };
}

/** Vue envoyée aux clients (même forme que salle.cjs snapshot, sous-ensemble). */
export function snapshot(s, now = Date.now()) {
  return {
    code: s.code, name: s.name, hostId: s.hostId, status: s.status,
    round: s.round, rounds: s.rounds, players: s.players,
    pairs: s.pairs.map(p => ({ a: p.a, b: p.b, score: p.score })),
    results: [...s.history],
    standings: standings(s.players, s.history.map(r => ({ a: r.a, b: r.b, score: r.score }))),
    timerEndsAt: s.timerEndsAt,
    serverNow: now,
  };
}

export class HostError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const json = (status, obj) => ({ status, body: obj });
const refused = () => json(404, { error: 'not found' }); // même réponse qu'un mauvais code (rien ne fuite)

/**
 * Routage des requêtes entrantes. `req` = { method, path, query (URLSearchParams ou objet), body (objet ou null) }.
 * Retourne { state, status, body } : le nouvel état de la salle (ou le même) et la réponse HTTP.
 */
export function handleSalleRequest(state, req, now = Date.now()) {
  const query = req.query instanceof URLSearchParams ? req.query : new URLSearchParams(req.query || {});
  const body = req.body && typeof req.body === 'object' ? req.body : null;

  if (req.path === '/api/salle/creer' && req.method === 'POST') {
    if (!body || !isValidId(body.hostId)) return { state, ...refused() };
    const salle = createSalle({ name: body.name, hostId: body.hostId, hostName: body.hostName, now });
    return { state: salle, ...json(200, { ok: true, code: salle.code, salle: snapshot(salle, now) }) };
  }

  if (req.path === '/api/salle/etat' && req.method === 'GET') {
    const code = query.get('code');
    if (!isValidCode(code) || !state || state.code !== code) return { state, ...refused() };
    return { state, ...json(200, { ok: true, salle: snapshot(state, now), me: query.get('joueur') }) };
  }

  if (req.path === '/api/salle/rejoindre' && req.method === 'POST') {
    if (!body || !isValidCode(body.code) || !state || state.code !== body.code) return { state, ...refused() };
    try {
      const { salle, player } = addPlayer(state, { id: body.id, name: body.name, now });
      return { state: salle, ...json(200, { ok: true, player, salle: snapshot(salle, now) }) };
    } catch (e) {
      return { state, ...json(409, { error: e.code || 'error' }) };
    }
  }

  return { state, ...refused() };
}
