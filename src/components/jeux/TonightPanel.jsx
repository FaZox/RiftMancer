import React, { useMemo } from 'react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { indexDeckStock } from '../../lib/deckAvailability.js';
import { loadStarters, rankTonight } from '../../lib/starterDecks.js';
import { rfrCodeToDeck } from '../../lib/worldParsers.js';
import { useMonde } from '../../lib/worldSources.js';
import { getPrefs } from '../../lib/uiPrefs.js';
import { t } from '../../lib/i18n.js';

const MAX_MISSING = 10; // au-delà, le deck n'est pas jouable ce soir (« Avec mes cartes » liste le reste)
const getCard = id => getMatcher().getCardData(id);

/** « Ce que je peux jouer ce soir » : mes decks, starters et decks publiés, 0 carte manquante en premier. */
export default function TonightPanel({ org, copies, onLaunch }) {
  const world = useMonde();
  const [starters, setStarters] = React.useState([]);
  React.useEffect(() => { let on = true; loadStarters(getCard).then(list => { if (on) setStarters(list); }); return () => { on = false; }; }, []);
  const rows = useMemo(() => {
    const stock = indexDeckStock(copies, { getCard, loans: org.loans.items });
    const worldDecks = Object.entries(world?.meta?.decks ?? {}).filter(([, e]) => e.code).map(([id, e]) => ({ ...e, id }));
    return rankTonight({ myDecks: org.decks.items, starters, worldDecks }, { stock, getCard, format: getPrefs().gameFormat })
      // mes decks inachevés (16 cartes sur 40…) ne se jouent pas ce soir, même si je possède leurs cartes
      .filter(row => row.missing <= MAX_MISSING && !(row.kind === 'mine' && row.legalState !== 'legal')).slice(0, 5);
  }, [copies, org.loans.items, org.decks.items, starters, world?.meta?.decks]);
  if (!rows.length) return null;

  const play = row => {
    const { entry } = row;
    const deck = entry.kind === 'world' ? rfrCodeToDeck(entry.code, getCard) : entry.deck;
    onLaunch?.({ id: entry.kind === 'mine' ? entry.id : null, name: entry.title, legendId: deck.legendId, ...(entry.kind === 'mine' ? {} : { cards: deck.cards }) });
  };

  return (
    <section className="a-card tonight-panel">
      <h3>{t('matchs.ce_que_je_peux_jouer_ce')}</h3>
      <ul>
        {rows.map(row => <li key={row.id}>
          <b>{row.entry.title || t('matchs.deck_2')}</b>
          <span>{row.partial ? t('matchs.liste_incomplete') : row.missing === 0 ? t('matchs.pret_a_jouer') : t('matchs.carte_manquante', { n: row.missing })}</span>
          <button type="button" className="a-btn" disabled={!row.available} onClick={() => play(row)}>{t('nav.jouer')}</button>
        </li>)}
      </ul>
    </section>
  );
}
