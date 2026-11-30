import { tx, locale } from './i18n.js';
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
