import React, { useEffect, useMemo, useState } from 'react';
import { t } from '../../lib/i18n.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { indexDeckStock } from '../../lib/deckAvailability.js';
import { deckOwnership } from '../../lib/deckRules.js';

export function useLocalOption(key, fallback) {
  const name = 'rm.library.' + key;
  const [value, set] = useState(() => {
    try {
      const v = JSON.parse(localStorage.getItem(name));
      if (Array.isArray(fallback)) return Array.isArray(v) ? v : fallback;
      return typeof v === typeof fallback ? v : fallback;
    } catch { return fallback; }
  });
  useEffect(() => {
    try { localStorage.setItem(name, JSON.stringify(value)); } catch { /* private mode */ }
  }, [name, value]);
  return [value, set];
}

const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const getCard = id => getMatcher().getCardData(id);
export function useDeckLibrary(decks, copies, loans) {
  const [favorites, save] = useLocalOption('stars', []);
  const [compact, layout] = useLocalOption('compact', false);
  const [sort, order] = useLocalOption('sort', 'recent');
  const [query, search] = useState('');
  const [only, filter] = useState(false);
  const rows = useMemo(() => {
    const stock = indexDeckStock(copies, { getCard, loans });
    return decks.map(d => {
      const names = [d.legendId, d.championId].filter(Boolean).map(getCard).filter(Boolean)
        .map(c => getLocalizedName(c, displayLanguage()));
      return { d, own: deckOwnership(d, copies, loans, stock), text: fold([d.name, ...names].join(' ')) };
    });
  }, [decks, copies, loans]);
  const list = rows.filter(r => (!only || favorites.includes(r.d.id)) && r.text.includes(fold(query)));
  list.sort((a, b) => {
    if (sort === 'name') return a.d.name.localeCompare(b.d.name, undefined, { numeric: true });
    if (sort === 'buildable' && a.own.missing !== b.own.missing) return a.own.missing - b.own.missing;
    return (b.d.updatedAt || b.d.createdAt || 0) - (a.d.updatedAt || a.d.createdAt || 0);
  });
  return { list, favorites, save, compact, layout, sort, order, query, search, only, filter };
}

export function LibraryTools({ library: l }) {
  const hint = t('decks.deck_legende_ou_champion');
  return <div className="rm-controls">
    <input type="search" aria-label={hint} placeholder={hint} value={l.query} onChange={e => l.search(e.target.value)} />
    <select aria-label={t('decks.trier')} value={l.sort} onChange={e => l.order(e.target.value)}>
      <option value="recent">{t('decks.modifications_recentes')}</option>
      <option value="name">A → Z</option>
      <option value="buildable">{t('decks.le_plus_facile_a_monter')}</option>
    </select>
    <button aria-pressed={l.only} onClick={() => l.filter(!l.only)}>★ {t('cartes.favoris')}</button>
    <button aria-pressed={l.compact} onClick={() => l.layout(!l.compact)}>{t('decks.vue_compacte')}</button>
    {!l.list.length && <span>{t('decks.aucun_deck_trouve')} <button onClick={() => { l.search(''); l.filter(false); }}>{t('decks.retirer_les_filtres')}</button></span>}
  </div>;
}

export function LibraryItem({ library, deck, children }) {
  const { favorites, save, compact } = library;
  const star = favorites.includes(deck.id);
  return <div className={compact ? 'rm-entry dense' : 'rm-entry'}>
    {children}
    <button className="rm-star" aria-label={t('decks.favori', { nom: deck.name })} aria-pressed={star}
      onClick={() => save(star ? favorites.filter(id => id !== deck.id) : [...favorites, deck.id])}>{star ? '★' : '☆'}</button>
  </div>;
}
