// @ts-check
/**
 * Pure logic of the « Valeur · Vitrine des cotes » page (PC and phone): the six
 * « Afficher » choices, the accent-free search, the sorts, the counts shown next
 * to each choice and the footer summary of the selection. Tested under Node
 * (tests/valueView.test.mjs).
 *
 * A row is one line of valueData().all: { key, cardData, foil, promo, v, n,
 * unit, estimated, ch, paid, paidN, gain }.
 */

import { t } from './i18n.js';

/** The six « Afficher » choices (one active at a time). */
export const VALUE_FILTERS = [
  { id: 'all', label: t('valeur.toutes_mes_cartes'), match: () => true },
  { id: 'up', label: t('valeur.en_hausse_7_j'), match: (r) => r.ch > 2 },
  { id: 'down', label: t('valeur.en_baisse_7_j'), match: (r) => r.ch < -2 },
  { id: 'paid', label: t('valeur.avec_prix_paye'), match: (r) => r.paid != null },
  { id: 'foil', label: t('valeur.foils'), match: (r) => r.foil === true },
  { id: 'none', label: t('valeur.sans_prix'), match: (r) => r.unit == null },
];

export const matchShow = (row, id) => (VALUE_FILTERS.find(f => f.id === id) || VALUE_FILTERS[0]).match(row);

/** The sorts of the results bar. */
export const VALUE_SORTS = [
  { id: 'v', label: t('valeur.valeur_totale') },
  { id: 'unit', label: t('valeur.prix_unitaire') },
  { id: 'ch', label: t('valeur.variation_7_j') },
  { id: 'gain', label: t('valeur.plus_value') },
  { id: 'name', label: t('cartes.nom') },
  { id: 'num', label: t('cartes.extension_et_numero') },
];

/** Accent-free, lower-case text (search and name sort). */
export const normText = (s) => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const defaultNameOf = (r) => r.cardData?.name || '';

/**
 * The full filter: one « Afficher » choice, the set and rarity toggles, and the
 * search on the full name (FR and EN) and the collector number, without accents.
 */
export function filterValueRows(rows, { show = 'all', sets = [], rarities = [], query = '', nameOf = defaultNameOf } = {}) {
  const q = normText(query).trim();
  const setSel = sets?.length ? new Set(sets) : null;
  const rarSel = rarities?.length ? new Set(rarities) : null;
  return (rows || []).filter((r) => {
    if (!matchShow(r, show)) return false;
    const c = r.cardData || {};
    if (setSel && !setSel.has(c.set)) return false;
    if (rarSel && !rarSel.has(c.rarity)) return false;
    if (q) {
      const num = String(c.collectorNumber ?? '').replace('/', ' ');
      const hay = `${normText(nameOf(r))} ${normText(c.nameEn)} ${normText(c.name)} ${normText(c.setName)} ${normText(c.set)} ${normText(num)}`;
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

const sortVal = (r, id, nameOf) => {
  switch (id) {
    case 'unit': return r.unit ?? null;
    case 'ch': return r.ch ?? null;
    case 'gain': return r.gain ?? null;
    case 'name': return normText(nameOf(r)) || null;
    case 'num': {
      const c = r.cardData || {};
      const n = parseInt(String(c.collectorNumber ?? '').replace(/\/.*/, ''), 10);
      return Number.isFinite(n) ? `${String(c.set ?? '')}|${String(n).padStart(6, '0')}` : null;
    }
    case 'v':
    default: return r.v ?? null;
  }
};

/**
 * Sorts the rows (numeric sorts descending, name and number ascending); rows
 * without the value always go last.
 */
export function sortValueRows(rows, id = 'v', nameOf = defaultNameOf) {
  const asc = id === 'name' || id === 'num';
  return [...(rows || [])].sort((a, b) => {
    const A = sortVal(a, id, nameOf); const B = sortVal(b, id, nameOf);
    if (A == null && B == null) return 0;
    if (A == null) return 1;
    if (B == null) return -1;
    const c = typeof A === 'string' ? A.localeCompare(B) : A - B;
    return asc ? c : -c;
  });
}

/** Footer: { copies, value, share } of the shown rows (share of the collection). */
export function selectionSummary(rows, total) {
  let copies = 0; let value = 0;
  for (const r of rows || []) { copies += r.n || 0; value += r.v || 0; }
  return { copies, value, share: total > 0 ? value / total : 0 };
}

/** The counts shown next to each « Afficher » choice. */
export function showCounts(rows) {
  const out = {};
  for (const f of VALUE_FILTERS) out[f.id] = (rows || []).filter((r) => f.match(r)).length;
  return out;
}

/** localStorage key of the remembered filters and sort. */
export const VALUE_VIEW_KEY = 'riftmancer.valueView';

export function loadValueView() {
  try {
    const v = JSON.parse(localStorage.getItem(VALUE_VIEW_KEY) || 'null');
    if (!v || typeof v !== 'object') return null;
    return {
      show: VALUE_FILTERS.some(f => f.id === v.show) ? v.show : 'all',
      sets: Array.isArray(v.sets) ? v.sets.filter(s => typeof s === 'string') : [],
      rarities: Array.isArray(v.rarities) ? v.rarities.filter(s => typeof s === 'string') : [],
      sort: VALUE_SORTS.some(s => s.id === v.sort) ? v.sort : 'v',
    };
  } catch { return null; }
}

export function saveValueView(v) {
  try { localStorage.setItem(VALUE_VIEW_KEY, JSON.stringify({ show: v.show, sets: v.sets, rarities: v.rarities, sort: v.sort })); } catch { /* private mode */ }
}
