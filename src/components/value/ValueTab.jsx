import React, { useCallback, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { ValueView, usePriceRefresh } from '../collection/ValueView.jsx';
import CardReliquary from '../collection/CardReliquary.jsx';
import { t } from '../../lib/i18n.js';

/**
 * Onglet « Valeur » du téléphone — « Vitrine des cotes » (maquette mobile.html V1/V2) :
 * en-tête « Valeur » + ⟳ mettre à jour, puis la grille avec les prix.
 * Le zoom carte est le « Reliquaire » mobile, avec la liste affichée (±30 cartes).
 */
export default function ValueTab({ scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage }) {
  const [zoom, setZoom] = useState(null); // { cardId, list }
  const { busy, refresh } = usePriceRefresh();
  const openCard = useCallback((cardId, list = null) => setZoom({ cardId, list }), []);

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div className="mh flex-shrink-0">
        <h2>{t('nav.valeur')}</h2>
        <button type="button" className="ib" onClick={refresh} disabled={busy}
          title={t('valeur.mettre_a_jour_les_prix')} aria-label={t('valeur.mettre_a_jour_les_prix')}>
          <RefreshCw size={16} className={busy ? 'animate-spin' : ''} aria-hidden="true" />
        </button>
      </div>
      <ValueView scannedCards={scannedCards} wishItems={wishlist.items} onOpen={openCard} />
      {zoom && (
        <CardReliquary
          cardId={zoom.cardId}
          list={zoom.list}
          stacks={scannedCards}
          wanted={wishlist.byCard.get(zoom.cardId)?.quantity || 0}
          byCard={wishlist.byCard}
          onSetWanted={wishlist.setWanted} wishlist={wishlist}
          onAddCopy={onAddCopy}
          onAddCopies={onAddCopies}
          onRemoveCopy={onRemoveCopy}
          onUpdateCard={onUpdateCard}
          org={org}
          defaultLanguage={defaultLanguage}
          onClose={() => setZoom(null)}
        />
      )}
    </div>
  );
}
