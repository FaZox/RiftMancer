import React from 'react';

import { CodexBody } from '../../../components/jeux/codexViews.jsx';
import useReliquary from '../../../components/collection/useReliquary.jsx';

/**
 * Codex, PC (PLAN-jeux-pages.md § 3, maquette archive/maquettes/jeux/arene-pages.html#codex) :
 * mots-clés des vraies cartes, rulings FR/EN cherchables, arbitrage express
 * (deux cartes → les rulings concernés). 100 % local.
 */
export default function CodexPage({ org, scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage }) {
  const zoom = useReliquary({ stacks: scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage });
  return (
    <div className="jp jp-codex" data-help="jeux.codex">
      <CodexBody onOpenCard={(id) => zoom.open(id)} />
      {zoom.element}
    </div>
  );
}
