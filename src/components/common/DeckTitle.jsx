import React from 'react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { presentDeckTitle, civilDate } from '../../lib/deckPresentation.js';
import { t, locale } from '../../lib/i18n.js';

/** Titre d'un deck : Légende en titre, provenance et date insécable en sous-titre. */
export function deckTitleOf(deck) {
  const card = deck.legendId ? getMatcher().getCardData(deck.legendId) : null;
  return presentDeckTitle({ name: deck.name, legendLabel: card ? getLocalizedName(card, displayLanguage()) : t('matchs.deck_2') },
    card ? [card.name, card.nameEn, ...(card.tags ?? []),
      // les listes importées écrivent « Champion, Titre de la carte »
      ...(card.tags ?? []).flatMap(tag => [card.name, card.nameEn].filter(Boolean).map(name => `${tag}, ${name}`))] : []);
}

export function DeckSubtitle({ view }) {
  if (!view.subtitle && !view.dateOnly) return null;
  return <span className="deck-subtitle">
    {view.subtitle}
    {view.subtitle && view.dateOnly ? ' · ' : ''}
    {view.dateOnly && <time dateTime={view.dateOnly} style={{ whiteSpace: 'nowrap' }}>
      {civilDate(view.dateOnly).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}
    </time>}
  </span>;
}
