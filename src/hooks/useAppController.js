/**
 * Everything the app does, without any screen: collection, scan flow,
 * organisation, notifications, undo, export… Shared by the Android
 * interface (src/App.jsx) and the PC interface (src/desktop/).
 */
import { useState, useEffect, useRef } from 'react';
import { DEFAULT_BATCH } from '../lib/batchDefaults.js';
import { useCamera } from '../hooks/useCamera.js';
import { useCardDetection } from '../hooks/useCardDetection.js';
import useCollection from '../hooks/useCollection.js';
import useWishlist from '../hooks/useWishlist.js';
import useRecords from '../hooks/useRecords.js';
import { toCardmarket } from '../lib/conditions.js';

import { readLastTab } from '../lib/universe.js';
import { STORAGE_KEYS, loadFromStorage, usePersistedScanState } from './app/appStorage.js';
import { useNotifications, usePriceSummary } from './app/useNotifications.js';
import { useStartup } from './app/useStartup.js';
import { t } from '../lib/i18n.js';
import useNavigationState from './app/useNavigationState.js';
import useScanState from './app/useScanState.js';
import useSyncState from './app/useSyncState.js';
import useCollectionState from './app/useCollectionState.js';

export default function useAppController() {
  // ─── App State ─────────────────────────────────────────────

  // Scanning
  const [pendingCards, setPendingCards] = useState(() =>
    loadFromStorage(STORAGE_KEYS.PENDING_CARDS, [])
  );
  // Collection: one IndexedDB record per physical copy, shown as stacks
  const collection = useCollection();
  const { load: loadCollection } = collection;
  const scannedCards = collection.stacks;
  const wishlist = useWishlist();
  // Organisation (phase 4): storage boxes, decks, people, loans
  const boxes = useRecords('boxes');
  const decks = useRecords('decks');
  const people = useRecords('people');
  const loans = useRecords('loans');
  const trades = useRecords('trades');
  const matches = useRecords('matches');
  const org = { boxes, decks, people, loans, trades, matches, moveStack: collection.moveStack };
  const orgRef = useRef(org);
  orgRef.current = org;

  const { universe, universeRef, setUniverse, activeTab, setActiveTab, activeTabRef } = useNavigationState();
  const { notification, setNotification, showNotification, showNotificationRef, notificationTimeoutRef } = useNotifications();
  const { addEntries, handleExport } = useSyncState({ collection, wishlist, showNotificationRef, showNotification, scannedCards });

  // Scan settings

  // Batch defaults
  const [batchDefaults, setBatchDefaults] = useState(() =>
    (({ condition, ...d }) => ({ ...d, condition: toCardmarket(condition) }))(loadFromStorage(STORAGE_KEYS.BATCH_DEFAULTS, { ...DEFAULT_BATCH }))
  );

  // ─── Hooks ─────────────────────────────────────────────────
  const camera = useCamera();
  const detection = useCardDetection();
  // Stable functions of the hooks (memoized there), used by the callbacks below.
  const { isActive: cameraActive, startCamera } = camera;
  const { isLoading, setIsLoading, startupError, setStartupError, loadProgress, setLoadProgress, loadStage, setLoadStage } = useStartup({ loadCollection });

  // Restart camera when switching back to scan tab (video element was destroyed on unmount)
  const prevTabRef = useRef(activeTab);
  useEffect(() => {
    if (activeTab === 'scan' && prevTabRef.current !== 'scan' && cameraActive) {
      startCamera();
    }
    prevTabRef.current = activeTab;
  }, [activeTab, cameraActive, startCamera]);

  // ─── Notifications ─────────────────────────────────────────
  const currentPrices = usePriceSummary({ ready: collection.ready, scannedCards, wishItems: wishlist.items, showNotificationRef });

  // ─── Initialization ────────────────────────────────────────
  const hasShownRestoreNotification = useRef(false);

  // Show notification if state was restored from previous session
  useEffect(() => {
    if (!isLoading && !hasShownRestoreNotification.current) {
      // Lot 6 b: only when a « À ajouter » list was waiting (not at every start with a collection)
      const restoredCount = pendingCards.length;
      if (restoredCount > 0) {
        setTimeout(() => {
          showNotification(t('commun.liste_a_ajouter_retrouvee_carte_en', { n: restoredCount }), 'success');
        }, 500);
      }
      hasShownRestoreNotification.current = true;
    }
  }, [isLoading, pendingCards.length, showNotification]);

  // ─── State persistence ───────────────────────────────────
  usePersistedScanState(pendingCards, batchDefaults);

  // ─── Refs for use in callbacks without stale closures ──
  const batchDefaultsRef = useRef(batchDefaults);
  useEffect(() => { batchDefaultsRef.current = batchDefaults; }, [batchDefaults]);

  // ─── Scan flow (useScanState) ──────────────────────────────
  const {
    handleCardDetected, removeOneScanned, autoScan, handsFree, scanFeedback, setScanFeedback, scanLockRef, lastAddedRef,
    DUPLICATE_WINDOW, COOLDOWN, vibrate, findMode, setFindMode, handleSnapScan, feedbackRef, lastSuccessRef,
    handleUndoScan, handleCorrectScan, handleConfirmDuplicate, handleManualAdd, handleAddToPending,
    handleClearScan, handleDismissScan, handleUpdatePending,
  } = useScanState({ camera, detection, setPendingCards, batchDefaultsRef, showNotification, setActiveTab });

  // ─── Pending → collection, card management (useCollectionState) ──
  const {
    scanBatch, setScanBatch, undoScanBatch, targetPlace, toEntry, pendingRef,
    handleConfirmPending, handleConfirmAllPending, handleRemovePending, handleClearPending,
    handleUpdateCard, undo, setUndo, offerUndo, handleRemoveCard, handleRemoveCopy, handleDeleteStacks, handleClearAll,
    handleAddCardToExport, handleAddCopy, handleAddCopies, handleReceiveCards, handleQuickAdd, handleAddCardsToExport,
  } = useCollectionState({ collection, scannedCards, pendingCards, setPendingCards, orgRef, batchDefaultsRef, showNotification, addEntries });

  // ─── CSV Export (useSyncState) ─────────────────────────────

  return {
    scanBatch, setScanBatch, undoScanBatch,
    isLoading,
    startupError,
    continueWithoutScanner: () => setStartupError(null),
    setIsLoading,
    loadProgress,
    setLoadProgress,
    loadStage,
    setLoadStage,
    pendingCards,
    setPendingCards,
    collection,
    scannedCards,
    wishlist,
    boxes,
    decks,
    people,
    loans,
    trades,
    matches,
    org,
    orgRef,
    universe,
    setUniverse,
    universeRef,
    readLastTab,
    activeTab,
    setActiveTab,
    findMode,
    setFindMode,
    activeTabRef,
    notification,
    setNotification,
    batchDefaults,
    setBatchDefaults,
    camera,
    detection,
    prevTabRef,
    notificationTimeoutRef,
    currentPrices,
    showNotificationRef,
    showNotification,
    hasShownRestoreNotification,
    batchDefaultsRef,
    handleCardDetected,
    removeOneScanned,
    autoScan,
    handsFree,
    scanFeedback,
    setScanFeedback,
    scanLockRef,
    lastAddedRef,
    DUPLICATE_WINDOW,
    COOLDOWN,
    vibrate,
    handleSnapScan,
    feedbackRef,
    lastSuccessRef,
    handleUndoScan,
    handleCorrectScan,
    handleConfirmDuplicate,
    handleManualAdd,
    handleAddToPending,
    handleClearScan,
    handleDismissScan,
    handleUpdatePending,
    targetPlace,
    toEntry,
    pendingRef,
    handleConfirmPending,
    handleConfirmAllPending,
    handleRemovePending,
    handleClearPending,
    handleUpdateCard,
    undo,
    setUndo,
    offerUndo,
    handleRemoveCard,
    handleDeleteStacks,
    handleClearAll,
    handleAddCardToExport,
    handleAddCopy,
    handleAddCopies,
    handleReceiveCards,
    handleQuickAdd,
    handleRemoveCopy,
    handleAddCardsToExport,
    handleExport,
  };
}
