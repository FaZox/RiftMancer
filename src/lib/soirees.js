// @ts-check
/**
 * Les soirées terminées, gardées sur l'appareil pour la Chronique
 * (archive/maquettes/PLAN-chronique.md § 1) : les tables de tous les joueurs,
 * pas seulement les miennes (celles-là sont déjà dans Matchs).
 *
 * Soirée : { id, name, date, rounds, meId, players: [{ id, name }], results: [{ round, a, b, score }] }
 * `round` commence à 0.
 *
 * Pur : testé sous Node (tests/chronique.test.mjs).
 */
import { resultsOf } from './tournoi.js';

export const SOIREES_KEY = 'rf_soirees';
export const LEGEND_PICKS_KEY = 'rf_chronique_lg';
const MAX = 30;

const read = (key, storage, fallback) => {
  try { return JSON.parse(storage?.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
};

export function readSoirees(storage = globalThis.localStorage) {
  const v = read(SOIREES_KEY, storage, []);
  return Array.isArray(v) ? v.filter(s => s && s.id && Array.isArray(s.players) && Array.isArray(s.results)) : [];
}

/** Archive (ou remplace) une soirée ; la plus récente d'abord. */
export function saveSoiree(soiree, storage = globalThis.localStorage) {
  if (!soiree) return readSoirees(storage);
  const old = readSoirees(storage).find(s => s.id === soiree.id);
  const kept = old ? { ...soiree, date: old.date } : soiree; // une clôture relue garde sa date
  const list = [kept, ...readSoirees(storage).filter(s => s.id !== soiree.id)]
    .sort((a, b) => b.date - a.date).slice(0, MAX);
  try { storage?.setItem(SOIREES_KEY, JSON.stringify(list)); } catch { /* stockage plein : pas de Chronique */ }
  return list;
}

const build = ({ id, name, date, rounds, meId, players, results }) => {
  const played = (results || []).filter(r => r && r.a && r.b && r.score)
    .map(r => ({ round: r.round || 0, a: r.a, b: r.b, score: r.score }));
  if (!played.length) return null;
  return { id, name, date, rounds, meId, players: players.map(p => ({ id: p.id, name: p.name || p.id })), results: played };
};

/** La soirée organisée sur cet appareil (rf_tournoi), ou null sans aucun résultat. */
export function soireeFromTournoi(t, now = Date.now()) {
  if (!t) return null;
  return build({ id: `t:${t.createdAt}`, name: t.name, date: now, rounds: t.rounds, meId: 'me', players: t.players, results: resultsOf(t) });
}

/** La salle clôturée, vue par le joueur `playerId`, ou null. */
export function soireeFromSalle(snap, playerId, now = Date.now()) {
  if (!snap || snap.status !== 'done') return null;
  return build({ id: `salle:${snap.code}`, name: snap.name, date: now, rounds: snap.rounds, meId: playerId, players: snap.players || [], results: snap.results });
}

/** Les Légendes choisies à la main pour une affiche : { idJoueur: idLégende }. */
export function readLegendPicks(id, storage = globalThis.localStorage) {
  return read(LEGEND_PICKS_KEY, storage, {})[id] || {};
}

export function writeLegendPicks(id, picks, storage = globalThis.localStorage) {
  const all = { ...read(LEGEND_PICKS_KEY, storage, {}), [id]: picks };
  const keys = Object.keys(all);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX * 2))) delete all[k];
  try { storage?.setItem(LEGEND_PICKS_KEY, JSON.stringify(all)); } catch { /* ignore */ }
}
