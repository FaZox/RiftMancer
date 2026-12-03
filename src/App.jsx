import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import PageLoading from './components/PageLoading.jsx';
const DecksTab = lazy(() => import('./components/organize/DecksTab.jsx'));
const QGTab = lazy(() => import('./components/jeux/QGTab.jsx'));
const MatchesView = lazy(() => import('./components/matches/MatchesView.jsx'));
import ErrorBoundary from './components/common/ErrorBoundary.jsx';
import StartupError from './components/common/StartupError.jsx';
import WhatsNew from './components/common/WhatsNew.jsx';
import AppShell from './components/AppShell.jsx';
import BottomTabBar from './components/BottomTabBar.jsx';
import UniverseTopBar from './components/UniverseTopBar.jsx';
import CollectionBackdrop from './desktop/CollectionBackdrop.jsx';
import ToastNotification from './components/ToastNotification.jsx';
import { SplashGate } from './components/common/ForgeSplash.jsx';
import CollectionTab from './components/collection/CollectionTab.jsx';
import UndoBar from './components/UndoBar.jsx';
// The other tabs are loaded when first opened (smaller startup code).
const ScanTab = lazy(() => import('./components/scan/ScanTab.jsx'));
const CardsTab = lazy(() => import('./components/cards/CardsTab.jsx'));
const ValueTab = lazy(() => import('./components/value/ValueTab.jsx'));
const MoreTab = lazy(() => import('./components/more/MoreTab.jsx'));
import useAppController from './hooks/useAppController.js';

import UniverseVolet, { playVolet } from './components/common/UniverseVolet.jsx';

import ThresholdGate from './components/common/ThresholdGate.jsx';

import { readLastTab, tabUniverse } from './lib/universe.js';

import { tickerMessages, nextEventLabel, readNextEvent } from './lib/arena.js';

import { getBanlist } from './lib/banlist.js';

import { useContentNotices } from './lib/contentNotices.js';

import { APP_VERSION } from './lib/appVersion.js';

import { withDeckVersion } from './lib/deckVersions.js';

import { buildDeckSheetHtml } from './lib/deckSheet.js';

import { saveTextFile } from './lib/saveText.js';

import { isNative } from './lib/nativeAssets.js';

import { displayLanguage } from './lib/cardLocale.js';

import ScoreCounter from './components/matches/ScoreCounter.jsx';

import { useLegends } from './components/matches/MatchesView.jsx';
import GlobalSearch from './components/common/GlobalSearch.jsx';
import Welcome from './components/common/Welcome.jsx';
import NoCards from './components/common/NoCards.jsx';
import { requestOpen, onRequest, takeRequest } from './lib/navRequest.js';
import { tx, getLang } from './lib/i18n.js';
import { useMonde, worldNewsItems } from './lib/worldSources.js';

