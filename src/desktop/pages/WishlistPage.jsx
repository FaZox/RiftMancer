import React, { useMemo } from 'react';

import WishlistLedger from './WishlistLedger.jsx';

import useReliquary from '../../components/collection/useReliquary.jsx';

import { useHelpPage } from '../../lib/help.js';

/**
 * « Souhaits » page (sidebar entry under Collection): the « Grand livre »
 * (filter panel + lines + basket, WishlistLedger), cards open in the Reliquary.
 */
export default function WishlistPage({ scannedCards, wishlist, org, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage, setPage }) {
  useHelpPage('wishlist');
  const ownedByCard = useMemo(() => {
    const m = new Map();
    for (const s of scannedCards) m.set(s.cardData.id, (m.get(s.cardData.id) || 0) + s.quantity);
    return m;
  }, [scannedCards]);
  const zoom = useReliquary({ stacks: scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage });
  return (
    <div className="wl">
      <WishlistLedger ownedByCard={ownedByCard} wishlist={wishlist} zoom={zoom} setPage={setPage} />
      {zoom.element}
    </div>
  );
}
