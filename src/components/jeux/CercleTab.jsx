import React from 'react';

import { tx } from '../../lib/i18n.js';

import { useCercle, Ladder, RivalMatrix, NemesisCard, SceauBox, EloResetButton } from './cercleViews.jsx';

import { legendName } from '../matches/MatchesView.jsx';

/**
 * Cercle, téléphone (PLAN-jeux-pages.md § 4, maquette arene-mobile.html « Cercle ») :
 * les mêmes blocs qu'à la PC en colonne — classement (top 5), némésis,
 * rivalités, sceau et remise à zéro de l'Elo.
 */
export default function CercleTab({ org, scannedCards, wishlist, showNotification }) {
  const c = useCercle(org, scannedCards, wishlist);
  return (
    <div className="jp cols">
      <Ladder rows={c.rows.slice(0, 5)} byId={c.byId} />
      <NemesisCard nem={c.nem} nemPlayer={c.nemPlayer} all={c.all} legendNameOf={(id) => legendName(id)} />
      <RivalMatrix rows={c.rows} byId={c.byId} all={c.all} max={5} />
      <SceauBox org={org} scannedCards={scannedCards} wishlist={wishlist} playerName={c.playerName} all={c.all} resetAt={c.resetAt} notify={showNotification} />
      <div style={{ display: 'flex', gap: 6 }}>
        <EloResetButton notify={showNotification} />
      </div>
      <p style={{ margin: 0, fontSize: 11.5, color: '#7f8694' }}>{tx('Le Cercle vit à côté d’« Échanges et amis » : mêmes personnes, plus l’Elo et le sceau.')}</p>
    </div>
  );
}
