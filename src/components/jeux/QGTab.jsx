import React from 'react';

import ArenaQG from '../../desktop/pages/ArenaQG.jsx';

/**
 * QG de l'univers Jeux, téléphone (PLAN-jeux-arene.md § 5.2) : les mêmes blocs
 * qu'à la PC (ArenaQG, maquette identites.html#A) en colonne. La barre Arène et le
 * bandeau « EN DIRECT » sont dans UniverseTopBar (commune à tous les onglets Jeux).
 */
export default function QGTab({ org, copies, collection, onLaunch, onPdf, onCreateDeck, onRecordMatch, onNavigate, notify }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <ArenaQG cols org={org} copies={copies} collection={collection} notify={notify} onLaunch={onLaunch} onPdf={onPdf || (() => {})} onCreateDeck={onCreateDeck} onRecordMatch={onRecordMatch} onNavigate={onNavigate} />
    </div>
  );
}
