// @ts-check
import { t } from './i18n.js';
/**
 * Le sceau du Cercle (PLAN-jeux-pages.md § 4) : un petit fichier versionné
 * (extension .rmsceau) qu'on s'échange à la soirée ou par message — par
 * fichier, ou par QR quand le contenu tient dans un code. Il transporte les
 * résultats (pour l'Elo), les decks publics, les doubles et les souhaits.
 * Dérivé du format des listes d'amis (friendLists.js). Rien n'est jamais envoyé
 * par l'app : l'échange se fait par fichier ou QR scanné.
 *
 * Pur : testé sous Node (tests/sceau.test.mjs).
 */

export const SCEAU_FORMAT = 'riftmancer-sceau';

export const SCEAU_VERSION = 1;

export const SCEAU_EXT = '.rmsceau';

const MAX_MATCHES = 5000;

const fail = (msg) => { throw new Error(msg); };

/**
 * Le contenu du sceau.
 * matches : [{ id?, date, me, opp, myLegendId?, oppLegendId?, result, games? }]
 * decks publics : [{ id?, name, legendId?, cards: [{ cardId, zone, quantity }] }]
 */
export function buildSceau({ id, name, matches = [], decks = [], doubles = [], wishes = [], eloReset = null, badges = null, hideElo = false, now = Date.now() }) {
  const cleanMatches = (matches || [])
    .filter(m => m && !m.deleted && m.me && m.opp)
    .slice(0, MAX_MATCHES)
    .map(m => ({
      id: m.id || null,
      date: m.date || m.createdAt || null,
      me: String(m.me),
      opp: String(m.opp),
      myLegendId: m.myLegendId || null,
      oppLegendId: m.oppLegendId || null,
      result: m.result || null,
      games: Array.isArray(m.games) ? m.games.map(g => ({ result: g.result, myScore: g.myScore ?? null, oppScore: g.oppScore ?? null })) : [],
      ...extras(m),
    }));
  const cleanDecks = (decks || [])
    .filter(d => d && !d.deleted)
    .map(d => ({
      id: d.id || null,
      name: String(d.name || '').slice(0, 60),
      legendId: d.legendId || null,
      cards: (d.cards || []).filter(c => c && c.cardId && c.quantity > 0).map(c => ({ cardId: c.cardId, zone: c.zone || 'main', quantity: Math.min(99, c.quantity | 0) })),
    }));
  const entries = (l) => (l || []).filter(e => e && typeof e.cardId === 'string' && (e.quantity | 0) >= 1)
    .map(e => ({ cardId: e.cardId, quantity: Math.min(99, e.quantity | 0) }));
  return {
    format: SCEAU_FORMAT,
    version: SCEAU_VERSION,
    id: String(id || ''),
    name: (name || '').trim().slice(0, 40),
    exportedAt: now,
    matches: cleanMatches,
    decks: cleanDecks,
    doubles: entries(doubles),
    wishes: entries(wishes),
    eloReset: eloReset?.at ? { at: eloReset.at } : null,
    badges: cleanBadges(badges),
    hideElo: Boolean(hideElo),
  };
}

/** Champs facultatifs d'un match : les noms (pour le reconnaître ailleurs) et le tournoi. */
function extras(m) {
  const out = {};
  for (const k of ['meName', 'oppName', 'eventName']) if (typeof m[k] === 'string' && m[k].trim()) out[k] = m[k].trim().slice(0, 60);
  for (const k of ['round', 'rounds']) if (Number.isInteger(m[k]) && m[k] > 0 && m[k] < 100) out[k] = m[k];
  return out;
}

/** Badges gagnés : { 'AAAA-MM': [id] } (les 24 saisons les plus récentes). */
function cleanBadges(b) {
  const out = {};
  if (!b || typeof b !== 'object') return out;
  for (const season of Object.keys(b).filter(k => /^\d{4}-\d{2}$/.test(k)).sort().slice(-24)) {
    const ids = Array.isArray(b[season]) ? [...new Set(b[season].filter(i => typeof i === 'string' && /^[a-z]{2,20}$/.test(i)))].slice(0, 20) : [];
    if (ids.length) out[season] = ids;
  }
  return out;
}

/** « sceau-hugo-2026-11-29.rmsceau » */
export function sceauFileName(name, now = Date.now()) {
  const slug = (name || 'moi').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'moi';
  return `sceau-${slug}-${new Date(now).toISOString().slice(0, 10)}${SCEAU_EXT}`;
}

