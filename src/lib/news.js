import { tx, locale } from './i18n.js';
import { groupKey } from './cardsBrowser.js';
import { getMatcher } from './cardMatcher.js';
/**
 * Actus (PLAN-jeux-pages.md § 6) : fusion des nouvelles lues en ligne en
 * lecture seule (banlist, contenu) et des nouvelles locales (prochaine soirée,
 * sceaux reçus), avec les pastilles « te concerne » (deck touché par la
 * banlist, cartes possédées / souhaitées).
 *
 * Pur : testé sous Node (tests/news.test.mjs).
 */

export const NEWS_KINDS = ['tout', 'ban', 'spo', 'res', 'off', 'cer'];

export const KIND_STYLE = {
  ban: { col: '#ff8a80', tag: () => tx('Banlist') },
  spo: { col: '#b48cff', tag: () => tx('Spoilers') },
  res: { col: '#e8834a', tag: () => tx('Tournois') },
  off: { col: '#e8c973', tag: () => tx('Officiel') },
  cer: { col: '#7fd6a4', tag: () => tx('Cercle') },
};

/** « il y a 2 jours » / « aujourd’hui » / « 12 nov. » */
export function relativeDate(ts, now = Date.now()) {
  if (!Number.isFinite(ts)) return '';
  const d = Math.floor((now - ts) / 864e5);
  if (d <= 0) return tx('aujourd’hui');
  if (d === 1) return tx('hier');
  if (d < 7) return tx('il y a {n} jours', { n: d });
  return new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}

const idLike = (s) => typeof s === 'string' && /^[a-z0-9]{2,5}-[a-z0-9*]/i.test(s);

/**
 * Les éléments d'actualité.
 * @param ban      getBanlist() — { updatedAt, formats: { standard: { banned: [...] } } }
 * @param notices  useContentNotices() — { cartes: { added, count }, traductions: { count } }
 * @param event    readNextEvent() — prochaine soirée { name, dateIso, place, format }
 * @param seals    sceaux reçus récemment — [{ name, exportedAt }]
 * @param decks    decks de l'utilisateur (pour les pastilles « te concerne »)
 */
export function buildNews({ ban = null, notices = null, event = null, seals = [], decks = [], now = Date.now() } = {}) {
  const items = [];
  if (ban?.updatedAt) {
    const banned = ban.formats?.standard?.banned || [];
    const cardIds = banned.map(e => (typeof e === 'string' ? e : (Array.isArray(e?.ids) && e.ids.length ? e.ids : e?.name))).flat().filter(idLike);
    const touched = (decks || []).filter(d => !d.deleted && (d.cards || []).some(c => cardIds.includes(c.cardId)));
    const ts = /^\d{4}-\d{2}-\d{2}/.test(ban.updatedAt) ? Date.parse(`${ban.updatedAt}T12:00:00`) : now;
    items.push({
      id: `ban-${ban.updatedAt}`,
      kind: 'ban',
      title: tx('Mise à jour de la liste des cartes interdites'),
      text: tx('La banlist a été mise à jour le {date} : {n} entrée(s) en Standard.', { date: ban.updatedAt, n: banned.length }),
      date: Number.isFinite(ts) ? ts : now,
      cards: cardIds.slice(0, 8),
      concerns: touched.length ? [tx('Touche {n} de tes decks', { n: touched.length })] : [],
      url: ban.sources?.[0]?.url || null,
    });
  }
  if (notices?.cartes?.added) {
    items.push({
      id: `cartes-${notices.cartes.count}-${notices.cartes.added}`,
      kind: 'off',
      title: tx('{n} nouvelles cartes disponibles', { n: notices.cartes.added }),
      text: tx('Le catalogue a été mis à jour : {n} carte(s) ajoutée(s).', { n: notices.cartes.added }),
      date: now,
      cards: [],
      concerns: [tx('Catalogue à jour')],
    });
  } else if (notices?.traductions?.count) {
    items.push({
      id: `trad-${notices.traductions.count}`,
      kind: 'off',
      title: tx('{n} traductions françaises disponibles', { n: notices.traductions.count }),
      text: tx('Les textes officiels en français ont été complétés.'),
      date: now,
      cards: [],
      concerns: [],
    });
  }
  if (event?.dateIso) {
    const ts = new Date(event.dateIso).getTime();
    items.push({
      id: `event-${event.dateIso}`,
      kind: 'cer',
      title: event.name || tx('Prochaine soirée'),
      text: `${new Date(event.dateIso).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })} · ${event.place || ''}${event.format ? ` · ${event.format}` : ''}`.trim(),
      date: Number.isFinite(ts) ? ts : now,
      cards: [],
      concerns: [],
    });
  }
  for (const s of seals || []) {
    if (!s?.exportedAt) continue;
    items.push({
      id: `sceau-${s.id || s.name}-${s.exportedAt}`,
      kind: 'cer',
      title: tx('{name} a partagé un sceau', { name: s.name || tx('Un ami') }),
      text: tx('Ses résultats, decks publics, doubles et souhaits ont été reçus.'),
      date: s.exportedAt,
      cards: [],
      concerns: [tx('Elo et rivalités mis à jour')],
    });
  }
  return items;
}

