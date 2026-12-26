// @ts-check
/**
 * Salle de tournoi hébergée par le PC (PLAN-jeux-pages.md § 5, décision
 * « PC d'abord ») : une salle par PC, sur le serveur local existant
 * (server.cjs → routes /api/salle/*), rejointe par QR (adresse LAN + code).
 *
 * Pas de compte, pas de serveur extérieur : le code de salle à 6 caractères
 * est le seul secret (routes non chiffrées mais code requis, rate-limitées).
 * Les appariements sont les suisses de src/lib/swiss.js (require ESM, pur),
 * le minuteur est indicatif (endsAt, le client interroge l'état).
 *
 * Pur et déterministe : testé sous Node (tests/salle.test.cjs).
 */
const crypto = require('node:crypto');
const swiss = require('../src/lib/swiss.js');

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sans 0/O/1/I/L
const CODE_LEN = 6;
const ROUND_MS = 50 * 60 * 1000; // 50 min par ronde, comme tournoi.js
const MAX_PLAYERS = 32;
const MAX_NAME = 40;

class SalleError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const genCode = (rand = () => crypto.randomBytes(CODE_LEN)) => {
  const b = rand();
  let out = '';
  for (let i = 0; i < CODE_LEN; i++) out += CODE_ALPHABET[b[i] % CODE_ALPHABET.length];
  return out;
};

