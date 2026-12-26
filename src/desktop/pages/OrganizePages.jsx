import React, { useCallback } from 'react';

import BoxRoom from '../../components/organize/BoxRoom.jsx';
import useReliquary from '../../components/collection/useReliquary.jsx';

/** Boîtes (PC) : l'étagère et ses classeurs (BoxRoom, commun au téléphone) avec la fiche carte du PC. */
export function BoxesPage({ c }) {
  const zoom = useReliquary({ stacks: c.collection.stacks, wishlist: c.wishlist, onAddCopy: c.handleAddCopy, onAddCopies: c.handleAddCopies, onRemoveCopy: c.handleRemoveCopy, onUpdateCard: c.handleUpdateCard, org: c.org, defaultLanguage: c.batchDefaults.language });
  const { open } = zoom;
  const openCard = useCallback((id, list) => open(id, { list }), [open]);
  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <BoxRoom org={c.org} collection={c.collection} onOpen={openCard} />
      {zoom.element}
    </div>
  );
}