/** Dédoublonne (par id) et trie par date décroissante. */
export function mergeNews(...lists) {
  const byId = new Map();
  for (const list of lists) for (const it of list || []) if (it?.id && !byId.has(it.id)) byId.set(it.id, it);
  return [...byId.values()].sort((a, b) => (b.date || 0) - (a.date || 0));
}

/** Filtre d'onglets de la maquette : « tout » + kinds présents. */
export function filterNews(items, kind) {
  return kind === 'tout' ? items : (items || []).filter(it => it.kind === kind);
}

// ─── PLAN-actus.md : thèmes, « Pour toi », banlist « te concerne », nouvelles cartes installées ──

export const NEWS_THEMES = ['tout', 'rules', 'comp', 'next', 'fr'];

export const THEME_STYLE = {
  rules: { col: '#ff8a80', tag: () => tx('Règles & banlist') },
  comp: { col: '#e8834a', tag: () => tx('Compétitif') },
  next: { col: '#b48cff', tag: () => tx('Prochaines sorties') },
  fr: { col: '#7fd6a4', tag: () => tx('Articles FR') },
  tour: { col: '#e8c973', tag: () => tx('Tournoi') },
};

export const THEME_TABS = [
  ['tout', () => tx('Tout')],
  ['rules', () => tx('Règles & banlist')],
  ['comp', () => tx('Compétitif')],
  ['next', () => tx('Prochaines sorties')],
  ['fr', () => tx('Articles FR')],
];

/**
 * Decks touchés par la banlist en vigueur (Standard UNIQUEMENT, décision Q1),
 * comparés par oracle : toutes les impressions d'une carte bannie comptent.
 * → [{ deckId, name, cards: [cardId] }]
 */
export function decksHitByBan(ban, decks, getCard = (id) => getMatcher().getCardData(id)) {
  const banned = ban?.formats?.standard?.banned || [];
  const bannedOracles = new Set();
  for (const e of banned) {
    const ids = typeof e === 'string' ? [e] : (Array.isArray(e?.ids) && e.ids.length ? e.ids : []);
    for (const id of ids) {
      if (!idLike(id)) continue;
      const c = getCard(id);
      bannedOracles.add(c ? groupKey(c) : `i:${id}`);
    }
  }
  if (!bannedOracles.size) return [];
  const out = [];
  for (const d of decks || []) {
    if (d.deleted) continue;
    const hit = [];
    for (const c of d.cards || []) {
      const card = getCard(c.cardId);
      if (card && bannedOracles.has(groupKey(card))) hit.push(c.cardId);
    }
    if (hit.length) out.push({ deckId: d.id, name: d.name || tx('Deck'), cards: hit });
  }
  return out;
}

/** Clé localStorage : dernières installations de cartes du catalogue (PLAN-actus.md § 7.2). */
export const NEW_CARDS_KEY = 'rf_new_cards';

