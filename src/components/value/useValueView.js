import { useCallback, useMemo, useState } from 'react';

import { filterValueRows, sortValueRows, showCounts, loadValueView, saveValueView } from '../../lib/valueView.js';
import { getMatcher } from '../../lib/cardMatcher.js';

/**
 * Les extensions présentes dans la collection (une entrée par set), dans
 * l'ordre du catalogue ; nom d'affichage retenu de la première ligne vue.
 */
export function valueSetsOf(all) {
  const m = new Map();
  for (const r of all || []) if (!m.has(r.cardData.set)) m.set(r.cardData.set, r.cardData.setName || r.cardData.set);
  let order = null;
  try { const cards = getMatcher().cards; if (cards?.length) order = [...new Set(cards.map(c => c.set))]; } catch { /* catalog not loaded */ }
  return [...m.entries()].map(([set, name]) => ({ set, name }))
    .sort((a, b) => (order ? order.indexOf(a.set) - order.indexOf(b.set) : 0) || a.set.localeCompare(b.set));
}

/**
 * État de la « Vitrine des cotes » (PC et téléphone) : filtres « Afficher »,
 * extensions, raretés, tri — retenus entre deux visites (localStorage,
 * riftmancer.valueView) — plus la recherche (non retenue). `rows` = valueData().all.
 */
export default function useValueView(rows, nameOf) {
  const [view, setViewState] = useState(() => {
    const saved = loadValueView();
    return { show: saved?.show || 'all', sets: saved?.sets || [], rarities: saved?.rarities || [], sort: saved?.sort || 'v', query: '' };
  });
  const setView = useCallback((patch) => {
    setViewState((v) => {
      const n = { ...v, ...patch };
      saveValueView(n);
      return n;
    });
  }, []);
  const setQuery = useCallback((query) => setViewState((v) => ({ ...v, query })), []);
  const counts = useMemo(() => showCounts(rows), [rows]);
  const filtered = useMemo(() => filterValueRows(rows, { show: view.show, sets: view.sets, rarities: view.rarities, query: view.query, nameOf }), [rows, view, nameOf]);
  const sorted = useMemo(() => sortValueRows(filtered, view.sort, nameOf), [filtered, view.sort, nameOf]);
  return { view, setView, setQuery, counts, rows: sorted };
}
