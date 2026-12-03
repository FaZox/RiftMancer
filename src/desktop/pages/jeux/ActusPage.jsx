import React, { useState } from 'react';

import { useNews, Feed, CalSide, ActusHead, PourToi, useCalendarRows, readActusTab, writeActusTab } from '../../../components/jeux/actusViews.jsx';

import useReliquary from '../../../components/collection/useReliquary.jsx';
import { requestWorldEvent } from '../../../lib/worldNav.js';

/**
 * Actus, PC — maquette retenue 01 « Fil » (archive/maquettes/jeux/actus-maquettes.html,
 * PLAN-actus.md § 6) : en-tête à onglets de thèmes · bandeau « Pour toi » ·
 * [fil de cartes (banlist épinglée, secondaires repliées) | colonne 300 px
 * calendrier « À venir / En vigueur / Sources »]. Lecture seule.
 */
export default function ActusPage({ org, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage, onNavigate }) {
  const [filt, setFilt] = useState(readActusTab);
  const news = useNews(org, wishlist);
  const rows = useCalendarRows(news);
  // fiche carte (useReliquary passe déjà byCard={wishlist.byCard} : piège CLAUDE.md)
  const zoom = useReliquary({ stacks: [], wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage });

  const changeTab = (t) => { setFilt(t); writeActusTab(t); };
  const onAlert = (a) => {
    if (a.kind === 'ban') onNavigate?.('decks');
    else if (a.kind === 'cards' && a.cardId) zoom.open(a.cardId);
    else if (a.kind === 'event') onNavigate?.('qg');
  };
  const openTournament = (n) => { requestWorldEvent(n.eventId); onNavigate?.('meta'); };

  return (
    <div className="jp jp-actus">
      <ActusHead filt={filt} onFilt={changeTab} items={news.items} />
      <PourToi alerts={news.alerts} onAction={onAlert} />
      <div className="ac-d1">
        <Feed
          items={news.items} theme={filt} ban={news.ban} wishlist={wishlist}
          onOpenTournament={openTournament} onOpenCard={(id) => zoom.open(id)}
        />
        <CalSide rows={rows} />
      </div>
      {zoom.element}
    </div>
  );
}
