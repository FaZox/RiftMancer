import { tx } from './i18n.js';
/**
 * Le Cercle (PLAN-jeux-pages.md § 4) : les personnes du Cercle sont les mêmes
 * que celles d'« Échanges et amis » (org.people), plus « moi » et les
 * adversaires nommés des matchs. Les sceaux reçus (fichier / QR) sont gardés
 * localement (rf_sceaux) et leurs matchs fusionnés (dédoublonnés) pour l'Elo.
 *
 * Pur : testé sous Node (tests/cercle.test.mjs).
 */

import { matchResult } from './matchStats.js';

import { mergeMatches } from './sceau.js';

export const ME_ID = 'me';

export const PLAYER_NAME_KEY = 'rb.playerName';

export const SCEAUX_KEY = 'rf_sceaux';

/** « Hugo  » → « hugo » (comparaison de noms insensible à la casse et aux accents). */
export function normName(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

/** Couleur stable d'un joueur (pas de champ color dans people). */
export function colorOf(p) {
  let h = 0;
  for (const ch of String(p?.id || p?.name || '?')) h = (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0;
  return `hsl(${h % 360} 65% 55%)`;
}

export function readPlayerName(storage = globalThis.localStorage) {
  try { return (storage?.getItem(PLAYER_NAME_KEY) || '').trim(); } catch { return ''; }
}

/** Moi : id fixe 'me', nom lu dans rb.playerName, avatar cyan. */
export function mePlayer(storage = globalThis.localStorage) {
  return { id: ME_ID, name: readPlayerName(storage) || tx('Toi'), col: '#16e0ff' };
}

/** Les sceaux reçus (localStorage) : [{ id, name, exportedAt, matches, decks, doubles, wishes, eloReset }]. */
export function readSceaux(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(SCEAUX_KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

export function writeSceaux(list, storage = globalThis.localStorage) {
  try { storage?.setItem(SCEAUX_KEY, JSON.stringify(list || [])); } catch { /* ignore */ }
}

/** Ajoute / remplace un sceau reçu (même id) ; retourne la nouvelle liste. */
export function upsertSceau(seal, storage = globalThis.localStorage) {
  const list = readSceaux(storage).filter(s => s.id !== seal.id);
  list.push(seal);
  writeSceaux(list, storage);
  return list;
}

/**
 * Les joueurs du Cercle : moi, les personnes d'« Échanges et amis », et un
 * « invité » par adversaire nommé rencontré dans les matchs.
 */
export function circlePlayers({ people = [], matches = [], playerName = null } = {}) {
  const map = new Map();
  const me = { id: ME_ID, name: playerName || tx('Toi'), col: '#16e0ff' };
  map.set(me.id, me);
  for (const p of people) {
    if (!p || p.deleted || !p.name) continue;
    map.set(p.id, { id: p.id, name: p.name, col: colorOf(p) });
  }
  for (const m of matches || []) {
    if (!m || m.deleted || !m.oppName) continue;
    if ([...map.values()].some(p => p.id !== ME_ID && normName(p.name) === normName(m.oppName))) continue;
    const id = `guest:${normName(m.oppName)}`;
    if (!map.has(id)) map.set(id, { id, name: m.oppName, col: colorOf({ id, name: m.oppName }) });
  }
  return [...map.values()];
}

/** id du joueur dont le nom correspond à `name` (moi exclu), ou null. */
export function oppIdOf(name, players) {
  const n = normName(name);
  const found = (players || []).find(p => p.id !== ME_ID && normName(p.name) === n);
  return found ? found.id : (name ? `guest:${n}` : null);
}

/**
 * Les matchs de l'app au format du Cercle : { id, date, me: 'me', opp, result }.
 * Seuls les duels 1v1 avec un adversaire nommé comptent.
 */
export function circleMatches(matches, players) {
  return (matches || [])
    .filter(m => m && !m.deleted && (!m.mode || m.mode === '1v1') && m.oppName)
    .map(m => ({
      id: m.id || null,
      date: m.date || m.createdAt || null,
      me: ME_ID,
      opp: oppIdOf(m.oppName, players),
      myLegendId: m.myLegendId || null,
      oppLegendId: m.oppLegendId || null,
      deckId: m.deckId || null,
      result: matchResult(m),
      eventName: m.eventName || null,
      round: m.round || null,
    }))
    .filter(m => m.opp);
}

/** Tous les matchs du Cercle : les miens + ceux des sceaux reçus, dédoublonnés. */
export function allCircleMatches(matches, seals, players) {
  return mergeMatches(circleMatches(matches, players), ...(seals || []).map(s => s.matches || []));
}

/** La remise à zéro de l'Elo la plus récente (la mienne ou celle d'un sceau). */
export function latestEloReset(resetAt, seals) {
  let at = resetAt || null;
  for (const s of seals || []) if (s?.eloReset?.at && (!at || s.eloReset.at > at)) at = s.eloReset.at;
  return at;
}