/** Android (phone) interface. The PC has its own: src/desktop/. */
export default function App() {
  const {
    isLoading,
    startupError,
    continueWithoutScanner,
    loadProgress,
    loadStage,
    pendingCards,
    collection,
    scannedCards,
    wishlist,
    org,
    universe,
    setUniverse,
    universeRef,
    activeTab,
    setActiveTab,
    notification,
    batchDefaults,
    setBatchDefaults,
    camera,
    detection,
    showNotification,
    autoScan,
    handsFree,
    scanFeedback,
    handleSnapScan,
    handleUndoScan,
    handleCorrectScan,
    handleConfirmDuplicate,
    handleManualAdd,
    handleClearScan,
    handleDismissScan,
    handleUpdatePending,
    handleConfirmPending,
    handleConfirmAllPending,
    handleRemovePending,
    handleClearPending,
    handleUpdateCard,
    undo,
    setUndo,
    handleAddCardToExport,
    handleAddCopy,
    handleAddCopies,
    handleQuickAdd,
    findMode,
    setFindMode,
    handleRemoveCopy,
    handleAddCardsToExport,
  } = useAppController();
  const [searchMode, setSearchMode] = useState(null); // lot 6 e: 'search' | 'add' | null
  // L'univers actif se reflète sur <html> : [data-universe="jeux"] restyle tout (couleurs, typo)
  useEffect(() => {
    document.documentElement.dataset.universe = universe;
  }, [universe]);
  // Bascule d'univers avec le passage « Volet » : l'interface change quand l'écran est couvert
  const goUniverse = useCallback((to) => {
    if (to === universeRef.current) return;
    playVolet({
      to,
      onCovered: () => {
        setUniverse(to);
        setActiveTab(readLastTab(to) || (to === 'jeux' ? 'qg' : 'collection'));
      },
    });
  }, [universeRef, setUniverse, setActiveTab]);
  // Ouvrir une page : si elle vit dans l'autre univers, on y passe d'abord (Volet)
  const goPage = useCallback((p) => {
    const u = tabUniverse(p);
    if (u && u !== universeRef.current) {
      playVolet({ to: u, onCovered: () => { setUniverse(u); setActiveTab(p); } });
    } else setActiveTab(p);
  }, [universeRef, setUniverse, setActiveTab]);
  // Bandeau « EN DIRECT » du QG Jeux (sources locales uniquement)
  const notices = useContentNotices();
  const monde = useMonde();
  const newsItems = useMemo(() => worldNewsItems(monde, { lang: getLang() }), [monde]);   // PLAN-actus.md § 6.9
  const ticker = useMemo(() => tickerMessages({
    ban: getBanlist(), notices, version: APP_VERSION, decks: org.decks.items, matches: org.matches.items, news: newsItems,
  }), [notices, org.decks.items, org.matches.items, newsItems]);
  // « ● J-5 » de la barre Arène (prochaine soirée mémorisée sur l'appareil)
  const live = useMemo(() => nextEventLabel(readNextEvent()), [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps
  const legends = useLegends();
  // « Voir dans Cartes » (global search, Progression): the tab takes the request when it shows
  useEffect(() => onRequest((r) => {
    if (r.kind === 'cards') goPage('cards');
    if (r.kind === 'more') setActiveTab('more'); // ♥ Souhaits de la Collection, « Plus » de l'en-tête, etc.
    if (r.kind === 'page') { takeRequest('page'); goPage(r.id); } // Actus (téléphone) : Decks, QG
  }), [goPage, setActiveTab]);
  // « Trouver une carte » ends when you leave the scanner
  useEffect(() => { if (activeTab !== 'scan' && findMode) setFindMode(false); }, [activeTab, findMode, setFindMode]);


  // Écran d'ouverture « Le Seuil » téléphone (PLAN-mobile-univers.md § 2) : après le choix, on pose l'univers et sa page d'accueil
  const thresholdC = useMemo(() => ({
    isLoading, startupError, collection, scannedCards, decks: org.decks, matches: org.matches, universeRef,
  }), [isLoading, startupError, collection, scannedCards, org.decks, org.matches, universeRef]);
  const goThreshold = useCallback((u) => {
    setUniverse(u);
    setActiveTab(readLastTab(u) || (u === 'jeux' ? 'qg' : 'collection'));
  }, [setUniverse, setActiveTab]);

  // ─── Render ────────────────────────────────────────────────
  if (isLoading) return <SplashGate isLoading progress={loadProgress} stage={loadStage} />;
  if (startupError) return <SplashGate isLoading={false}><StartupError error={startupError} onContinue={continueWithoutScanner} /></SplashGate>;

  return (
    <SplashGate isLoading={false}>
    <AppShell>
      <WhatsNew />
      <Welcome copies={collection.totalCopies} pending={pendingCards.length}
        onPair={() => { requestOpen({ kind: 'setting', id: 'sync' }); setActiveTab('more'); }} />
      <UniverseVolet />
      <ThresholdGate c={thresholdC} mobile onNavigate={goThreshold} />
      <GlobalSearch open={!!searchMode} mode={searchMode || 'search'} onOpen={setSearchMode} onClose={() => setSearchMode(null)}
        scannedCards={scannedCards} wishlist={wishlist} org={org} collection={collection} onAddCopy={handleAddCopy}
        language={batchDefaults.language} notify={showNotification}
        navigate={(page, opts = {}) => {
          if (['collection', 'cards', 'value', 'decks', 'scan', 'qg', 'matches', 'table'].includes(page)) { goPage(page); return; }
          if (page === 'settings') requestOpen({ kind: 'setting', id: opts.setting });
          else requestOpen({ kind: 'more', id: page });
          setActiveTab('more');
        }} />
      {/* Fond de l'univers Collection : aurore + hexagones, sans poussière d'or sur téléphone (PLAN-mobile-univers.md § 3) */}
      {universe === 'collection' && <CollectionBackdrop dust={false} />}
      {/* Barre du haut : univers + bascule (cachée pendant le scan caméra, comme la barre du bas) */}
      {!(activeTab === 'scan' && camera.isActive) && (
        <UniverseTopBar universe={universe} onSwitch={goUniverse} onSearch={() => setSearchMode('search')} live={live} ticker={ticker} />
      )}
      {/* PC: navigation on the left (the bottom bar is for phones) */}
      {/* Tab content */}
      <div className="flex-1 flex flex-col min-h-0">
        <NoCards onSync={() => { requestOpen({ kind: 'setting', id: 'sync' }); setActiveTab('more'); }} />
        <ErrorBoundary key={activeTab} where={activeTab} page>
        <Suspense fallback={<PageLoading />}>
        {activeTab === 'scan' && findMode && (
          <div role="status" className="flex-shrink-0 flex items-center gap-2 px-4 py-2 bg-gold-500/15 border-b border-gold-500/40 text-[13px] text-gold-400">
            <span className="flex-1">{tx('Trouver une carte : scannez-la, sa fiche s’ouvre dans Cartes (rien n’est ajouté).')}</span>
            <button onClick={() => { setFindMode(false); setActiveTab('cards'); }} className="min-h-[44px] px-2 font-semibold underline">{tx('Annuler')}</button>
          </div>
        )}
        {activeTab === 'scan' && (
          <ScanTab
            camera={camera}
            detection={detection}
            onSnapScan={handleSnapScan}
            scanFeedback={scanFeedback}
            onUndoScan={handleUndoScan}
            onCorrectScan={handleCorrectScan}
            onConfirmDuplicate={handleConfirmDuplicate}
            onDismissScan={handleDismissScan}
            onUpdatePending={handleUpdatePending}
            onManualAdd={handleManualAdd}
            onClearScan={handleClearScan}
            pendingCards={pendingCards}
            onConfirmPending={handleConfirmPending}
            onConfirmAllPending={handleConfirmAllPending}
            onRemovePending={handleRemovePending}
            onClearPending={handleClearPending}
            onAddCardToExport={handleAddCardToExport}
            onAddCardsToExport={handleAddCardsToExport}
            showNotification={showNotification}
            batchDefaults={batchDefaults}
            onUpdateDefaults={setBatchDefaults}
            org={org}
            copies={collection.copies}
            autoScanEnabled={autoScan.autoScanEnabled}
            onToggleAutoScan={autoScan.toggleAutoScan}
            handsFree={handsFree}
            scannedCards={scannedCards}
            wishlist={wishlist}
            onAddCopy={handleAddCopy}
            onAddCopies={handleAddCopies}
            onRemoveCopy={handleRemoveCopy}
            onUpdateCard={handleUpdateCard}
          />
        )}

        {activeTab === 'collection' && (
          <CollectionTab
            scannedCards={scannedCards}
            copies={collection.copies}
            wishlist={wishlist}
            org={org}
            onAddCopy={handleAddCopy}
            onAddCopies={handleAddCopies}
            onRemoveCopy={handleRemoveCopy}
            onUpdateCard={handleUpdateCard}
            defaultLanguage={batchDefaults.language}
          />
        )}

        {activeTab === 'decks' && (
          <DecksTab collection={collection} org={org} wishlist={wishlist} onAddCopy={handleAddCopy} showNotification={showNotification} />
        )}

        {activeTab === 'qg' && (
          <QGTab org={org}
            onLaunch={() => setActiveTab('table')}
            onPdf={async (deck) => {
              let player = '';
              try { player = localStorage.getItem('rb.playerName') || ''; } catch { /* ignore */ }
              const html = buildDeckSheetHtml(deck, { playerName: player, language: displayLanguage() === 'French' ? 'French' : 'English' });
              if (isNative) {
                try {
                  const where = await saveTextFile(`${deck.name.replace(/[\\/:*?"<>|]+/g, '_') || 'deck'}-feuille.html`, html, 'text/html');
                  showNotification(tx('Feuille enregistrée : {where}', { where }), 'success');
                } catch (err) { showNotification(err.message, 'error'); }
              }
            }}
            onCreateDeck={() => { const d = org.decks.save({ name: `${tx('Deck')} ${org.decks.items.length + 1}`, legendId: null, championId: null, cards: [], note: '', format: 'standard' }); requestOpen({ kind: 'deck', id: d.id }); setActiveTab('decks'); }}
            onRecordMatch={() => setActiveTab('table')} />
        )}

        {activeTab === 'matches' && (
          <div className="relative flex-1 min-h-0 flex flex-col">
            <h1 className="h-title text-[22px] px-4 pt-5 pb-1 flex-shrink-0">{tx('Matchs')}</h1>
            <MatchesView org={org} showNotification={showNotification} counterButton={false} />
          </div>
        )}

        {activeTab === 'table' && (
          <ScoreCounter decks={org.decks.items} matches={org.matches.items} legends={legends}
            defaultDeckId={null} defaultMyLegendId={null} defaultOppLegendId={null}
            onSave={(m) => { org.matches.save(withDeckVersion(m, org.decks)); showNotification(tx('Match enregistré'), 'success'); }}
            onClose={() => setActiveTab(readLastTab('jeux') || 'qg')} />
        )}

        {activeTab === 'value' && (
          <ValueTab scannedCards={scannedCards} wishlist={wishlist} org={org} onAddCopy={handleAddCopy}
            onAddCopies={handleAddCopies} onRemoveCopy={handleRemoveCopy} onUpdateCard={handleUpdateCard}
            defaultLanguage={batchDefaults.language} />
        )}

        {activeTab === 'cards' && (
          <CardsTab scannedCards={scannedCards} wishlist={wishlist} org={org} onAddCopy={handleAddCopy}
            onAddCopies={handleAddCopies} onRemoveCopy={handleRemoveCopy} onUpdateCard={handleUpdateCard} onQuickAdd={handleQuickAdd} notify={showNotification}
            defaultLanguage={batchDefaults.language}
            onFind={() => { setFindMode(true); setActiveTab('scan'); }} />
        )}

        {activeTab === 'more' && (
          <MoreTab
            universe={universe}
            scannedCards={scannedCards}
            collection={collection}
            org={org}
            wishlist={wishlist}
            onAddCopy={handleAddCopy}
            onAddCopies={handleAddCopies}
            defaultLanguage={batchDefaults.language}
            showNotification={showNotification}
            settingsProps={{
              batchDefaults,
              onUpdateDefaults: setBatchDefaults,
            }}
          />
        )}
        </Suspense>
        </ErrorBoundary>
      </div>

      {/* Bottom navigation — hidden while scanning, for a bigger camera */}
      {!(activeTab === 'scan' && camera.isActive) && <BottomTabBar
        activeTab={activeTab}
        universe={universe}
        onTabChange={(id) => {
          // The Scanner button of the bar also scans when the scanner is already open.
          if (id === 'scan' && activeTab === 'scan') handleSnapScan();
          else goPage(id);
        }}
        scannedCount={collection.totalCopies}
      />}

      {/* Toast */}
      <ToastNotification notification={notification} />
      <UndoBar undo={undo} onClose={() => setUndo(null)} />
    </AppShell>
    </SplashGate>
  );
}
