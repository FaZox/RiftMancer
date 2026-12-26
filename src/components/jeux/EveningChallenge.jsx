import React, { useMemo, useState } from 'react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { deckAvailability, indexDeckStock } from '../../lib/deckAvailability.js';
import { eveningChallenges } from '../../lib/eveningHighlights.js';
import { t } from '../../lib/i18n.js';

const getCard = id => getMatcher().getCardData(id);

export default function EveningChallenge({ org, copies, onLaunch }) {
  const [index, setIndex] = useState(-1);
  const [ignored, setIgnored] = useState(false);
  const challenges = useMemo(() => {
    const stock = indexDeckStock(copies ?? [], { getCard, loans: org.loans.items });
    return eveningChallenges(org.decks.items, org.matches.items, deck => {
      const current = deckAvailability(deck, stock, getCard);
      return deck.cards?.length && current.missing === 0;
    });
  }, [copies, org.loans.items, org.decks.items, org.matches.items]);
  if (ignored || !challenges.length) return null;
  const current = index < 0 ? null : challenges[index % challenges.length];
  return <section className="play-box panel p-3 space-y-2">
    {current ? <>
      <p>{current.key === 'unplayed' ? t('matchs.essaie_un_deck_jamais_joue') : t('matchs.essaie_une_autre_legende')} · {current.deck.name}</p>
      <button className="btn-secondary min-h-[44px]" onClick={() => onLaunch(current.deck)}>{t('matchs.jouer_ce_deck')}</button>
      <button className="btn-ghost min-h-[44px]" disabled={challenges.length < 2} onClick={() => setIndex(index + 1)}>{t('matchs.autre_defi')}</button>
      <button className="btn-ghost min-h-[44px]" onClick={() => setIgnored(true)}>{t('matchs.ignorer')}</button>
    </> : <button className="btn-ghost min-h-[44px]" onClick={() => setIndex(0)}>{t('matchs.voir_un_defi_facultatif')}</button>}
  </section>;
}
