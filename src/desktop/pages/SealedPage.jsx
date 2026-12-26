import React from 'react';
import SealedVault from '../../components/sealed/SealedVault.jsx';
import useReliquary from '../../components/collection/useReliquary.jsx';

/** Page « Scellés » du PC : la Chambre forte et la fiche carte ouverte depuis le contenu d'un deck. */
export default function SealedPage({ c, onOpenScan }) {
  const zoom = useReliquary({ stacks: c.scannedCards, wishlist: c.wishlist, onAddCopy: c.handleAddCopy, onAddCopies: c.handleAddCopies, onRemoveCopy: c.handleRemoveCopy, onUpdateCard: c.handleUpdateCard, org: c.org, defaultLanguage: c.batchDefaults.language });
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <SealedVault scannedCards={c.scannedCards} wishlist={c.wishlist} notify={c.showNotification} onOpenScan={onOpenScan} onOpenCard={(id, list) => zoom.open(id, { list })} />
      {zoom.element}
    </div>
  );
}
