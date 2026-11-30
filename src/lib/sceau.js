import { tx } from './i18n.js';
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
export function buildSceau({ id, name, matches = [], decks = [], doubles = [], wishes = [], eloReset = null, now = Date.now() }) {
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
  };
}

/** « sceau-hugo-2026-11-29.rmsceau » */
export function sceauFileName(name, now = Date.now()) {
  const slug = (name || 'moi').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'moi';
  return `sceau-${slug}-${new Date(now).toISOString().slice(0, 10)}${SCEAU_EXT}`;
}

/** Un fichier sceau → son contenu ; lève un message en français sinon. */
export function parseSceau(text) {
  let o;
  try { o = JSON.parse(text); } catch { fail(tx('Ce fichier n’est pas un sceau RiftMancer.')); }
  if (o?.format !== SCEAU_FORMAT) fail(tx('Ce fichier n’est pas un sceau RiftMancer.'));
  if (!(o.version >= 1)) fail(tx('Version de sceau inconnue.'));
  if (o.version > SCEAU_VERSION) fail(tx('Ce sceau vient d’une version plus récente de l’appli : mettez l’appli à jour.'));
  const matches = Array.isArray(o.matches) ? o.matches.slice(0, MAX_MATCHES).filter(m => m && m.me && m.opp).map(m => ({
    id: typeof m.id === 'string' ? m.id : null,
    date: Number.isFinite(m.date) ? m.date : null,
    me: String(m.me),
    opp: String(m.opp),
    myLegendId: typeof m.myLegendId === 'string' ? m.myLegendId : null,
    oppLegendId: typeof m.oppLegendId === 'string' ? m.oppLegendId : null,
    result: m.result === 'win' || m.result === 'loss' || m.result === 'draw' ? m.result : null,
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
  };
}

/**
 * Clé de dédoublonnage d'un match vu par les deux joueurs : même jour, mêmes
 * joueurs (dans un sens ou l'autre), même issue (décisif / nul — le résultat
 * est pris du point de vue de `me`, donc inversé chez l'adversaire).
 */
export function matchDedupKey(m) {
  const day = new Date(m.date || 0).toISOString().slice(0, 10);
  const pair = [m.me, m.opp].sort().join('>');
  const outcome = m.result === 'draw' ? 'd' : 'w';
  return `j:${day}|${pair}|${outcome}`;
}

/** Fusion de plusieurs listes de matchs (les miens + ceux des sceaux) sans doublon, triés par date. */
export function mergeMatches(...lists) {
  const byKey = new Map();
  for (const list of lists) {
    for (const m of list || []) {
      if (!m || m.deleted) continue;
      const k = matchDedupKey(m);
      if (!byKey.has(k)) byKey.set(k, m);
    }
  }
  return [...byKey.values()].sort((a, b) => (a.date || 0) - (b.date || 0));
}
