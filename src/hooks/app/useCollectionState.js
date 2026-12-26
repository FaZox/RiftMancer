import { useState, useEffect, useCallback, useRef } from 'react';
import useScanBatch from '../useScanBatch.js';
import { getScanSource } from '../../lib/scanSource.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { isFoilOnly } from '../../data/sampleCards.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { onUndo } from '../../lib/undo.js';
import { loanFollowUps } from '../../lib/bourse.js';
import { useDialog } from '../../components/common/Dialog.jsx';
import { t } from '../../lib/i18n.js';

/** « À ajouter » list → collection, card add / remove handlers and their « Annuler ». */
export default function useCollectionState({ collection, scannedCards, pendingCards, setPendingCards, orgRef, batchDefaultsRef, showNotification, addEntries }) {
  const { updateStack, restoreCopies, removeStack, deleteCopies, clearAll } = collection;
  // Un prêt sans exemplaire se ferme (rangé ailleurs, supprimé) et se rouvre si « Annuler » les ramène.
  useEffect(() => {
    const ids = collection.takeLoanMoves();
    const loans = orgRef.current.loans;
    for (const rec of loanFollowUps(loans.byId, collection.copies, ids)) loans.save(rec);
  }, [collection.loanTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Pending → Export list handlers ──────────────────────────
  // Pending card → collection entry (only the card id + copy attributes are stored)
  // Destination chosen before scanning ("box:<id>" / "deck:<id>"), if it still exists.
  const targetPlace = useCallback(() => {
    const t = batchDefaultsRef.current.target || '';
    // orgRef: callbacks are memoized, the boxes/decks lists must be current.
    if (t.startsWith('box:') && orgRef.current.boxes.byId.has(t.slice(4))) return { boxId: t.slice(4) };
    if (t.startsWith('deck:') && orgRef.current.decks.byId.has(t.slice(5))) return { deckId: t.slice(5) };
    return {};
  }, [batchDefaultsRef, orgRef]);

  const toEntry = useCallback((card) => ({
    cardId: card.cardData.id,
    quantity: card.quantity || 1,
    language: card.language,
    foil: card.foil,
    promo: card.promo,
    condition: card.condition,
    source: getScanSource() || 'scan',
    ...targetPlace(),
  }), [targetPlace]);

  const pendingRef = useRef(pendingCards);
  useEffect(() => { pendingRef.current = pendingCards; }, [pendingCards]);

  const handleConfirmPending = useCallback((indexOrPayload) => {
    const isPayload = typeof indexOrPayload === 'object' && indexOrPayload.index !== undefined;
    const index = isPayload ? indexOrPayload.index : indexOrPayload;
    const payloadData = isPayload ? indexOrPayload : null;

    const card = pendingRef.current[index];
    if (!card) return;

    // Use payload data if provided (manually selected card), otherwise use original
    const cardToAdd = payloadData ? {
      ...card,
      cardData: payloadData.cardData,
      quantity: payloadData.quantity,
      foil: payloadData.foil,
      promo: payloadData.promo,
      language: payloadData.language || card.language,
    } : card;

    addEntries([toEntry(cardToAdd)]);
    setPendingCards(prev => prev.filter((_, i) => i !== index));
    showNotification(t('collection.ajoutee_a_la_collection', { getLocalizedName: getLocalizedName(cardToAdd.cardData, cardToAdd.language) }), 'success');
  }, [showNotification, addEntries, toEntry, setPendingCards]);

  const offerUndoRef = useRef(null); // offerUndo est défini plus bas
  const { scanBatch, setScanBatch, handleConfirmAllPending, undoScanBatch, handleRemovePending, handleClearPending } = useScanBatch({
    pendingRef, setPendingCards, collection, addEntries, toEntry, deleteCopies, showNotification, offerUndoRef,
  });

  // ─── Card Management ───────────────────────────────────────
  // Rows pass the stack itself; handlers stay stable so memoized rows don't re-render.
  const handleUpdateCard = useCallback((stack, updatedCard) => {
    updateStack(stack, updatedCard);
  }, [updateStack]);

  // Deletions can be undone for a few seconds (« Annuler »).
  const [undo, setUndo] = useState(null); // { message, run, at }
  useEffect(() => onUndo(setUndo), []); // deletions elsewhere (a match, a person…) offer « Annuler » too
  const { ask } = useDialog();
  const offerUndo = useCallback((removed) => {
    if (!removed?.length) return;
    setUndo({
      message: t('collection.carte_supprimee', { n: removed.length }),
      run: () => restoreCopies(removed),
      at: Date.now(),
    });
  }, [restoreCopies]);

  offerUndoRef.current = offerUndo;

  const handleRemoveCard = useCallback((stack) => {
    offerUndo(removeStack(stack));
  }, [removeStack, offerUndo]);

  // Card sheet (CardReliquary): one copy of a stack less, « Annuler » for a few seconds
  const handleRemoveCopy = useCallback((stack) => {
    if (!stack?.copyIds?.length) return;
    offerUndo(deleteCopies(stack.copyIds.slice(-1)));
  }, [deleteCopies, offerUndo]);

  const handleDeleteStacks = useCallback((stacks) => {
    offerUndo(deleteCopies(stacks.flatMap(s => s.copyIds)));
  }, [deleteCopies, offerUndo]);

  const handleClearAll = useCallback(() => {
    if (scannedCards.length === 0) return;
    ask({ title: t('collection.supprimer_toutes_les_cartes'), message: t('collection.toute_la_collection_est_videe_vous'), confirmLabel: t('collection.tout_supprimer'), destructive: true })
      .then(ok => { if (ok) offerUndo(clearAll()); });
  }, [scannedCards.length, clearAll, offerUndo, ask]);

  // Add a single card to export list (from individual add button)
  const handleAddCardToExport = useCallback((payload) => {
    const cardData = payload.cardData || payload;
    const defaults = batchDefaultsRef.current;
    addEntries([{
      cardId: cardData.id,
      quantity: payload.quantity || 1,
      condition: defaults.condition,
      language: payload.language || defaults.language,
      foil: payload.foil !== undefined ? payload.foil : (isFoilOnly(cardData) || defaults.foil),
      promo: payload.promo || false,
      ...targetPlace(),
    }]);
    showNotification(`+ ${getLocalizedName(cardData, payload.language || defaults.language)}`, 'success');
  }, [showNotification, addEntries, targetPlace, batchDefaultsRef]);

  // Quick add of one copy from the card zoom view
  const handleAddCopy = useCallback((cardId, language, { promo = false } = {}) => {
    const cardData = getMatcher().getCardData(cardId);
    if (!cardData) return;
    const defaults = batchDefaultsRef.current;
    addEntries([{
      cardId, quantity: 1, language, condition: defaults.condition,
      foil: isFoilOnly(cardData) || defaults.foil, promo: !!promo, source: 'manual',
    }]);
    showNotification(`+ ${getLocalizedName(cardData, language)}${promo ? ` (${t('cartes.promo')})` : ''}`, 'success');
  }, [showNotification, addEntries, batchDefaultsRef]);

  // « ＋ Ma collection » panel of the PC card sheet: N copies with language, finish, condition and place,
  // one message and « Annuler » for a few seconds. → the copies added
  const handleAddCopies = useCallback(({ cardId, quantity = 1, language, foil, condition, boxId = null, deckId = null, source = 'manual' }) => {
    const cardData = getMatcher().getCardData(cardId);
    if (!cardData) return [];
    const defaults = batchDefaultsRef.current;
    const lang = language || defaults.language;
    const qty = Math.max(1, Math.min(99, quantity | 0));
    const added = addEntries([{
      cardId, quantity: qty, language: lang, condition: condition || defaults.condition,
      foil: isFoilOnly(cardData) || !!foil, promo: false, boxId, deckId, source,
    }]) || [];
    if (!added.length) return [];
    setUndo({
      message: t('collection.ajoutee_s', { name: getLocalizedName(cardData, displayLanguage(lang)), n: added.length }),
      run: () => deleteCopies(added.map(c => c.id)),
      at: Date.now(),
    });
    return added;
  }, [addEntries, deleteCopies, batchDefaultsRef]);

  // An order received (« Quêtes »): one copy of each card, one message and one « Annuler » for all. → the copies added
  const handleReceiveCards = useCallback((cards) => {
    const defaults = batchDefaultsRef.current;
    const added = addEntries(cards.map(({ cardId, foil }) => ({ cardId, foil, cardData: getMatcher().getCardData(cardId) })).filter(c => c.cardData).map(({ cardId, foil, cardData }) => ({
      cardId, quantity: 1, language: defaults.language, condition: defaults.condition, foil: isFoilOnly(cardData) || !!foil, promo: false, source: 'manual',
    }))) || [];
    if (!added.length) return [];
    setUndo({ message: t('collection.q_recues_message', { n: added.length }), run: () => deleteCopies(added.map(c => c.id)), at: Date.now() });
    return added;
  }, [addEntries, deleteCopies, batchDefaultsRef]);

  // « Cartes » tab: one copy in the default language, « Annuler » for a few seconds.
  // quiet: several at once (the tab shows one message for all of them).
  const handleQuickAdd = useCallback((cardData, { quiet = false } = {}) => {
    const defaults = batchDefaultsRef.current;
    const added = addEntries([{
      cardId: cardData.id, quantity: 1, language: defaults.language, condition: defaults.condition,
      foil: isFoilOnly(cardData) || defaults.foil, promo: false,
    }]) || [];
    if (quiet || !added.length) return;
    setUndo({
      message: t('collection.ajoutee_2', { name: getLocalizedName(cardData, displayLanguage(defaults.language)) }),
      run: () => deleteCopies(added.map(c => c.id)),
      at: Date.now(),
    });
  }, [addEntries, deleteCopies, batchDefaultsRef]);

  // Add multiple cards to export list at once
  // extras[i] (optional): more fields for that card, e.g. its binder page and pocket (scanner « Grille »)
  const handleAddCardsToExport = useCallback((cardDataArray, extras = null) => {
    const defaults = batchDefaultsRef.current;
    addEntries(cardDataArray.map((cardData, i) => ({
      cardId: cardData.id,
      quantity: 1,
      condition: defaults.condition,
      language: defaults.language,
      foil: isFoilOnly(cardData) || defaults.foil,
      promo: false,
      ...targetPlace(),
      ...(extras?.[i] || {}),
    })));
    showNotification(t('collection.carte_ajoutee_a_la_collection', { n: cardDataArray.length }), 'success');
  }, [showNotification, addEntries, targetPlace, batchDefaultsRef]);
  return {
    scanBatch, setScanBatch, undoScanBatch, targetPlace, toEntry, pendingRef,
    handleConfirmPending, handleConfirmAllPending, handleRemovePending, handleClearPending,
    handleUpdateCard, undo, setUndo, offerUndo, handleRemoveCard, handleRemoveCopy, handleDeleteStacks, handleClearAll,
    handleAddCardToExport, handleAddCopy, handleAddCopies, handleReceiveCards, handleQuickAdd, handleAddCardsToExport,
  };
}
