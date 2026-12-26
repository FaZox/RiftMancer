import React, { useEffect, useMemo, useState } from 'react';
import CollectionTreasure from './CollectionTreasure.jsx';
import CollectionSetPage from './CollectionSetPage.jsx';
import StatsView from '../../components/collection/StatsView.jsx';
import CollectionJournal from './CollectionJournal.jsx';
import QuestsView from '../../components/collection/quests/QuestsView.jsx';
import useReliquary from '../../components/collection/useReliquary.jsx';
import useValueData from '../../hooks/useValueData.js';
import { t } from '../../lib/i18n.js';
import { onRequest, takeRequest } from '../../lib/navRequest.js';

/**
 * PC collection: « Salle du trésor » (masterpiece, medallions, set portals, shelves), a set page (« Atlas ») and
 * the « Chronique » of the latest additions. Adding cards happens from the card sheet (« ＋ Ma collection »);
 * the wish list has its own page. The treasure stays mounted behind the other views (scroll position kept).
 */
export default function CollectionPage({ scannedCards, copies, wishlist, org, onAddCopy, onAddCopies, onReceiveCards, onRemoveCopy, onUpdateCard, defaultLanguage, onSearch }) {
  const [view, setView] = useState(() => { const r = takeRequest('set'); return r ? { kind: 'set', code: r.code } : { kind: 'treasure' }; });
  const { prices, history } = useValueData(scannedCards);
  const ownedByCard = useMemo(() => {
    const m = new Map();
    for (const s of scannedCards) m.set(s.cardData.id, (m.get(s.cardData.id) || 0) + s.quantity);
    return m;
  }, [scannedCards]);
  // « Open that set » from elsewhere (Valeur, global search)
  useEffect(() => onRequest((r) => { if (r.kind === 'set') { takeRequest('set'); setView({ kind: 'set', code: r.code }); } }), []);

  const zoom = useReliquary({ stacks: scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage });
  const onOpen = (id, o) => zoom.open(id, o);
  const treasure = view.kind === 'treasure';

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className={treasure ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}>
        <CollectionTreasure scannedCards={scannedCards} ownedByCard={ownedByCard} copies={copies} wishlist={wishlist} prices={prices} history={history}
          onOpen={onOpen} onOpenSet={(code) => setView({ kind: 'set', code })} onOpenJournal={() => setView({ kind: 'journal' })} onOpenStats={() => setView({ kind: 'stats' })} onOpenQuests={() => setView({ kind: 'quests' })} onSearch={onSearch} onAddCopies={onAddCopies} />
      </div>
      {view.kind === 'set' && (
        <CollectionSetPage onReceiveCards={onReceiveCards} key={view.code} code={view.code} initialTab={view.tab} copies={copies} scannedCards={scannedCards} ownedByCard={ownedByCard} wishlist={wishlist} prices={prices}
          onOpen={onOpen} onOpenQuests={() => setView({ kind: 'quests', code: view.code })} onBack={() => setView({ kind: 'treasure' })} />
      )}
      {view.kind === 'quests' && (
        <QuestsView onReceive={onReceiveCards} initialSet={view.code} scannedCards={scannedCards} copies={copies} ownedByCard={ownedByCard} wishlist={wishlist} prices={prices}
          onOpen={onOpen} onBack={() => setView(view.code ? { kind: 'set', code: view.code, tab: 'quests' } : { kind: 'treasure' })} />
      )}
      {view.kind === 'stats' && (
        <div className="flex-1 min-h-0 overflow-y-auto px-8 py-5">
          <button type="button" className="btn-secondary mb-3" onClick={() => setView({ kind: 'treasure' })}>← {t('collection.retour')}</button>
          <StatsView scannedCards={scannedCards} />
        </div>
      )}
      {view.kind === 'journal' && <CollectionJournal copies={copies} prices={prices} onOpen={onOpen} onBack={() => setView({ kind: 'treasure' })} />}
      {zoom.element}
    </div>
  );
}
