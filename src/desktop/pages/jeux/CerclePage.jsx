import React from 'react';

import { tx } from '../../../lib/i18n.js';

import { Head, Grow, Src } from '../../../components/jeux/bits.jsx';

import { useCercle, Ladder, RivalMatrix, NemesisCard, SceauBox, EloResetButton } from '../../../components/jeux/cercleViews.jsx';

import { legendName } from '../../../components/matches/MatchesView.jsx';

/**
 * Cercle, PC (PLAN-jeux-pages.md § 4, maquette archive/maquettes/jeux/arene-pages.html#cercle) :
 * 3 colonnes — classement Elo (courbe + séries), matrice des rivalités,
 * némésis + sceau (QR / fichier .rmsceau). L'Elo est recalculé sur chaque
 * appareil à partir des matchs et des sceaux reçus (déterministe, sans serveur).
 */
export default function CerclePage({ org, scannedCards, wishlist, showNotification }) {
  const c = useCercle(org, scannedCards, wishlist);
  return (
    <div className="jp jp-cercle" data-help="jeux.cercle">
      <Head>
        <h2 className="jp-h" style={{ fontSize: 18 }}>{tx('LE CERCLE')} <span>· {tx('{n} joueurs', { n: c.players.length })}</span></h2>
        <Grow />
        <Src>{tx('Elo calculé sur')} <b>{tx('chaque appareil')}</b> {tx('à partir des sceaux échangés · aucun serveur')}</Src>
        <EloResetButton notify={showNotification} />
      </Head>
      <Ladder rows={c.rows} byId={c.byId} />
      <RivalMatrix rows={c.rows} byId={c.byId} all={c.all} />
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflow: 'hidden' }}>
        <NemesisCard nem={c.nem} nemPlayer={c.nemPlayer} all={c.all} legendNameOf={(id) => legendName(id)} />
        <SceauBox org={org} scannedCards={scannedCards} wishlist={wishlist} playerName={c.playerName} all={c.all} resetAt={c.resetAt} notify={showNotification} />
      </div>
    </div>
  );
}
