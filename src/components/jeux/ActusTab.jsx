import React, { useState } from 'react';

import { useNews, Feed, ActusHead, PourToi, CalBand, useCalendarRows, readActusTab, writeActusTab } from './actusViews.jsx';
import { requestOpen } from '../../lib/navRequest.js';
import { requestWorldEvent } from '../../lib/worldNav.js';

/**
 * Actus, téléphone — maquette 01 « Fil » section « Téléphone »
 * (archive/maquettes/jeux/actus-maquettes.html, PLAN-actus.md § 6) : pile
 * onglets de thèmes · bandeau calendrier défilant · « Pour toi » (2 alertes max)
 * · fil de cartes (vignettes plus étroites). Lecture seule.
 * Navigation : l'onglet vit dans « Plus » ; Méta et Souhaits sont d'autres
 * sections de « Plus » (requestOpen 'more'), Decks et QG des onglets ('page').
 */
export default function ActusTab({ org, wishlist }) {
  const [filt, setFilt] = useState(readActusTab);
  const news = useNews(org, wishlist);
  const rows = useCalendarRows(news);

  const changeTab = (t) => { setFilt(t); writeActusTab(t); };
  const alerts = news.alerts.slice(0, 2);
  const onAlert = (a) => {
    if (a.kind === 'ban') requestOpen({ kind: 'page', id: 'decks' });
    else if (a.kind === 'cards') requestOpen({ kind: 'more', id: 'wishlist' });
    else if (a.kind === 'event') requestOpen({ kind: 'page', id: 'qg' });
  };
  const openTournament = (n) => { requestWorldEvent(n.eventId); requestOpen({ kind: 'more', id: 'meta' }); };

  return (
    <div className="jp cols mapp">
      <ActusHead filt={filt} onFilt={changeTab} items={news.items} />
      <CalBand rows={rows} />
      <PourToi alerts={alerts} onAction={onAlert} />
      <Feed
        items={news.items} theme={filt} ban={news.ban} wishlist={wishlist} compactNewCards
        onOpenTournament={openTournament}
      />
    </div>
  );
}
