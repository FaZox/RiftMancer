import { tx } from './i18n.js';
/**
 * QG de l'univers Jeux (PLAN-jeux-arene.md § 5.3) : logique pure, testée sous
 * Node (tests/arena.test.mjs). Aucune lecture de DOM ici hormis le storage
 * passé en paramètre.
 *
 *   - deckOfTheMoment   le deck le plus joué sur les 14 derniers jours, sinon le dernier modifié
 *   - form              les 10 derniers résultats ('w' | 'l' | 'd')
 *   - legendRecords     top Légendes jouées (taux de victoire), d'après computeStats
 *   - matchupRecords    top Légendes adverses rencontrées (bilan), d'après computeStats
 *   - countdown         compte à rebours vers une date
 *   - nextEvent         prochaine soirée, stockée localement (rf_next_event)
 *   - tickerMessages    le bandeau « EN DIRECT » : uniquement ce que l'app possède déjà
 */

import { computeStats, matchResult } from './matchStats.js';
import { validateDeck, frenchDate } from './deckRules.js';

export const NEXT_EVENT_KEY = 'rf_next_event';
export const MOMENT_WINDOW_MS = 14 * 864e5;

/** Deck affiché sur l'écran d'ouverture, choisi par l'utilisateur (PLAN-ouverture-seuil.md / PLAN-mobile-univers.md § 4). */
export const PINNED_DECK_KEY = 'rf_seuil_deck';

export function readPinnedDeck(storage = globalThis.localStorage) {
  try { return storage?.getItem(PINNED_DECK_KEY) || null; } catch { return null; }
}

export function writePinnedDeck(v, storage = globalThis.localStorage) {
  try {
    if (v) storage?.setItem(PINNED_DECK_KEY, String(v));
    else storage?.removeItem(PINNED_DECK_KEY);
  } catch { /* ignore */ }
}

/** Hash déterministe d'une seed (FNV-1a) : même seed → même « hasard ». */
const hashSeed = (s) => {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
};

/**
 * Le deck (ou la Légende) affiché à l'ouverture (PLAN-mobile-univers.md § 4.1) :
 *   1. deck épinglé (rf_seuil_deck) s'il existe encore → source 'pinned' ;
 *      s'il est supprimé → source 'gone' + clearPin (l'appelant efface la clé et retombe en 2/3) ;
 *   2. sinon, s'il y a des decks → deckOfTheMoment → 'moment' ;
 *   3. sinon (ou épinglé 'random') → une Légende au hasard parmi `legends` (références,
 *      pas les variantes), tirée avec `seed` → 'random'.
 * `legends` : cardData des références de Légendes. Retourne { deck, legendId, source, clearPin }.
 */
export function openingDeck({ decks, matches, pinnedId = null, legends = [], seed = '' }) {
  const live = (decks || []).filter(d => !d.deleted);
  const pin = pinnedId ? String(pinnedId) : null;
  if (pin && pin !== 'random') {
    const d = live.find(x => x.id === pin);
    if (d) return { deck: d, legendId: d.legendId || null, source: 'pinned', clearPin: false };
    return { deck: null, legendId: null, source: 'gone', clearPin: true };
  }
  if (pin !== 'random' && live.length) {
    const d = deckOfTheMoment(live, matches);
    if (d) return { deck: d, legendId: d.legendId || null, source: 'moment', clearPin: false };
  }
  const L = (legends || []).filter(Boolean);
  if (!L.length) return { deck: null, legendId: null, source: 'random', clearPin: false };
  const legend = L[hashSeed(seed) % L.length];
  return { deck: null, legendId: legend.id || null, source: 'random', clearPin: false };
}

/** openingDeck + gestion de la clé : épinglé supprimé → on efface rf_seuil_deck et on retombe en 2/3. */
export function openingDeckSession({ decks, matches, legends = [], seed = '', storage = globalThis.localStorage } = {}) {
  let r = openingDeck({ decks, matches, pinnedId: readPinnedDeck(storage), legends, seed });
  if (r.clearPin) {
    writePinnedDeck(null, storage);
    r = openingDeck({ decks, matches, pinnedId: null, legends, seed });
  }
  return r;
}

/** Le deck du moment : le plus joué sur la fenêtre (égalité → le match le plus récent), sinon le dernier deck modifié. */
export function deckOfTheMoment(decks, matches, now = Date.now(), windowMs = MOMENT_WINDOW_MS) {
  const live = (decks || []).filter(d => !d.deleted);
  if (!live.length) return null;
  const byId = new Map(live.map(d => [d.id, d]));
  const recent = (matches || [])
    .filter(m => !m.deleted && m.deckId && byId.has(m.deckId) && now - (m.date || m.createdAt || 0) <= windowMs)
    .sort((a, b) => (b.date || b.createdAt || 0) - (a.date || a.createdAt || 0));
  if (recent.length) {
    const count = new Map();
    for (const m of recent) count.set(m.deckId, (count.get(m.deckId) || 0) + 1);
    let best = null;
    let bestN = 0;
    for (const [id, n] of count) {
      // égalité : le deck du match le plus récent gagne (recent est trié du plus récent au plus vieux)
      if (n > bestN || (n === bestN && best && recent.findIndex(m => m.deckId === id) < recent.findIndex(m => m.deckId === best))) {
        best = id;
        bestN = n;
      }
    }
    if (best) return byId.get(best);
  }
  return [...live].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0] || null;
}