const isValidCode = (code) => typeof code === 'string' && code.length === CODE_LEN && [...code].every(c => CODE_ALPHABET.includes(c));
const isValidId = (id) => typeof id === 'string' && /^[a-z0-9-]{8,60}$/i.test(id);
const cleanName = (n, fallback) => {
  // eslint-disable-next-line no-control-regex -- strip control characters from names
  const s = String(n || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  return s || fallback;
};

/** Nouvelle salle (lobby) : l'hôte est le premier joueur. */
function createSalle({ name, hostId, hostName, now = Date.now(), rand } = /** @type {any} */ ({})) {
  if (!isValidId(hostId)) throw new SalleError('bad-host', 'host id invalide');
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

/** Rejoint la salle (lobby uniquement). Retourne { salle, player, created }. */
function addPlayer(s, { id, name, now = Date.now() } = /** @type {any} */ ({})) {
  if (!s || s.status !== 'lobby') throw new SalleError('locked', 'salle verrouillée');
  if (!isValidId(id)) throw new SalleError('bad-id', 'id invalide');
  const existing = s.players.find(p => p.id === id);
  if (existing) return { salle: s, player: existing, created: false };
  if (s.players.length >= MAX_PLAYERS) throw new SalleError('full', 'salle pleine');
  const player = { id, name: cleanName(name, `J${s.players.length + 1}`), host: false, joinedAt: now };
  return { salle: { ...s, players: [...s.players, player], updatedAt: now }, player, created: true };
}

/** Quitte la salle (lobby, pas l'hôte). */
function removePlayer(s, id) {
  if (!s || s.status !== 'lobby') throw new SalleError('locked', 'salle verrouillée');
  if (id === s.hostId) throw new SalleError('host', 'l’hôte ne quitte pas');
  if (!s.players.some(p => p.id === id)) throw new SalleError('no-player', 'joueur inconnu');
  return { ...s, players: s.players.filter(p => p.id !== id), updatedAt: Date.now() };
}

/** Démarre la ronde 1 (lobby → running, 2 joueurs min). */
function startRound(s, now = Date.now()) {
  if (!s || s.status !== 'lobby') throw new SalleError('locked', 'salle verrouillée');
  if (s.players.length < 2) throw new SalleError('too-few', '2 joueurs minimum');
  const rounds = swiss.proposeRounds(s.players.length);
  const pairs = swiss.pairRound(s.players, [], new Map(), 0, s.seed).map(p => ({ ...p, score: null, pending: null, by: null }));
  return { ...s, status: 'running', round: 0, rounds, pairs, calls: [], timerEndsAt: now + ROUND_MS, updatedAt: now };
}

/** Tous les résultats (rondes terminées + ronde en cours scorée). */
const resultsOf = (s) => [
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
  if (!s || s.status !== 'running') throw new SalleError('locked', 'pas de ronde en cours');
  const i = Number(match);
  const p = s.pairs[i];
  if (!p || !p.b) throw new SalleError('no-match', 'match inconnu');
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
function reportScore(s, { match, score, by }, now = Date.now()) {
  const { i, p } = matchOf(s, match);
  if (!swiss.BO3.includes(score)) throw new SalleError('bad-score', 'score Bo3 attendu');
  if (!inMatch(p, by) && by !== s.hostId) throw new SalleError('not-in-match', 'pas un joueur de ce match');
  if (p.score && by !== s.hostId) throw new SalleError('done', 'résultat déjà confirmé');
  if (inMatch(p, by) && !(by === s.hostId && p.score)) {
    return { ...s, pairs: setPair(s, i, { score: null, pending: score, by }), updatedAt: now };
  }
  return { ...s, pairs: setPair(s, i, { score, pending: null, by }), calls: callsSettled(s, i), updatedAt: now };
}

/** Confirme (ou conteste, `ok: false`) le résultat en attente : l'adversaire ou l'hôte. */
function confirmScore(s, { match, by, ok = true }, now = Date.now()) {
  const { i, p } = matchOf(s, match);
  if (!p.pending) throw new SalleError('nothing', 'aucun résultat à confirmer');
  if (by !== s.hostId && !(inMatch(p, by) && by !== p.by)) throw new SalleError('not-in-match', 'à l’adversaire de confirmer');
  if (ok !== false) return { ...s, pairs: setPair(s, i, { score: p.pending, pending: null }), calls: callsSettled(s, i), updatedAt: now };
  const calls = by === s.hostId ? callsSettled(s, i) : [...callsWithout(s, i), { match: i, by, at: now, reason: 'dispute' }];
  return { ...s, pairs: setPair(s, i, { pending: null, by: null }), calls, updatedAt: now };
}

/** Un joueur appelle l'arbitre à sa table (un seul appel par table). */
function callJudge(s, { by }, now = Date.now()) {
  if (!s || s.status !== 'running') throw new SalleError('locked', 'pas de ronde en cours');
  const i = s.pairs.findIndex(p => p.b && inMatch(p, by));
  if (i < 0) throw new SalleError('no-match', 'match inconnu');
  if ((s.calls || []).some(c => c.match === i)) return s;
  return { ...s, calls: [...(s.calls || []), { match: i, by, at: now, reason: 'call' }], updatedAt: now };
}

/** Fin d'un appel : l'hôte (« J'y vais ») ou un joueur de la table (annulation). */
function endCall(s, { match, by }, now = Date.now()) {
  const { i, p } = matchOf(s, match);
  if (!inMatch(p, by) && by !== s.hostId) throw new SalleError('not-in-match', 'pas un joueur de ce match');
  return { ...s, calls: callsWithout(s, i), updatedAt: now };
}

/** Ronde suivante (tous les matchs de la ronde ont un score). */
function nextRound(s, now = Date.now()) {
  if (!s || s.status !== 'running') throw new SalleError('locked', 'pas de ronde en cours');
  if (!allScored(s)) throw new SalleError('pending', 'résultats manquants');
  if (s.round + 1 >= s.rounds) throw new SalleError('last', 'dernière ronde');
  const history = [...(s.history || []), ...(s.pairs || []).filter(p => p.b && p.score).map((p, i) => ({ i, round: s.round, a: p.a, b: p.b, score: p.score }))];
  const pts = new Map(swiss.standings(s.players, resultsOf(s).map(r => ({ a: r.a, b: r.b, score: r.score }))).map(r => [r.id, r.pts]));
  const pairs = swiss.pairRound(s.players, playedOf(s), pts, s.round + 1, s.seed).map(p => ({ ...p, score: null, pending: null, by: null }));
  return { ...s, round: s.round + 1, pairs, calls: [], history, timerEndsAt: now + ROUND_MS, updatedAt: now };
}

/** Classement courant. */
function standingsOf(s) {
  return swiss.standings(s.players, resultsOf(s).map(r => ({ a: r.a, b: r.b, score: r.score })));
}

/** Snapshot envoyé aux clients (tout le monde voit tout : tournoi entre amis, en local). */
function snapshot(s, now = Date.now()) {
  return {
    code: s.code, name: s.name, hostId: s.hostId, status: s.status,
    round: s.round, rounds: s.rounds, players: s.players,
    pairs: s.pairs.map(p => ({ a: p.a, b: p.b, score: p.score, pending: p.pending ?? null, by: p.by ?? null })),
    calls: (s.calls || []).map(c => ({ match: c.match, by: c.by, at: c.at, reason: c.reason })),
    results: resultsOf(s), // toutes les rondes (history + ronde en cours)
    standings: standingsOf(s),
    timerEndsAt: s.timerEndsAt,
    serverNow: now,
  };
}

/** Clôture (hôte) : retourne la salle « done » et les résultats à enregistrer. */
function closeSalle(s, now = Date.now()) {
  if (!s || s.hostId === undefined) throw new SalleError('no-salle', 'pas de salle');
  // Les résultats saisis et jamais contestés sont comptés.
  const closed = { ...s, pairs: (s.pairs || []).map(p => (p.pending ? { ...p, score: p.pending, pending: null } : p)), calls: [] };
  return { ...closed, status: 'done', closedAt: now, updatedAt: now, results: resultsOf(closed) };
}

/**
 * Les matchs d'un joueur, prêts pour org.matches (même forme que
 * tournoi.js matchRecordOf) : id déterministe `salle:<code>:r<round>:m<i>`
 * pour ne jamais enregistrer deux fois.
 */
function matchesFor(s, playerId, playerName = 'moi') {
  const nameOf = (id) => (s.players.find(p => p.id === id) || {}).name || id;
  const out = [];
  for (const r of resultsOf(s)) {
    if (r.a !== playerId && r.b !== playerId) continue;
    const sc = swiss.parseBo3(r.score);
    if (!sc) continue;
    const aIsMe = r.a === playerId;
    const res = swiss.bo3Result(r.score);
    const myResult = aIsMe ? res : (res === 'win' ? 'loss' : res === 'loss' ? 'win' : 'draw');
    const games = [];
    for (let k = 0; k < sc.w + sc.l; k++) games.push({ result: k < sc.w ? (aIsMe ? 'win' : 'loss') : (aIsMe ? 'loss' : 'win') });
    out.push({
      id: `salle:${s.code}:r${r.round}:m${r.i}`,
      date: s.closedAt || Date.now(),
      mode: '1v1',
      oppName: nameOf(aIsMe ? r.b : r.a),
      result: myResult,
      format: 'bo3',
      games,
      eventName: s.name,
      round: r.round + 1,
      deckId: null, myLegendId: null, oppLegendId: null, wentFirst: null, notes: '',
    });
  }
  return out;
}

/** JSON persistant (store.setMeta) : la salle survit au redémarrage du PC tant qu'elle n'est pas « done ». */
function serialize(s) { return s ? JSON.stringify(s) : null; }
function deserialize(text) {
  try {
    const s = JSON.parse(text || 'null');
    return s && isValidCode(s.code) && Array.isArray(s.players) && s.players.length <= MAX_PLAYERS && ['lobby', 'running', 'done'].includes(s.status)
      && (!s.history || (Array.isArray(s.history) && s.history.length <= 500)) ? s : null;
  } catch { return null; }
}

module.exports = {
  SalleError, ROUND_MS, MAX_PLAYERS, CODE_LEN,
  genCode, isValidCode, isValidId, createSalle, addPlayer, removePlayer,
  startRound, reportScore, confirmScore, callJudge, endCall, nextRound, allScored, standingsOf, snapshot, closeSalle,
  resultsOf, matchesFor, serialize, deserialize,
};