/** Enregistre une installation de cartes : [{ at, ids }] (3 dernières gardées). */
export function writeNewCards(ids, now = Date.now(), storage = globalThis.localStorage) {
  try {
    const list = readNewCards(storage);
    list.push({ at: now, ids: (ids || []).filter(idLike) });
    storage?.setItem(NEW_CARDS_KEY, JSON.stringify(list.slice(-3)));
  } catch { /* ignore */ }
}

/** Installations enregistrées : [{ at, ids }] (les 3 dernières). */
export function readNewCards(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(NEW_CARDS_KEY) || '[]');
    return Array.isArray(v) ? v.filter(x => x && Number.isFinite(x.at) && Array.isArray(x.ids)) : [];
  } catch { return []; }
}

/** Cartes installées récemment (≤ 14 j) : [{ at, ids }] → ids aplatis. */
export function recentNewCardIds(now = Date.now(), storage = globalThis.localStorage) {
  return readNewCards(storage)
    .filter(x => now - x.at <= 14 * 864e5)
    .flatMap(x => x.ids);
}

/**
 * Bandeau « Pour toi » (PLAN-actus.md § 6.3) : ≤ 3 alertes, priorité
 * banlist > carte souhaitée > soirée > règles. `max` = 3 (PC) / 2 (téléphone).
 * → [{ ic, cls, title, sub, go }]
 */
export function pourToi({ ban = null, decks = [], newCards = [], wishlist = null, event = null, now = Date.now(), max = 3 } = {}) {
  const out = [];
  const hit = decksHitByBan(ban, decks);
  if (ban?.updatedAt && hit.length) {
    out.push({
      ic: '⚠', cls: '',
      title: tx('Banlist {set} : {n} de tes decks touchés', { set: ban.set || 'Radiance', n: hit.length }),
      sub: hit.map(h => `« ${h.name} »`).join(' et ') + ` · ${hit.reduce((s, h) => s + h.cards.length, 0)} carte${hit.reduce((s, h) => s + h.cards.length, 0) > 1 ? 's' : ''}`,
      go: tx('Voir'),
      kind: 'ban',
    });
  }
  const wished = new Set();
  for (const id of newCards) {
    if (wishlist?.byCard?.[id]) wished.add(id);
    else {
      const c = getMatcher().getCardData(id);
      if (c && wishlist?.byCard && Object.keys(wishlist.byCard).some(k => { const w = getMatcher().getCardData(k); return w && c && groupKey(w) === groupKey(c); })) wished.add(id);
    }
  }
  // Alerte seulement si une nouvelle carte est dans les Souhaits (§ 6.3) ; sinon la carte discrète du fil suffit
  if (wished.size) {
    const first = [...wished][0];
    out.push({
      ic: '♥', cls: 'cy',
      title: tx('{n} nouvelles cartes au catalogue — {k} dans tes Souhaits', { n: newCards.length, k: wished.size }),
      sub: `${getMatcher().getCardData(first)?.name || first} · ${tx('ajoutée récemment')}`,
      go: tx('Ouvrir'),
      kind: 'cards',
      cardId: first,
    });
  }
  if (event?.dateIso) {
    const ts = new Date(event.dateIso).getTime();
    if (Number.isFinite(ts) && ts - now <= 7 * 864e5 && ts >= now - 864e5) {
      out.push({
        ic: '◆', cls: 'ok',
        title: tx('Soirée du Cercle {jour}', { jour: new Date(event.dateIso).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'short' }) }),
        sub: [event.place, event.format].filter(Boolean).join(' · '),
        go: tx('QG'),
        kind: 'event',
      });
    }
  }
  return out.slice(0, max);
}

/** L'item ban le plus récent à épingler (même au-delà de 60 j), ou null. */
export function pinnedBan(items) {
  const bans = (items || []).filter(i => (i.flags || []).includes('ban'));
  if (!bans.length) return null;
  return [...bans].sort((a, b) => (b.date || 0) - (a.date || 0))[0];
}

/** Filtre d'onglets par thème (maquette 01 « Fil »). */
export function filterByTheme(items, theme) {
  return theme === 'tout' ? (items || []) : (items || []).filter(it => it.theme === theme || it.kind === theme);
}
