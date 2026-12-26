import { useState, useCallback } from 'react';
import { t } from '../lib/i18n.js';
import { offerUndo } from '../lib/undo.js';

/**
 * Lot de scan : confirmation groupée, annulation du lot confirmé, retrait des cartes en attente.
 * Extrait de useAppController sans changer son interface.
 */
export default function useScanBatch({ pendingRef, setPendingCards, collection, addEntries, toEntry, deleteCopies, showNotification, offerUndoRef }) {
  const [scanBatch, setScanBatch] = useState(null);

  const handleConfirmAllPending = useCallback(() => {
    const prev = pendingRef.current;
    if (prev.length === 0) return;
    pendingRef.current = []; // double appui avant le rendu : le lot n'est consommé qu'une fois
    const beforeCopies = collection.copies;
    const added = addEntries(prev.map(toEntry));
    const done = new Set(prev);
    setPendingCards(current => current.filter(card => !done.has(card)));
    setScanBatch({ beforeCopies, added });
    showNotification(t('scanner.exemplaire_s_ajoute_s', { n: added.length }), 'success');
  }, [pendingRef, setPendingCards, showNotification, addEntries, toEntry, collection.copies]);

  /** Annule le dernier lot confirmé : seules ses copies sont retirées (suppression douce, « Annuler » reste offert). */
  const undoScanBatch = useCallback(() => {
    if (!scanBatch?.added?.length) return;
    const removed = deleteCopies(scanBatch.added.map(c => c.id));
    setScanBatch(null);
    if (removed?.length) offerUndoRef.current?.(removed);
  }, [scanBatch, deleteCopies, offerUndoRef]);

  const handleRemovePending = useCallback((index) => {
    setPendingCards(prev => prev.filter((_, i) => i !== index));
  }, [setPendingCards]);

  const handleClearPending = useCallback(() => {
    const cleared = pendingRef.current;
    setPendingCards([]);
    if (cleared.length) offerUndo({ message: t('scanner.liste_videe'), run: () => setPendingCards(cur => [...cleared, ...cur]) });
  }, [pendingRef, setPendingCards]);

  return { scanBatch, setScanBatch, handleConfirmAllPending, undoScanBatch, handleRemovePending, handleClearPending };
}
