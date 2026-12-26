// @ts-check
import { t } from './i18n.js';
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
 *   - tickerMessages    le bandeau « Infos » : uniquement ce que l'app possède déjà
 */

import { computeStats, matchResult } from './matchStats.js';
import { validateDeck, frenchDate } from './deckRules.js';

export const TOURNAMENT_KEY = 'rf_next_tournament';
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
export function openingDeck({ decks, matches, pinnedId = null, legends = [], seed = '', now = Date.now() }) {
  const live = (decks || []).filter(d => !d.deleted);
  const pin = pinnedId ? String(pinnedId) : null;
  if (pin && pin !== 'random') {
    const d = live.find(x => x.id === pin);
    if (d) return { deck: d, legendId: d.legendId || null, source: 'pinned', clearPin: false };
    return { deck: null, legendId: null, source: 'gone', clearPin: true };
  }
  if (pin !== 'random' && live.length) {
    const d = deckOfTheMoment(live, matches, now);
    if (d) return { deck: d, legendId: d.legendId || null, source: 'moment', clearPin: false };
  }
  const L = (legends || []).filter(Boolean);
  if (!L.length) return { deck: null, legendId: null, source: 'random', clearPin: false };
  const legend = L[hashSeed(seed) % L.length];
  return { deck: null, legendId: legend.id || null, source: 'random', clearPin: false };
}