/** Un fichier sceau → son contenu ; lève un message en français sinon. */
export function parseSceau(text) {
  let o;
  try { o = JSON.parse(text); } catch { fail(t('cercle.ce_fichier_n_est_pas_un')); }
  if (o?.format !== SCEAU_FORMAT) fail(t('cercle.ce_fichier_n_est_pas_un'));
  if (!(o.version >= 1)) fail(t('cercle.version_de_sceau_inconnue'));
  if (o.version > SCEAU_VERSION) fail(t('cercle.ce_sceau_vient_d_une_version'));
  const matches = Array.isArray(o.matches) ? o.matches.slice(0, MAX_MATCHES).filter(m => m && m.me && m.opp).map(m => ({
    id: typeof m.id === 'string' ? m.id : null,
    date: Number.isFinite(m.date) ? m.date : null,
    me: String(m.me),
    opp: String(m.opp),
    myLegendId: typeof m.myLegendId === 'string' ? m.myLegendId : null,
    oppLegendId: typeof m.oppLegendId === 'string' ? m.oppLegendId : null,
    result: m.result === 'win' || m.result === 'loss' || m.result === 'draw' ? m.result : null,
    ...extras(m),
    games: Array.isArray(m.games) ? m.games.filter(g => g && (g.result === 'win' || g.result === 'loss' || g.result === 'draw')).map(g => ({ result: g.result, myScore: Number.isFinite(g.myScore) ? g.myScore : null, oppScore: Number.isFinite(g.oppScore) ? g.oppScore : null })) : [],
  })) : [];
  const cards = (l) => Array.isArray(l) ? l.filter(e => e && typeof e.cardId === 'string' && e.cardId && Number.isFinite(e.quantity) && e.quantity >= 1).map(e => ({ cardId: e.cardId, quantity: Math.min(99, Math.floor(e.quantity)) })) : [];
  const decks = Array.isArray(o.decks) ? o.decks.filter(d => d && typeof d.name === 'string').map(d => ({
    id: typeof d.id === 'string' ? d.id : null,
    name: d.name.slice(0, 60),
    legendId: typeof d.legendId === 'string' ? d.legendId : null,
    cards: cards(d.cards).map(c => ({ ...c, zone: ['main', 'rune', 'battlefield', 'side'].includes(d.cards?.find?.(x => x?.cardId === c.cardId)?.zone) ? d.cards.find(x => x?.cardId === c.cardId).zone : 'main' })),
  })) : [];
  return {
    id: typeof o.id === 'string' ? o.id.slice(0, 40) : '',
    name: typeof o.name === 'string' ? o.name.trim().slice(0, 40) : '',
    exportedAt: Number.isFinite(o.exportedAt) ? o.exportedAt : null,
    matches,
    decks,
    doubles: cards(o.doubles),
    wishes: cards(o.wishes),
    eloReset: o.eloReset && Number.isFinite(o.eloReset.at) ? { at: o.eloReset.at } : null,
    badges: cleanBadges(o.badges),
    hideElo: o.hideElo === true,
  };
}

/**
 * Clé de dédoublonnage d'un match vu par les deux joueurs : même jour, mêmes
 * joueurs (dans un sens ou l'autre), même vainqueur (ou nul). Le résultat est
 * pris du point de vue de `me`, donc inversé chez l'adversaire.
 */
export function matchDedupKey(m) {
  const day = new Date(m.date || 0).toISOString().slice(0, 10);
  const pair = [m.me, m.opp].sort().join('>');
  const outcome = m.result === 'draw' ? 'nul' : m.result === 'loss' ? m.opp : m.me;
  return `j:${day}|${pair}|${outcome}`;
}

/**
 * Fusion de plusieurs listes de matchs (les miens + ceux des sceaux), triés par date.
 * Deux matchs d'une même liste sont toujours deux parties différentes (trois revanches
 * le même soir comptent trois fois) ; un doublon n'existe qu'entre deux listes.
 */
export function mergeMatches(...lists) {
  const kept = new Map(); // clé → matchs gardés
  const ids = new Set();
  for (const list of lists) {
    const used = new Map(); // clé → matchs déjà gardés que cette liste a reconnus
    const own = new Set();
    for (const m of list || []) {
      if (!m || m.deleted || (m.id && own.has(m.id))) continue;
      if (m.id) own.add(m.id);
      const k = matchDedupKey(m);
      const rows = kept.get(k) || [];
      const n = used.get(k) || 0;
      if (n < rows.length || (m.id && ids.has(m.id))) { used.set(k, n + 1); continue; }
      rows.push(m);
      kept.set(k, rows);
      used.set(k, n + 1);
      if (m.id) ids.add(m.id);
    }
  }
  return [...kept.values()].flat().sort((a, b) => (a.date || 0) - (b.date || 0));
}
