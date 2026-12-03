import React, { useCallback, useState } from 'react';
import { PieChart, RefreshCw } from 'lucide-react';
import { ValueView, usePriceRefresh } from '../collection/ValueView.jsx';
import StatsView from '../collection/StatsView.jsx';
import CardZoom from '../collection/CardZoom.jsx';
import { tx } from '../../lib/i18n.js';

/**
 * Onglet « Valeur » du téléphone — « Vitrine des cotes » (maquette mobile.html V1/V2) :
 * en-tête « Valeur » + ◔ Statistiques + ⟳ mettre à jour, puis la grille avec les prix.
 * Le zoom carte est le « Reliquaire » mobile, avec la liste affichée (±30 cartes).
 */
export default function ValueTab({ scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage }) {
  const [view, setView] = useState('value');
  const [zoom, setZoom] = useState(null); // { cardId, list }
  const { busy, refresh } = usePriceRefresh();
  const openCard = useCallback((cardId, list = null) => setZoom({ cardId, list }), []);

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div className="mh flex-shrink-0">
        <h2>{tx('Valeur')}</h2>
        <button type="button" className="ib" onClick={() => setView(v => (v === 'value' ? 'stats' : 'value'))}
          title={tx('Statistiques')} aria-label={tx('Statistiques')} aria-pressed={view === 'stats'}>
          <PieChart size={17} aria-hidden="true" />
        </button>
        <button type="button" className="ib" onClick={refresh} disabled={busy}
          title={tx('Mettre à jour les prix')} aria-label={tx('Mettre à jour les prix')}>
          <RefreshCw size={16} className={busy ? 'animate-spin' : ''} aria-hidden="true" />
        </button>
      </div>
      {view === 'value'
        ? <ValueView scannedCards={scannedCards} wishItems={wishlist.items} onOpen={openCard} />
        : <div className="flex-1 min-h-0 overflow-y-auto"><StatsView scannedCards={scannedCards} /></div>}
      {zoom && (
        <CardZoom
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