/** Les n derniers résultats, du plus récent au plus vieux : 'w' | 'l' | 'd'. */
export function form(matches, n = 10) {
  const map = { win: 'w', loss: 'l', draw: 'd' };
  return [...(matches || [])]
    .filter(m => !m.deleted)
    .sort((a, b) => (b.date || b.createdAt || 0) - (a.date || a.createdAt || 0))
    .slice(0, n)
    .map(m => map[matchResult(m)] || 'd');
}

/** Top n Légendes jouées (nombre de parties décroissant) : [{ key, n, win, loss, draw, winrate, small }]. */
export function legendRecords(matches, legendOf = (id) => id, n = 5) {
  return computeStats(matches || [], { legendOf }).byLegend.slice(0, n);
}

/** Top n Légendes adverses rencontrées (nombre de parties décroissant). */
export function matchupRecords(matches, legendOf = (id) => id, n = 5) {
  return computeStats(matches || [], { legendOf }).byOpponent.slice(0, n);
}

/** Compte à rebours vers `dateIso` : { d, h, m, s, past }. */
export function countdown(dateIso, now = Date.now()) {
  const t = new Date(dateIso).getTime();
  const diff = Number.isFinite(t) ? t - now : 0;
  const past = diff <= 0;
  const s = Math.max(0, Math.floor(Math.abs(diff) / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60, past };
}

/** La prochaine soirée enregistrée : { name, dateIso, place, format } ou null. Stockage local uniquement (pas de synchro dans ce lot). */
export function readNextEvent(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(NEXT_EVENT_KEY) || 'null');
    return v && typeof v === 'object' && v.dateIso ? v : null;
  } catch { return null; }
}

export function writeNextEvent(ev, storage = globalThis.localStorage) {
  try {
    if (ev && ev.dateIso) storage?.setItem(NEXT_EVENT_KEY, JSON.stringify(ev));
    else storage?.removeItem(NEXT_EVENT_KEY);
  } catch { /* stockage indisponible */ }
}

/** « J-5 · Soirée #7 » pour la barre du haut (null sans soirée prévue). */
export function nextEventLabel(ev, now = Date.now()) {
  if (!ev?.dateIso) return null;
  const c = countdown(ev.dateIso, now);
  if (c.past) return null;
  const name = ev.name ? ` · ${ev.name}` : '';
  return tx('J-{d}{name}', { d: c.d, name });
}

/**
 * Messages du bandeau « EN DIRECT » — étiquettes BANLIST / CONTENU / VERSION /
 * DECK / MATCH. Uniquement des sources déjà là (pas de réseau).
 */
export function tickerMessages({ ban = null, notices = null, version = null, decks = [], matches = [], news = [], now = Date.now() } = {}) {
  const out = [];
  // PLAN-actus.md § 6.9 : une banlist récente (≤ 14 j) remplace le texte BANLIST générique
  const banActu = (news || []).filter(n => (n.flags || []).includes('ban'))
    .filter(n => Number.isFinite(n.date) && now - n.date <= 14 * 864e5)
    .sort((a, b) => (b.date || 0) - (a.date || 0))[0];
  if (ban?.updatedAt) {
    out.push({ tag: tx('BANLIST'), text: banActu ? String(banActu.title).slice(0, 90) : tx('Liste des cartes bannies à jour du {date}', { date: frenchDate(ban.updatedAt) }) });
  }
  // Actus principales (level main, ≤ 14 j, une par thème, plus récentes d'abord, ≤ 3) après BANLIST
  const NEWS_TAG = { rules: () => tx('RÈGLES'), comp: () => tx('COMPÉTITIF'), next: () => tx('SORTIES'), fr: () => tx('FR') };
  const seenTheme = new Set();
  for (const n of (news || []).filter(n => n.level === 'main' && Number.isFinite(n.date) && now - n.date <= 14 * 864e5).sort((a, b) => (b.date || 0) - (a.date || 0))) {
    const th = n.theme || n.kind;
    if (!NEWS_TAG[th] || seenTheme.has(th) || (n.flags || []).includes('ban')) continue;
    seenTheme.add(th);
    if (seenTheme.size > 3) break;
    out.push({ tag: NEWS_TAG[th](), text: String(n.title || '').slice(0, 90) });
  }
  if (notices?.cartes?.added) {
    out.push({ tag: tx('CONTENU'), text: tx('{n} nouvelle{v1} carte{v1} disponible{v1}', { n: notices.cartes.added, v1: notices.cartes.added > 1 ? 's' : '' }) });
  } else if (notices?.traductions?.count) {
    out.push({ tag: tx('CONTENU'), text: tx('{n} traduction{v1} disponible{v1}', { n: notices.traductions.count, v1: notices.traductions.count > 1 ? 's' : '' }) });
  }
  if (version) {
    out.push({ tag: tx('VERSION'), text: tx('Version {v} installée — nouveautés dans Réglages', { v: version }) });
  }
  for (const d of (decks || []).filter(d => !d.deleted)) {
    const v = validateDeck(d, { date: undefined });
    if (!v.ok) out.push({ tag: tx('DECK'), text: tx('« {name} » n’est plus légal : {err}', { name: d.name || tx('Deck'), err: v.errors[0] || '' }) });
  }
  const last = [...(matches || [])].filter(m => !m.deleted).sort((a, b) => (b.date || b.createdAt || 0) - (a.date || a.createdAt || 0))[0];
  if (last) {
    const res = { win: tx('victoire'), loss: tx('défaite'), draw: tx('nul') }[matchResult(last)] || '';
    const opp = last.oppName || last.oppLegendId || tx('adversaire');
    out.push({ tag: tx('MATCH'), text: tx('Dernier match : {res} contre {opp}', { res, opp }) });
  }
  return out;
}
