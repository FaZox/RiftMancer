import { useCallback, useRef } from 'react';
import { downloadCSV, validateForExport, getFormat, DEFAULT_FORMAT } from '../../lib/exporters/index.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName } from '../../lib/cardLocale.js';
import { fulfilledWishes } from '../../lib/wishFulfil.js';
import { t } from '../../lib/i18n.js';

/** Collection ↔ wishlist link (a fulfilled wish is removed on add) and CSV export of the collection. */
export default function useSyncState({ collection, wishlist, showNotificationRef, showNotification, scannedCards }) {
  const { addEntries: rawAddEntries } = collection;
  // Souhait comblé : toute carte ajoutée (scan, import, ajout manuel, « Reçue ») qui atteint
  // la quantité voulue retire le souhait, avec un message.
  const wishRef = useRef(wishlist);
  wishRef.current = wishlist;
  const copiesRef = useRef(collection.copies);
  copiesRef.current = collection.copies;
  const addEntries = useCallback((entries) => {
    const owned = new Map();
    for (const c of copiesRef.current || []) owned.set(c.cardId, (owned.get(c.cardId) || 0) + 1);
    const done = fulfilledWishes(entries, owned, wishRef.current.items);
    const added = rawAddEntries(entries);
    if (done.length) {
      for (const id of done) wishRef.current.setWanted(id, 0);
      const name = getLocalizedName(getMatcher().getCardData(done[0]) || {}, null) || '';
      setTimeout(() => showNotificationRef.current?.(done.length === 1 ? t('reglages.souhait_obtenu', { name }) : t('reglages.souhaits_obtenus', { n: done.length }), 'success'), 0);
    }
    return added;
  }, [rawAddEntries, showNotificationRef]);
  const handleExport = useCallback((format = DEFAULT_FORMAT) => {
    // Export one line per card/language/finish/condition: copies stored in
    // different places (boxes, decks…) are merged.
    const merged = new Map();
    for (const s of scannedCards) {
      const k = `${s.cardData.id}|${s.language}|${s.foil ? 1 : 0}|${s.promo ? 1 : 0}|${s.condition}`;
      const cur = merged.get(k);
      if (cur) cur.quantity += s.quantity;
      else merged.set(k, { ...s, quantity: s.quantity });
    }
    const rows = [...merged.values()];
    const { valid, errors } = validateForExport(rows);
    if (!valid) {
      showNotification(t('scanner.erreur', { v0: errors[0] }), 'error');
      return;
    }

    const success = downloadCSV(rows, format);
    if (success) {
      showNotification(t('reglages.exporte_ligne', { label: getFormat(format).label, n: rows.length }), 'success');
    }
  }, [scannedCards, showNotification]);
  return { addEntries, handleExport };
}
