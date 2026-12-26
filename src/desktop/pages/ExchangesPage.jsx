import React, { useCallback } from 'react';

import useReliquary from '../../components/collection/useReliquary.jsx';
import ExchangeRoom from '../../components/organize/ExchangeRoom.jsx';

/** Prêts et échanges (PC) : ExchangeRoom, commun au téléphone, avec la fiche carte du PC. */
export default function ExchangesPage({ c }) {
  const zoom = useReliquary({ stacks: c.collection.stacks, wishlist: c.wishlist, onAddCopy: c.handleAddCopy, onAddCopies: c.handleAddCopies, onRemoveCopy: c.handleRemoveCopy, onUpdateCard: c.handleUpdateCard, org: c.org, defaultLanguage: c.batchDefaults?.language });
  const { open } = zoom;
  const openCard = useCallback((id, list = null) => open(id, { list }), [open]);
  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <ExchangeRoom collection={c.collection} org={c.org} scannedCards={c.scannedCards} wishlist={c.wishlist}
        defaultLanguage={c.batchDefaults?.language} onOpen={openCard} notify={c.showNotification} />
      {zoom.element}
    </div>
  );
}
