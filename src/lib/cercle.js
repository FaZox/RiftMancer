// @ts-check
import { t } from './i18n.js';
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

const SHOW_ELO_KEY = 'rf_show_elo';

/** « Afficher mon Elo » : activé par défaut. */
export function readShowElo(storage = globalThis.localStorage) {
  try { return storage?.getItem(SHOW_ELO_KEY) !== '0'; } catch { return true; }
}

export function writeShowElo(show, storage = globalThis.localStorage) {
  try { storage?.setItem(SHOW_ELO_KEY, show ? '1' : '0'); } catch { /* ignore */ }
}

/** Moi : id fixe 'me', nom lu dans rb.playerName, avatar cyan. */
export function mePlayer(storage = globalThis.localStorage) {
  return { id: ME_ID, name: readPlayerName(storage) || t('cercle.toi'), col: '#16e0ff' };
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
export function circlePlayers({ people = [], matches = [], seals = [], playerName = null, myName = '', selfId = null } = {}) {
  const map = new Map();
  const me = { id: ME_ID, name: playerName || t('cercle.toi'), col: '#16e0ff' };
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
  // les propriétaires des sceaux et leurs adversaires
  for (const s of seals || []) {
    if (!s || (selfId && s.id === selfId)) continue;
    const names = [s.name, ...(s.matches || []).flatMap(m => [sideName(s, m, 'me'), sideName(s, m, 'opp')])];
    for (const name of names) {
      const n = normName(name);
      if (!n || n === normName(myName) || [...map.values()].some(p => p.id !== ME_ID && normName(p.name) === n)) continue;
      const id = `guest:${n}`;
      map.set(id, { id, name, col: colorOf({ id, name }) });
    }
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
      rounds: m.rounds || null,
    }))
    .filter(m => m.opp);
}

const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/**
 * Le nom d'un côté d'un match de sceau : « me » est le propriétaire du sceau,
 * les autres identifiants n'ont de sens que sur son appareil (on lit le nom).
 */
function sideName(seal, m, side) {
  const id = String(m?.[side] || '');
  if (id === ME_ID) return seal.name || null;
  const named = side === 'me' ? m.meName : m.oppName;
  if (named) return named;
  return id.startsWith('guest:') ? capitalize(id.slice(6)) : null; // sceau ancien
}

/** L'id d'ici d'un nom : moi, la personne ou l'invité du même nom. */
export function localIdOf(name, players, myName = '') {
  if (!name) return null;
  return myName && normName(name) === normName(myName) ? ME_ID : oppIdOf(name, players);
}

/** Les matchs d'un sceau traduits avec les identifiants de cet appareil. */
export function sealMatches(seal, players, myName = '') {
  return (seal?.matches || []).map(m => {
    const me = localIdOf(sideName(seal, m, 'me'), players, myName);
    const opp = localIdOf(sideName(seal, m, 'opp'), players, myName);
    return me && opp && me !== opp ? { ...m, me, opp } : null;
  }).filter(Boolean);
}

/** Tous les matchs du Cercle : les miens + ceux des sceaux reçus, dédoublonnés. */
export function allCircleMatches(matches, seals, players, { myName = '', selfId = null } = {}) {
  const others = (seals || []).filter(s => s && !(selfId && s.id === selfId));
  return mergeMatches(circleMatches(matches, players), ...others.map(s => sealMatches(s, players, myName)));
}

/** Les matchs à mettre dans mon sceau : ceux où je joue, avec les noms. */
export function exportMatches(all, byId, myName = '') {
  const nameOf = (id) => (id === ME_ID ? myName : byId.get(id)?.name) || null;
  return (all || []).filter(m => m.me === ME_ID || m.opp === ME_ID).map(m => ({ ...m, meName: nameOf(m.me), oppName: nameOf(m.opp) }));
}

/** La remise à zéro de l'Elo la plus récente (la mienne ou celle d'un sceau). */
export function latestEloReset(resetAt, seals) {
  let at = resetAt || null;
  for (const s of seals || []) if (s?.eloReset?.at && (!at || s.eloReset.at > at)) at = s.eloReset.at;
  return at;
}
