import React, { useState, useMemo, useCallback, useEffect } from 'react';

import CardReliquary from './CardReliquary.jsx';
import SealedVault from '../sealed/SealedVault.jsx';

import LastBackup from '../common/LastBackup.jsx';
import TreasureMobile from './TreasureMobile.jsx';


import { t } from '../../lib/i18n.js';
import SetPageMobile from './SetPageMobile.jsx';
import StatsView from './StatsView.jsx';
import JournalMobile from './JournalMobile.jsx';
import QuestsView from './quests/QuestsView.jsx';

import { usePrices } from '../../lib/prices.js';

import { takeRequest, onRequest } from '../../lib/navRequest.js';

import { useBackHandler } from '../../lib/backButton.js';


// Ré-exports gardés pour les autres onglets (ValueTab, page PC des souhaits).
export { WishlistView } from './WishlistView.jsx';
export { ValueChart, ValueView } from './ValueView.jsx';

/**
 * Onglet Collection du téléphone : un aiguillage entre la « Salle du trésor »,
 * la page d'extension « Atlas » et la Chronique (comme la page PC). Les souhaits
 * vivent dans « Plus » (♥ de l'en-tête → requestOpen({ kind: 'more', id: 'wishlist' })).
 * Le zoom carte est le « Reliquaire » mobile (CardReliquary délègue à CardReliquary sur téléphone).
 */
export default function CollectionTab({
  scannedCards,
  copies,
  wishlist,
  org,
  onAddCopy,
  onAddCopies, onReceiveCards,
  onRemoveCopy,
  onUpdateCard,
  defaultLanguage,
  onOpenScan,
  notify,
}) {
  const [view, setView] = useState(() => { const r = takeRequest('set'); return r ? { kind: 'set', code: r.code } : { kind: 'treasure' }; });
  const [zoom, setZoom] = useState(null); // { cardId, language, list, forge }
  const leaveQuests = () => setView(view.code ? { kind: 'set', code: view.code, tab: 'quests' } : { kind: 'treasure' });
  useBackHandler(view.kind !== 'treasure', () => (view.kind === 'quests' ? leaveQuests() : setView({ kind: 'treasure' })));
  useEffect(() => onRequest((r) => { if (r.kind === 'set') { takeRequest('set'); setView({ kind: 'set', code: r.code }); } }), []);

  const { prices } = usePrices();

  const ownedByCard = useMemo(() => {
    const m = new Map();
    for (const s of scannedCards) m.set(s.cardData.id, (m.get(s.cardData.id) || 0) + s.quantity);
    return m;
  }, [scannedCards]);

  // list (facultatif) : les cartes affichées, dans l'ordre — le balayage du zoom les parcourt
  const open = useCallback((cardId, { list = null, language = 'French', forge = false } = {}) => {
    setZoom({ cardId, language, list, forge });
  }, []);

  const treasure = view.kind === 'treasure';

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div className={treasure ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}>
        <LastBackup className="px-4 py-1 flex-shrink-0" />
        <TreasureMobile scannedCards={scannedCards} ownedByCard={ownedByCard} copies={copies} wishlist={wishlist}
          onOpen={open} onOpenSet={(code) => setView({ kind: 'set', code })} onOpenJournal={() => setView({ kind: 'journal' })} onOpenStats={() => setView({ kind: 'stats' })} onOpenSealed={() => setView({ kind: 'sealed' })} onOpenQuests={() => setView({ kind: 'quests' })} />
      </div>
      {view.kind === 'set' && (
        <SetPageMobile onReceiveCards={onReceiveCards} key={view.code} code={view.code} initialTab={view.tab} copies={copies} scannedCards={scannedCards} ownedByCard={ownedByCard} wishlist={wishlist} prices={prices}
          onOpen={open} onOpenQuests={() => setView({ kind: 'quests', code: view.code })} onBack={() => setView({ kind: 'treasure' })} />
      )}
      {view.kind === 'quests' && (
        <QuestsView onReceive={onReceiveCards} mobile initialSet={view.code} scannedCards={scannedCards} copies={copies} ownedByCard={ownedByCard} wishlist={wishlist} prices={prices}
          onOpen={open} onBack={leaveQuests} />
      )}
      {view.kind === 'stats' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="mh flex-shrink-0"><button type="button" className="bk" onClick={() => setView({ kind: 'treasure' })} aria-label={t('collection.retour')}>‹</button><h2>{t('nav.statistiques')}</h2></div>
          <div className="flex-1 min-h-0 overflow-y-auto"><StatsView scannedCards={scannedCards} /></div>
        </div>
      )}
      {view.kind === 'sealed' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="mh flex-shrink-0"><button type="button" className="bk" onClick={() => setView({ kind: 'treasure' })} aria-label={t('collection.retour')}>‹</button><h2>{t('collection.scelles')}</h2></div>
          <SealedVault mobile onOpenCard={(id, list) => open(id, { list })} scannedCards={scannedCards} wishlist={wishlist} onOpenScan={onOpenScan} notify={notify} />
        </div>
      )}
      {view.kind === 'journal' && (
        <JournalMobile copies={copies} prices={prices} onOpen={open} onBack={() => setView({ kind: 'treasure' })} />
      )}

      {zoom && (
        <CardReliquary
          cardId={zoom.cardId}
          language={zoom.language}
          list={zoom.list}
          forge={zoom.forge}
          stacks={scannedCards}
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
