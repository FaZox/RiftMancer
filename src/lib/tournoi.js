import { tx } from './i18n.js';
/**
 * Soirée tournoi en cours (PLAN-jeux-pages.md § 5) : état local, persisté
 * dans rf_tournoi. L'hôte (PC ou téléphone) fait les appariements suisses
 * (swiss.js), le minuteur tourne localement, chaque résultat Bo3 saisi est
 * aussi enregistré dans Matchs. « Rejoindre par QR » : le QR ne contient que
 * les infos de la salle (pas de serveur dans ce lot).
 *
 * Pur : testé sous Node (tests/tournoi.test.mjs).
 */

import { pairRound, standings, proposeRounds, bo3Result, parseBo3, hashSeed } from './swiss.js';

export const TOURNOI_KEY = 'rf_tournoi';

/** Secondes de minuteur par ronde (50 min, comme une ronde de tournoi). */
export const ROUND_SECONDS = 50 * 60;

export function readTournoi(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(TOURNOI_KEY) || 'null');
    return v && Array.isArray(v.players) && v.players.length >= 2 ? v : null;
  } catch { return null; }
}

export function writeTournoi(t, storage = globalThis.localStorage) {
  try {
    if (t) storage?.setItem(TOURNOI_KEY, JSON.stringify(t));
    else storage?.removeItem(TOURNOI_KEY);
  } catch { /* ignore */ }
}

/** Nouvelle soirée : ronde 1 tirée au hasard (graine = nom + date). */
export function newTournoi({ name, players, rounds, now = Date.now() }) {
  const seed = `${name}|${now}`;
  const t = {
    name: (name || tx('Soirée')).slice(0, 60),
    seed,
    rounds: rounds || proposeRounds(players.length),
    round: 0,
    players: players.map(p => ({ id: p.id, name: p.name || p.id })),
    pairs: pairRound(players, [], new Map(), 0, seed).map(p => ({ ...p, score: null })),
    left: (rounds || proposeRounds(players.length)) * ROUND_SECONDS,
    paused: false,
    createdAt: now,
  };
  return t;
}

/** Résultats saisis : [{ a, b, score }]. */
export function resultsOf(t) {
  return (t?.pairs || []).filter(p => p.score).map(p => ({ a: p.a, b: p.b, score: p.score }));
}

/** Classement courant. */
export function standingsOf(t) {
  return standings(t.players, resultsOf(t));
}

/** Matchs déjà joués (pour éviter les revanches). */
export function playedOf(t) {
  return (t?.pairs || []).filter(p => p.b).map(p => ({ a: p.a, b: p.b }));
}

/** Appariements de la ronde suivante. */
export function nextRound(t) {
  const pts = new Map(standingsOf(t).map(r => [r.id, r.pts]));
  const pairs = pairRound(t.players, playedOf(t), pts, t.round + 1, t.seed);
  return { ...t, round: t.round + 1, pairs: pairs.map(p => ({ ...p, score: null })), left: t.left + ROUND_SECONDS };
}

/** Saisit le score Bo3 de la paire i. */
export function addScore(t, i, score) {
  const pairs = t.pairs.map((p, k) => (k === i ? { ...p, score } : p));
  return { ...t, pairs };
}

/** Le match à enregistrer dans Matchs quand la paire contient « me » (sinon null). */
export function matchRecordOf(t, i, meId = 'me') {
  const p = t?.pairs?.[i];
  if (!p || !p.score || !p.b) return null;
  const sc = parseBo3(p.score);
  if (!sc) return null;
  const aIsMe = p.a === meId;
  const bIsMe = p.b === meId;
  if (!aIsMe && !bIsMe) return null;
  const res = bo3Result(p.score);
  const myResult = aIsMe ? res : (res === 'win' ? 'loss' : res === 'loss' ? 'win' : 'draw');
  const opp = aIsMe ? p.b : p.a;
  const games = [];
  for (let k = 0; k < sc.w + sc.l; k++) games.push({ result: k < sc.w ? (aIsMe ? 'win' : 'loss') : (aIsMe ? 'loss' : 'win') });
  return {
    date: Date.now(),
    mode: '1v1',
    oppName: (t.players.find(x => x.id === opp) || {}).name || opp,
    result: myResult,
    format: 'bo3',
    games,
    eventName: t.name,
    round: t.round + 1,
    deckId: null,
    myLegendId: null,
    oppLegendId: null,
    wentFirst: null,
    notes: '',
  };
}

/** Le QR de la salle (infos uniquement — pas de serveur dans ce lot). */
export function roomQrPayload(t, host = '') {
  return JSON.stringify({ app: 'riftmancer', kind: 'tournoi', name: t.name, round: t.round + 1, of: t.rounds, players: t.players.length, host });
}

export { proposeRounds, hashSeed };
