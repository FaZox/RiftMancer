// @ts-check
import { t } from './i18n.js';
/**
 * Soirée tournoi en cours (PLAN-jeux-pages.md § 5) : état local, persisté
 * dans rf_tournoi. L'hôte (PC ou téléphone) fait les appariements suisses
 * (swiss.js), le minuteur tourne localement, chaque résultat Bo3 saisi est
 * aussi enregistré dans Matchs.
 * Pour que chacun saisisse sur son téléphone, voir la salle (salleClient.js).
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

/**
 * Secondes restantes au minuteur. En marche, il se lit sur l'heure de fin
 * (`endAt`) : il continue quand la page est fermée.
 */
export function remaining(t, now = Date.now()) {
  if (t.paused || !t.endAt) return t.left;
  return Math.max(0, Math.round((t.endAt - now) / 1000));
}

/** La soirée avec `left` à jour (même objet si rien n'a changé). */
export function tick(t, now = Date.now()) {
  if (!t) return t;
  // soirée enregistrée avant `endAt` : elle repart de son temps restant
  if (!t.paused && !t.endAt) return { ...t, endAt: now + t.left * 1000 };
  const left = remaining(t, now);
  return left === t.left ? t : { ...t, left };
}

export function togglePause(t, now = Date.now()) {
  return t.paused
    ? { ...t, paused: false, endAt: now + t.left * 1000 }
    : { ...t, paused: true, left: remaining(t, now), endAt: null };
}

export const isLastRound = (t) => t.round >= t.rounds - 1;

/** Nouvelle soirée : ronde 1 tirée au hasard (graine = nom + date). */
export function newTournoi({ name, players, rounds, deck = null, now = Date.now() }) {
  const seed = `${name}|${now}`;
  const tournoi = {
    name: (name || t('matchs.soiree')).slice(0, 60),
    seed,
    rounds: rounds || proposeRounds(players.length),
    round: 0,
    players: players.map(p => ({ id: p.id, name: p.name || p.id, ...(p.legendId ? { legendId: p.legendId } : p.id === 'me' && deck?.legendId ? { legendId: deck.legendId } : {}) })),
    pairs: pairRound(players, [], new Map(), 0, seed).map(p => ({ ...p, score: null })),
    history: [], // les tables des rondes terminées : [{ round, a, b, score }]
    left: ROUND_SECONDS,
    paused: false,
    endAt: now + ROUND_SECONDS * 1000,
    deckId: deck?.id || null,
    createdAt: now,
  };
  return tournoi;
}

const tables = (t) => [
  ...(t?.history || []),
  ...(t?.pairs || []).map(p => ({ round: t.round, a: p.a, b: p.b, score: p.score })),
].filter(p => p.b);

/** Résultats saisis, toutes les rondes : [{ round, a, b, score }]. */
export function resultsOf(t) {
  return tables(t).filter(p => p.score);
}

/** Classement courant. */
export function standingsOf(t) {
  return standings(t.players, resultsOf(t));
}

/** Matchs déjà joués (pour éviter les revanches). */
export function playedOf(t) {
  return tables(t).map(p => ({ a: p.a, b: p.b }));
}

/** Tous les scores de la ronde sont saisis (une exemption n'en a pas). */
export const roundDone = (t) => !!t && t.pairs.every(p => !p.b || p.score);

/** Appariements de la ronde suivante (jamais au-delà du nombre de rondes) ; le minuteur repart à 50 min. */
export function nextRound(t, now = Date.now()) {
  if (isLastRound(t) || !roundDone(t)) return t;
  const pts = new Map(standingsOf(t).map(r => [r.id, r.pts]));
  const pairs = pairRound(t.players, playedOf(t), pts, t.round + 1, t.seed);
  return { ...t, history: tables(t), round: t.round + 1, pairs: pairs.map(p => ({ ...p, score: null })), left: ROUND_SECONDS, paused: false, endAt: now + ROUND_SECONDS * 1000 };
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
  const playerOf = (id) => t.players.find(x => x.id === id) || {};
  const games = [];
  for (let k = 0; k < sc.w + sc.l; k++) games.push({ result: k < sc.w ? (aIsMe ? 'win' : 'loss') : (aIsMe ? 'loss' : 'win') });
  return {
    date: Date.now(),
    mode: '1v1',
    oppName: playerOf(opp).name || opp,
    result: myResult,
    format: 'bo3',
    games,
    eventName: t.name,
    round: t.round + 1,
    rounds: t.rounds,
    deckId: t.deckId || null,
    myLegendId: playerOf(meId).legendId || null,
    oppLegendId: playerOf(opp).legendId || null,
    wentFirst: null,
    notes: '',
  };
}

/**
 * Saisit (ou corrige) le score de la table i et garde Matchs à jour : un seul
 * match par table, mis à jour à la correction. `matches` : { items, save }.
 * Renvoie { tournoi, saved: 'new' | 'updated' | null }.
 */
export function scoreTable(t, i, score, matches, meId = 'me') {
  const before = t.pairs[i];
  let nt = addScore(t, i, score);
  const rec = matchRecordOf(nt, i, meId);
  if (!rec) return { tournoi: nt, saved: null };
  if (!before.saved) {
    const match = matches.save(rec);
    nt.pairs[i] = { ...nt.pairs[i], saved: true, matchId: match?.id };
    return { tournoi: nt, saved: 'new' };
  }
  // soirée commencée avant `matchId` : on retrouve le match de cette ronde
  const old = matches.items.find(m => (before.matchId ? m.id === before.matchId
    : m.eventName === rec.eventName && m.round === rec.round && m.oppName === rec.oppName));
  if (!old) return { tournoi: nt, saved: null }; // supprimé de l'historique : il le reste
  matches.save({ id: old.id, result: rec.result, games: rec.games, ...(rec.oppLegendId ? { oppLegendId: rec.oppLegendId } : {}) });
  nt.pairs[i] = { ...nt.pairs[i], matchId: old.id };
  return { tournoi: nt, saved: 'updated' };
}

export { proposeRounds, hashSeed };