/** openingDeck + gestion de la clé : épinglé supprimé → on efface rf_seuil_deck et on retombe en 2/3. */
export function openingDeckSession({ decks, matches, legends = [], seed = '', storage = globalThis.localStorage } = /** @type {any} */ ({})) {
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

/** Rivalité la plus fréquente, son bilan et la Légende adverse la plus jouée. */
export function rivalry(matches = [], legendOf = id => id) {
  const rows = new Map();
  for (const match of matches) {
    if (!match || match.deleted || (match.mode && match.mode !== '1v1') || !match.oppName) continue;
    const key = String(match.oppName).trim().toLocaleLowerCase('fr');
    const row = rows.get(key) || { name: match.oppName, n: 0, win: 0, loss: 0, draw: 0, legends: new Map() };
    row.n++;
    const result = matchResult(match);
    if (result === 'win') row.win++; else if (result === 'loss') row.loss++; else row.draw++;
    if (match.oppLegendId) {
      const id = legendOf(match.oppLegendId);
      const item = row.legends.get(id) || { id, n: 0 };
      item.n++; row.legends.set(id, item);
    }
    rows.set(key, row);
  }
  const row = [...rows.values()].sort((a,b) => b.n-a.n || a.name.localeCompare(b.name,'fr'))[0] || null;
  if (row) row.legendId = [...row.legends.values()].sort((a,b)=>b.n-a.n)[0]?.id || null;
  return row;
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
export function readNextEvent(storage = globalThis.localStorage, style = 'amis') {
  try {
    const v = JSON.parse(storage?.getItem(style === 'compet' ? TOURNAMENT_KEY : NEXT_EVENT_KEY) || 'null');
    return v && typeof v === 'object' && v.dateIso ? v : null;
  } catch { return null; }
}

export function writeNextEvent(ev, storage = globalThis.localStorage, style = 'amis') {
  const key = style === 'compet' ? TOURNAMENT_KEY : NEXT_EVENT_KEY;
  try {
    if (ev && ev.dateIso) storage.setItem(key, JSON.stringify(ev));
    else storage.removeItem(key);
    return true;
  } catch { return false; }
}

/** « J-5 · Soirée #7 » pour la barre du haut (null sans soirée prévue). */
export function nextEventLabel(ev, now = Date.now()) {
  if (!ev?.dateIso) return null;
  const c = countdown(ev.dateIso, now);
  if (c.past) return null;
  const name = ev.name ? ` · ${ev.name}` : '';
  return t('matchs.j', { d: c.d, name });
}

/**
 * Messages du bandeau « Infos » (sans doublon) — étiquettes BANLIST / CONTENU / VERSION /
 * DECK / MATCH. Uniquement des sources déjà là (pas de réseau).
 */
export function tickerMessages({ ban = null, notices = null, version = null, decks = [], matches = [], news = [], now = Date.now() } = /** @type {any} */ ({})) {
  const out = [];
  // PLAN-actus.md § 6.9 : une banlist récente (≤ 14 j) remplace le texte BANLIST générique
  const banActu = (news || []).filter(n => (n.flags || []).includes('ban'))
    .filter(n => Number.isFinite(n.date) && now - n.date <= 14 * 864e5)
    .sort((a, b) => (b.date || 0) - (a.date || 0))[0];
  if (ban?.updatedAt) {
    out.push({ tag: t('matchs.banlist'), text: banActu ? String(banActu.title).slice(0, 90) : t('matchs.liste_des_cartes_bannies_a_jour', { date: frenchDate(ban.updatedAt) }) });
  }
  // Actus principales (level main, ≤ 14 j, une par thème, plus récentes d'abord, ≤ 3) après BANLIST
  const NEWS_TAG = { rules: () => t('matchs.regles'), comp: () => t('matchs.competitif'), next: () => t('matchs.sorties'), fr: () => t('matchs.fr') };
  const seenTheme = new Set();
  for (const n of (news || []).filter(n => n.level === 'main' && Number.isFinite(n.date) && now - n.date <= 14 * 864e5).sort((a, b) => (b.date || 0) - (a.date || 0))) {
    const th = n.theme || n.kind;
    if (!NEWS_TAG[th] || seenTheme.has(th) || (n.flags || []).includes('ban')) continue;
    seenTheme.add(th);
    if (seenTheme.size > 3) break;
    out.push({ tag: NEWS_TAG[th](), text: String(n.title || '').slice(0, 90) });
  }
  if (notices?.cartes?.added) {
    out.push({ tag: t('matchs.contenu'), text: t('matchs.nouvelle_carte_disponible', { n: notices.cartes.added }) });
  } else if (notices?.traductions?.count) {
    out.push({ tag: t('matchs.contenu'), text: t('matchs.traduction_disponible', { n: notices.traductions.count }) });
  }
  if (version) {
    out.push({ tag: t('matchs.version'), text: t('matchs.version_installee_nouveautes_dans', { v: version }) });
  }
  for (const d of (decks || []).filter(d => !d.deleted)) {
    const v = validateDeck(d, { date: undefined });
    if (v.ok || (d.legendId && !v.legend)) continue; // Légende introuvable = catalogue pas encore chargé : pas de fausse alerte
    const vars = { name: d.name || t('matchs.deck_2'), err: v.errors[0] || '' };
    out.push({ tag: t('matchs.deck'), text: v.bannedIds.size ? t('matchs.n_est_plus_legal', vars) : t('matchs.est_a_completer', vars) });
  }
  const last = [...(matches || [])].filter(m => !m.deleted).sort((a, b) => (b.date || b.createdAt || 0) - (a.date || a.createdAt || 0))[0];
  if (last) {
    const res = { win: t('matchs.victoire_2'), loss: t('matchs.defaite_2'), draw: t('matchs.nul_2') }[matchResult(last)] || '';
    const opp = last.oppName || last.oppLegendId || t('matchs.adversaire');
    out.push({ tag: t('matchs.match'), text: t('matchs.dernier_match_contre', { res, opp }) });
  }
  return out.filter((m, i) => out.findIndex(o => o.text === m.text) === i);
}

/** Latest identifiable archive, never inferred from an event name. */
export function latestEvening(soirees = [], matches = []) {
  const archive = soirees.find(s => s?.id && Array.isArray(s.players) && Array.isArray(s.results));
  if (archive) return { archive, match: null };
  const match = matches.filter(m => !m.deleted && m.eventName).sort((a,b) => (b.date || b.createdAt || 0) - (a.date || a.createdAt || 0))[0] || null;
  return { archive: null, match };
}
