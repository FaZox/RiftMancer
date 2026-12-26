import { useState, useEffect, useCallback, useRef } from 'react';
import { printingsOf, rememberedPrinting, rememberPrinting } from '../../lib/printingChoice.js';
import { useAutoScan } from '../useAutoScan.js';
import { useHandsFree } from '../useHandsFree.js';
import { playScanSound } from '../../lib/scanSounds.js';
import { isAccepted } from '../../lib/cardMatcher.js';
import { learnFromChoice } from '../../lib/learning.js';
import { isFoilOnly } from '../../data/sampleCards.js';
import { isSameStack, getLocalizedName } from '../../lib/cardLocale.js';
import { countScan } from '../../lib/scanStats.js';
import { requestOpen } from '../../lib/navRequest.js';
import { t } from '../../lib/i18n.js';

/** Scan flow: detection handler, snap scan, hands-free / auto scan, feedback, undo / correction of the last scan. */
export default function useScanState({ camera, detection, setPendingCards, batchDefaultsRef, showNotification, setActiveTab }) {
  // ─── Card Detection Handler ────────────────────────────────
  // exact: the card the user chose (no remembered printing instead)
  const handleCardDetected = useCallback((result, { silent = false, exact = false } = {}) => {
    const { confidence, similarity, timestamp } = result;
    // Same artwork in several sets (every scan mode): the set chosen last time for it, on this device
    const cardData = (!exact && rememberedPrinting(printingsOf(result.cardData?.id))) || result.cardData;

    // Only trustworthy matches are added without asking (score + margin, see matchIndex.js).
    if (!isAccepted(result)) return null;

    const defaults = batchDefaultsRef.current;
    const candidate = {
      cardData,
      quantity: 1,
      condition: defaults.condition,
      language: defaults.language,
      foil: isFoilOnly(cardData) || defaults.foil,
      confidence,
      similarity,
      scanTimestamp: timestamp,
    };

    setPendingCards(prev => {
      const existingIndex = prev.findIndex(c => isSameStack(c, candidate));
      if (existingIndex >= 0) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: updated[existingIndex].quantity + 1,
        };
        if (!silent) showNotification(t('commun.qte_1', { getLocalizedName: getLocalizedName(cardData, candidate.language) }), 'success');
        return updated;
      } else {
        if (!silent) showNotification(`+ ${getLocalizedName(cardData, candidate.language)}`, 'success');
        return [...prev, candidate];
      }
    });

    if (!silent && navigator.vibrate) {
      navigator.vibrate(50);
    }
    return candidate;
  }, [showNotification, batchDefaultsRef, setPendingCards]);

  /** Remove one copy of a scanned candidate from the list (undo / correction). */
  const removeOneScanned = useCallback((candidate) => {
    setPendingCards(prev => {
      const i = prev.findIndex(c => isSameStack(c, candidate));
      if (i < 0) return prev;
      if (prev[i].quantity > 1) {
        const updated = [...prev];
        updated[i] = { ...updated[i], quantity: updated[i].quantity - 1 };
        return updated;
      }
      return prev.filter((_, k) => k !== i);
    });
  }, [setPendingCards]);

  // ─── Auto-Scan ────────────────────────────────────────────
  const autoScan = useAutoScan({
    cameraIsActive: camera.isActive,
    isProcessing: detection.isProcessing,
    detectSingleFrame: detection.detectSingleFrame,
    captureFrame: camera.captureFrame,
    onCardDetected: handleCardDetected,
  });

  // ─── Snap Scan (tap to capture single frame) ──────────────
  // Feedback shown on the camera: 'scanning' → 'success' | 'fail' | 'duplicate'.
  //   result     detection result (card, confidence, alternatives)
  //   candidate  what was added to the list (for « Annuler » / correction)
  const [scanFeedback, setScanFeedback] = useState(null);
  const scanLockRef = useRef(false);       // a scan is running or just finished
  const lastAddedRef = useRef(null);       // { cardId, at } — same card twice in a row?
  const DUPLICATE_WINDOW = 3000;           // ms
  const COOLDOWN = 1000;                   // ms after a result before the next tap counts
  const vibrate = (pattern) => { try { navigator.vibrate?.(pattern); } catch { /* not supported */ } };

  // opts.handsFree (lot 8.1): started by the hands-free watcher — an empty
  // table ends silently. Returns the phase of the result.
  // « Trouver une carte » (onglet Cartes, téléphone): the next card scanned opens
  // its sheet in « Cartes » instead of being added.
  const [findMode, setFindModeState] = useState(false);
  const findModeRef = useRef(false);
  const setFindMode = useCallback((on) => { findModeRef.current = on; setFindModeState(on); }, []);

  const handleSnapScan = useCallback(async (opts) => {
    const handsFree = !!opts?.handsFree;
    if (!camera.isActive || scanLockRef.current) return null;
    scanLockRef.current = true;
    countScan('scans');
    setScanFeedback({ phase: 'scanning', at: Date.now() });
    vibrate(15);
    // Let the loading animation appear before the AI work starts.
    await new Promise(r => setTimeout(r, 60));
    let result = null;
    try {
      result = await detection.detectSingleFrame(camera.captureFrame, { explain: handsFree });
    } finally {
      // Short pause after each result: a reflex double tap does not scan again.
      setTimeout(() => { scanLockRef.current = false; }, COOLDOWN);
    }
    if (handsFree && result?.empty) {
      setScanFeedback(null);
      return 'empty';
    }
    if (findModeRef.current && result?.matched && result.cardData) {
      setScanFeedback(null);
      vibrate([40, 50, 40]);
      setFindMode(false);
      requestOpen({ kind: 'cardsFind', cardId: result.cardData.id });
      setActiveTab('cards');
      return 'found';
    }
    if (result && result.matched && isAccepted(result)) {
      // Same artwork in several sets: use the set chosen last time for it (printingChoice.js).
      const pick = rememberedPrinting(result.printings);
      if (pick && pick.id !== result.cardData.id) result = { ...result, cardData: pick };
      autoScan.setLastCardId(result.cardData.id);
      const last = lastAddedRef.current;
      if (last && last.cardId === result.cardData.id && Date.now() - last.at < DUPLICATE_WINDOW) {
        // Probably the same physical card scanned again: ask before adding.
        countScan('duplicate');
        setScanFeedback({ phase: 'duplicate', result, at: Date.now() });
        vibrate([30, 60, 30]);
        playScanSound('duplicate');
        return 'duplicate';
      }
      const candidate = handleCardDetected(result, { silent: true });
      lastAddedRef.current = { cardId: result.cardData.id, at: Date.now() };
      countScan('success');
      setScanFeedback({ phase: 'success', result, candidate, at: Date.now() });
      vibrate([40, 50, 40]);
      playScanSound('success');
      return 'success';
    } else if (result && result.matched) {
      // Doubtful: nothing is added, the user picks among the best candidates.
      countScan('uncertain');
      setScanFeedback({ phase: 'uncertain', result, at: Date.now() });
      vibrate([60, 40, 60]);
      playScanSound('uncertain');
      return 'uncertain';
    }
    countScan('fail');
    setScanFeedback({ phase: 'fail', at: Date.now() });
    vibrate(220);
    return 'fail';
  }, [camera.isActive, camera.captureFrame, detection, handleCardDetected, autoScan, setFindMode, setActiveTab]);

  // ─── Hands-free (lot 8.1): a new card put down and still is scanned ──
  const snapRef = useRef(handleSnapScan);
  useEffect(() => { snapRef.current = handleSnapScan; }, [handleSnapScan]);
  const hf = useHandsFree({ videoRef: camera.videoRef, cameraActive: camera.isActive, onFire: () => snapRef.current({ handsFree: true }) });
  // Hands-free and the timed auto scan exclude each other
  const toggleHandsFree = useCallback(() => {
    if (!hf.enabled && autoScan.autoScanEnabled) autoScan.toggleAutoScan();
    hf.toggle();
  }, [hf, autoScan]);
  const toggleAutoScan = useCallback(() => {
    if (!autoScan.autoScanEnabled && hf.enabled) hf.setEnabled(false);
    autoScan.toggleAutoScan();
  }, [hf, autoScan]);
  const handsFree = { ...hf, toggle: toggleHandsFree };

  // Current feedback, read by the handlers below (no side effects inside state updaters).
  const feedbackRef = useRef(null);
  const lastSuccessRef = useRef(null);
  useEffect(() => { feedbackRef.current = scanFeedback; }, [scanFeedback]);

  // « Annuler »: remove what the last scan added.
  const handleUndoScan = useCallback(() => {
    const f = feedbackRef.current;
    if (f?.candidate) removeOneScanned(f.candidate);
    countScan('undone');
    lastAddedRef.current = null;
    lastSuccessRef.current = null;
    setScanFeedback(null);
  }, [removeOneScanned]);

  // « Pas la bonne carte » / doubtful scan / other set: add the chosen card
  // (replacing the one the scan added, if any).
  const handleCorrectScan = useCallback((cardData) => {
    const f = feedbackRef.current;
    if (f?.candidate) removeOneScanned(f.candidate);
    // Remember the set chosen for an artwork printed in several sets.
    const printings = f?.result?.printings || [];
    rememberPrinting(printings, cardData.id);
    // The AI learns from the choice (not for another set of the same artwork: same picture).
    if (f?.result?.match && !printings.some(p => p.id === cardData.id)) {
      learnFromChoice(f.result.match, cardData.id).then(ok => { if (ok) countScan('learned'); });
    }
    const result = { ...(f?.result || {}), cardData, similarity: 1, accepted: true, matched: true, timestamp: Date.now() };
    countScan(f?.phase === 'uncertain' ? 'confirmed' : 'corrected');
    const candidate = handleCardDetected(result, { silent: true, exact: true });
    lastAddedRef.current = { cardId: cardData.id, at: Date.now() };
    setScanFeedback({ phase: 'success', result, candidate, corrected: true, at: Date.now() });
  }, [removeOneScanned, handleCardDetected]);

  // Same card again: the user confirms it is another copy.
  const handleConfirmDuplicate = useCallback(() => {
    const f = feedbackRef.current;
    if (!f?.result) { setScanFeedback(null); return; }
    const candidate = handleCardDetected(f.result, { silent: true });
    lastAddedRef.current = { cardId: f.result.cardData.id, at: Date.now() };
    setScanFeedback({ phase: 'success', result: f.result, candidate, at: Date.now() });
  }, [handleCardDetected]);

  // The result card stays on screen: after « non reconnue » / « même carte ? » it goes back to the last added card.
  useEffect(() => { if (scanFeedback?.phase === 'success') lastSuccessRef.current = scanFeedback; }, [scanFeedback]);
  // « Chercher » on the scanner: add a card the AI cannot read (damaged, promo…).
  const handleManualAdd = useCallback((cardData) => {
    const result = { cardData, similarity: 1, confidence: 1, matched: true, timestamp: Date.now() };
    countScan('manual');
    const candidate = handleCardDetected(result, { silent: true, exact: true });
    lastAddedRef.current = { cardId: cardData.id, at: Date.now() };
    setScanFeedback({ phase: 'success', result, candidate, corrected: true, at: Date.now() });
  }, [handleCardDetected]);

  // PC photos: the recognised cards go to the « À ajouter » list first
  // (same as the webcam), not straight into the collection.
  const handleAddToPending = useCallback((cardDataArray) => {
    const at = Date.now();
    cardDataArray.forEach((cardData, i) => {
      handleCardDetected({ cardData, similarity: 1, confidence: 1, matched: true, timestamp: at + i }, { silent: true });
    });
    const n = cardDataArray.length;
    if (n) showNotification(t('commun.carte_dans_la_liste_a_ajouter', { n }), 'success');
  }, [handleCardDetected, showNotification]);

  // Opening the manual search: the previous card's result disappears.
  const handleClearScan = useCallback(() => {
    lastSuccessRef.current = null;
    setScanFeedback(null);
  }, []);

  const handleDismissScan = useCallback(() => {
    setScanFeedback(f => (f?.phase === 'success' ? f : lastSuccessRef.current));
  }, []);

  // « À ajouter » list: quantity / condition / foil edited in place.
  const handleUpdatePending = useCallback((index, patch) => {
    setPendingCards(prev => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  }, [setPendingCards]);
  return {
    handleCardDetected, removeOneScanned,
    autoScan: { ...autoScan, toggleAutoScan },
    handsFree, scanFeedback, setScanFeedback, scanLockRef, lastAddedRef, DUPLICATE_WINDOW, COOLDOWN, vibrate,
    findMode, setFindMode, handleSnapScan, feedbackRef, lastSuccessRef,
    handleUndoScan, handleCorrectScan, handleConfirmDuplicate, handleManualAdd, handleAddToPending,
    handleClearScan, handleDismissScan, handleUpdatePending,
  };
}
