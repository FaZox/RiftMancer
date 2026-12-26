import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import PageLoading from './components/PageLoading.jsx';
const DecksTab = lazy(() => import('./components/organize/DecksTab.jsx'));
const QGTab = lazy(() => import('./components/jeux/QGTab.jsx'));
const LegendesTab = lazy(() => import('./components/jeux/LegendesTab.jsx'));
const MatchesView = lazy(() => import('./components/matches/MatchesView.jsx'));
import ErrorBoundary from './components/common/ErrorBoundary.jsx';
import StartupError from './components/common/StartupError.jsx';
import WhatsNew from './components/common/WhatsNew.jsx';
import AppShell from './components/AppShell.jsx';
import PhoneHub from './components/jeux/PhoneHub.jsx';
import { HUB_PAGES, rememberGamePage } from './lib/gameNavigation.js';
import BottomTabBar from './components/BottomTabBar.jsx';
import UniverseTopBar from './components/UniverseTopBar.jsx';
import CollectionBackdrop from './desktop/CollectionBackdrop.jsx';
import ToastNotification from './components/ToastNotification.jsx';
import { SplashGate } from './components/common/ForgeSplash.jsx';
import CollectionTab from './components/collection/CollectionTab.jsx';
import UndoBar from './components/UndoBar.jsx';
import LegendTipsHost from './components/jeux/LegendTips.jsx';
// The other tabs are loaded when first opened (smaller startup code).
const ScanTab = lazy(() => import('./components/scan/ScanTab.jsx'));
const CardsTab = lazy(() => import('./components/cards/CardsTab.jsx'));
const ValueTab = lazy(() => import('./components/value/ValueTab.jsx'));
const MetaTab = lazy(() => import('./components/jeux/MetaTab.jsx'));
const TournoiTab = lazy(() => import('./components/jeux/TournoiTab.jsx'));
const ActusTab = lazy(() => import('./components/jeux/ActusTab.jsx'));
const MoreTab = lazy(() => import('./components/more/MoreTab.jsx'));
import useAppController from './hooks/useAppController.js';

import UniverseVolet, { playVolet } from './components/common/UniverseVolet.jsx';

import ThresholdGate from './components/common/ThresholdGate.jsx';

import { setScanSource } from './lib/scanSource.js';
import { readLastTab, tabUniverse, TABS_MOBILE } from './lib/universe.js';

import { tickerMessages, nextEventLabel, readNextEvent } from './lib/arena.js';

import { getBanlist } from './lib/banlist.js';

import { useContentNotices } from './lib/contentNotices.js';

import { APP_VERSION } from './lib/appVersion.js';


import { buildDeckSheetHtml, printHtml } from './lib/deckSheet.js';

import { saveTextFile } from './lib/saveText.js';

import { isNative } from './lib/nativeAssets.js';

import { displayLanguage } from './lib/cardLocale.js';

import { getPrefs } from './lib/uiPrefs.js';

import ScoreCounter from './components/matches/ScoreCounter.jsx';

import { useLegends } from './components/matches/MatchesView.jsx';
import CompetTab from './components/jeux/CompetTab.jsx';
import GlobalSearch from './components/common/GlobalSearch.jsx';
import Welcome from './components/common/Welcome.jsx';
import { resolveStartIntent } from './lib/startIntent.js';
import ScanSummary from './components/common/ScanSummary.jsx';
import MomentsHost from './components/moments/MomentsHost.jsx';
import NoCards from './components/common/NoCards.jsx';
import { requestOpen, onRequest, takeRequest } from './lib/navRequest.js';
import { t, getLang } from './lib/i18n.js';
import { getMatcher } from './lib/cardMatcher.js';
import { readPlayStyle, writePlayStyle, needsStyleChoice, readStyleChoiceSeen, writeStyleChoiceSeen, subscribePlayStyle } from './lib/playStyle.js';
import PlayStyleChoice from './components/jeux/PlayStyleChoice.jsx';
import { useMonde, worldNewsItems } from './lib/worldSources.js';
import { notifyFromLayer, watchNotificationTaps } from './lib/actusNotify.js';
import { syncLoanReminders, watchLoanTaps } from './lib/loanReminders.js';

/** Android (phone) interface. The PC has its own: src/desktop/. */
export default function App() {
  const {
    isLoading,
    startupError,
    continueWithoutScanner,
    loadProgress,
    loadStage,
    pendingCards,
    scanBatch, setScanBatch, undoScanBatch,
    collection,
    scannedCards,
    wishlist,
    org,
    universe,
    setUniverse,
    universeRef,
    activeTab,
    setActiveTab,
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
    handleReceiveCards,
    handleQuickAdd,
    findMode,
    setFindMode,
    handleRemoveCopy,
    handleAddCardsToExport,
  } = useAppController();
  const [playStyle,setPlayStyle]=useState(()=>readPlayStyle()||'amis');
  const [styleChoice,setStyleChoice]=useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [quickCounter, setQuickCounter] = useState(null);
  useEffect(() => { if (activeTab !== 'table') setQuickCounter(null); }, [activeTab]);
  useEffect(() => { rememberGamePage(activeTab); }, [activeTab]);
  useEffect(()=>subscribePlayStyle(v=>setPlayStyle(v)),[]);
  const [moreVisit, setMoreVisit] = useState(0);
  const [searchMode, setSearchMode] = useState(null); // lot 6 e: 'search' | 'add' | null
  // L'univers actif se reflète sur <html> : [data-universe="jeux"] restyle tout (couleurs, typo)
  useEffect(() => {
    document.documentElement.dataset.universe = universe;
    document.documentElement.dataset.playStyle = playStyle;
  }, [universe,playStyle]);
  // Bascule d'univers avec le passage « Volet » : l'interface change quand l'écran est couvert
  const goUniverse = useCallback((to) => {
    if (to === universeRef.current) return;
    playVolet({
      to,
      onCovered: () => {
        setUniverse(to);
        setActiveTab(readLastTab(to) || (to === 'jeux' ? 'qg' : 'collection'));
        if(to==='jeux'&&needsStyleChoice(readPlayStyle())&&!readStyleChoiceSeen())setStyleChoice(true);
      },
    });
  }, [universeRef, setUniverse, setActiveTab]);
  useEffect(()=>{ if(universe==='jeux'&&needsStyleChoice(readPlayStyle())&&!readStyleChoiceSeen())setStyleChoice(true); },[universe]);
  // Ouvrir une page : si elle vit dans l'autre univers, on y passe d'abord (Volet)
  const [prepOpen, setPrepOpen] = useState(false); // « Préparer un tournoi » demandé depuis l'accueil
  const goPage = useCallback((p) => {
    const u = tabUniverse(p);
    const visit = () => {
      if (u === 'jeux' && !TABS_MOBILE.jeux.includes(p) && !HUB_PAGES.includes(p)) {
        requestOpen({ kind: 'more', id: p });
        setActiveTab('more');
      } else setActiveTab(p);
    };
    if (u && u !== universeRef.current) {
      playVolet({ to: u, onCovered: () => { setUniverse(u); visit(); } });
    } else visit();
  }, [universeRef, setUniverse, setActiveTab]);
  /** Feuille de deck : fichier enregistré sur le téléphone, impression ailleurs. */
  const saveDeckSheet = async (deck) => {
    let player = '';
    try { player = localStorage.getItem('rb.playerName') || ''; } catch { /* ignore */ }
    const html = buildDeckSheetHtml(deck, { playerName: player, language: displayLanguage() === 'French' ? 'French' : 'English' });
    if (!isNative) { printHtml(html); return; }
    try {
      const where = await saveTextFile(`${deck.name.replace(/[\\/:*?"<>|]+/g, '_') || 'deck'}-feuille.html`, html, 'text/html');
      showNotification(t('decks.feuille_enregistree', { where }), 'success');
    } catch (err) { showNotification(err.message, 'error'); }
  };
  const start = (intent) => {
    const target = resolveStartIntent(intent);
    if (!target) return;
    if (target.style) { writePlayStyle(target.style); writeStyleChoiceSeen(); setStyleChoice(false); }
    setUniverse(target.universe);
    setActiveTab(target.page);
    if (target.action === 'add') setSearchMode('add');
  };
  // Bandeau « EN DIRECT » du QG Jeux (sources locales uniquement)
  const notices = useContentNotices();
  const monde = useMonde();
  // Nouvelle banlist / règles reçues du PC : notification Android (PLAN-actus.md § 6.10)
  useEffect(() => { notifyFromLayer(monde?.news?.items); }, [monde]);
  const newsItems = useMemo(() => worldNewsItems(monde, { lang: getLang() }), [monde]);   // PLAN-actus.md § 6.9
  const ticker = useMemo(() => tickerMessages({
    ban: getBanlist(), notices, version: APP_VERSION, decks: org.decks.items, matches: org.matches.items, news: newsItems,
  }), [notices, org.decks.items, org.matches.items, newsItems, isLoading]); // eslint-disable-line react-hooks/exhaustive-deps -- isLoading : catalogue prêt
  // « ● J-5 » de la barre Arène (prochaine soirée mémorisée sur l'appareil)
  const live = useMemo(() => nextEventLabel(readNextEvent(undefined, playStyle)), [activeTab, playStyle]); // eslint-disable-line react-hooks/exhaustive-deps
  const legends = useLegends();
  useEffect(() => watchNotificationTaps(), []);
  // Emprunts (Bourse du Cercle) : rappels « à rendre » programmés, un toucher ouvre Prêts
  useEffect(() => watchLoanTaps(() => { requestOpen({ kind: 'more', id: 'loans' }); setActiveTab('more'); }), [setActiveTab]);
  useEffect(() => { if (!isLoading) syncLoanReminders(org); }, [isLoading, org.loans.items, org.people.byId, org.decks.byId]); // eslint-disable-line react-hooks/exhaustive-deps
  // « Voir dans Cartes » (global search, Progression): the tab takes the request when it shows
  useEffect(() => onRequest((r) => {
    if (r.kind === 'deck') goPage('decks');
    if (r.kind === 'cards') goPage('cards');
    if (r.kind === 'more') { if (HUB_PAGES.includes(r.id)) { takeRequest('more'); setActiveTab(r.id); } else setActiveTab('more'); } // ♥ Souhaits de la Collection, « Plus » de l'en-tête, etc.
    if (r.kind === 'page') { takeRequest('page'); setPrepOpen(!!r.prep); goPage(r.id); } // Actus (téléphone) : Decks, QG
    if (r.kind === 'scanPage') { setBatchDefaults(d => ({ ...d, target: `box:${r.id}` })); setActiveTab('scan'); } // page d'un classeur (ScanTab prend la demande)
  }), [goPage, setActiveTab, setBatchDefaults]);
  // « Trouver une carte » ends when you leave the scanner
  useEffect(() => { if (activeTab !== 'scan' && findMode) setFindMode(false); }, [activeTab, findMode, setFindMode]);


  // Écran d'ouverture « Le Seuil » téléphone (PLAN-mobile-univers.md § 2) : après le choix, on pose l'univers et sa page d'accueil
  const thresholdC = useMemo(() => ({
    isLoading, startupError, collection, scannedCards, decks: org.decks, matches: org.matches, universeRef,
  }), [isLoading, startupError, collection, scannedCards, org.decks, org.matches, universeRef]);
  const goThreshold = useCallback((u) => {
    setUniverse(u);
    setActiveTab(readLastTab(u) || (u === 'jeux' ? 'qg' : 'collection'));
    if(u==='jeux'&&needsStyleChoice(readPlayStyle())&&!readStyleChoiceSeen())setStyleChoice(true);
  }, [setUniverse, setActiveTab]);

  // ─── Render ────────────────────────────────────────────────
  if (isLoading) return <SplashGate isLoading progress={loadProgress} stage={loadStage} />;
  if (startupError) return <SplashGate isLoading={false}><StartupError error={startupError} onContinue={continueWithoutScanner} /></SplashGate>;

  return (
    <SplashGate isLoading={false}>
    <AppShell>
      <WhatsNew />
      <Welcome copies={collection.totalCopies} pending={pendingCards.length} onIntent={start} onVisibility={setWelcomeOpen}
        onPair={() => { requestOpen({ kind: 'setting', id: 'sync' }); setActiveTab('more'); }} />
      <UniverseVolet />
      <ThresholdGate c={thresholdC} mobile onNavigate={goThreshold} />
      <GlobalSearch open={!!searchMode} mode={searchMode || 'search'} onOpen={setSearchMode} onClose={() => setSearchMode(null)}
        scannedCards={scannedCards} wishlist={wishlist} org={org} collection={collection} onAddCopy={handleAddCopy}
        language={batchDefaults.language} notify={showNotification}
        navigate={(page, opts = {}) => {
          if (tabUniverse(page) === 'jeux' || ['collection', 'cards', 'value', 'scan'].includes(page)) { goPage(page); return; }
          if (page === 'settings') requestOpen({ kind: 'setting', id: opts.setting });
          else requestOpen({ kind: 'more', id: page, box: opts.box });
          setActiveTab('more');
        }} />
      {/* Fond de l'univers Collection : aurore + hexagones, sans poussière d'or sur téléphone (PLAN-mobile-univers.md § 3) */}
      {universe === 'collection' && <CollectionBackdrop dust={false} />}
      {/* Barre du haut : univers + bascule (cachée pendant le scan caméra, comme la barre du bas) */}
      {!(activeTab === 'scan' && camera.isActive) && (
        <UniverseTopBar universe={universe} onSwitch={goUniverse} onSearch={() => setSearchMode('search')} live={live} ticker={ticker} playStyle={playStyle} />
      )}
      {/* PC: navigation on the left (the bottom bar is for phones) */}
      {/* Tab content */}
      <div className="flex-1 flex flex-col min-h-0">
        <NoCards onSync={() => { requestOpen({ kind: 'setting', id: 'sync' }); setActiveTab('more'); }} />
        <ErrorBoundary key={activeTab} where={activeTab} page>
        <Suspense fallback={<PageLoading />}>
        {activeTab === 'scan' && findMode && (
          <div role="status" className="flex-shrink-0 flex items-center gap-2 px-4 py-2 bg-gold-500/15 border-b border-gold-500/40 text-[13px] text-gold-400">
            <span className="flex-1">{t('commun.trouver_une_carte_scannez_la_sa')}</span>
            <button onClick={() => { setFindMode(false); setActiveTab('cards'); }} className="min-h-[44px] px-2 font-semibold underline">{t('collection.annuler')}</button>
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
            notify={showNotification}
            org={org}
            onAddCopy={handleAddCopy}
            onReceiveCards={handleReceiveCards}
            onAddCopies={handleAddCopies}
            onRemoveCopy={handleRemoveCopy}
            onUpdateCard={handleUpdateCard}
            defaultLanguage={batchDefaults.language}
            onOpenScan={(_item, label) => { setScanSource(label); setBatchDefaults(d => ({ ...d, burst: true })); setActiveTab('scan'); }}
          />
        )}

        {activeTab === 'decks' && (
          <DecksTab collection={collection} org={org} wishlist={wishlist} onAddCopy={handleAddCopy} showNotification={showNotification}
            onAddCopies={handleAddCopies} onRemoveCopy={handleRemoveCopy} onUpdateCard={handleUpdateCard} defaultLanguage={batchDefaults.language} />
        )}

        {activeTab === 'qg' && (
          <QGTab org={org} copies={collection.copies} collection={collection} notify={showNotification}
            onLaunch={deck => { setQuickCounter({ deck }); setActiveTab('table'); }}
            onPdf={saveDeckSheet}
            onCreateDeck={(legendId = null) => { const d = org.decks.save({ name: `${t('matchs.deck_2')} ${org.decks.items.length + 1}`, legendId, championId: null, cards: [], note: '', format: getPrefs().gameFormat || 'standard' }); requestOpen({ kind: 'deck', id: d.id }); setActiveTab('decks'); }}
            onRecordMatch={() => setActiveTab('table')} onNavigate={goPage} />
        )}
        {activeTab === 'legendes' && <PhoneHub hub="meta" page={activeTab} onNavigate={goPage}><LegendesTab ownedNames={org.decks.items.filter(d=>!d.deleted&&d.legendId).map(d=>getMatcher().getCardData(d.legendId)?.tags?.at(-1)).filter(Boolean)} /></PhoneHub>}

        {activeTab === 'matches' && (
          <PhoneHub hub="jouer" page={activeTab} onNavigate={goPage}>
            <div className="relative flex-1 min-h-0 flex flex-col">
              <MatchesView org={org} showNotification={showNotification} counterButton={false} />
            </div>
          </PhoneHub>
        )}
        {activeTab === 'tournois' && (
          <PhoneHub hub="jouer" page={activeTab} onNavigate={goPage}>
            <TournoiTab org={org} showNotification={showNotification} />
          </PhoneHub>
        )}
        {activeTab === 'compet' && (
          <PhoneHub hub="jouer" page={activeTab} onNavigate={goPage}>
            <div className="p-3"><CompetTab key={prepOpen ? 'prep' : ''} org={org} openPrep={prepOpen} onPdf={saveDeckSheet} onNavigate={goPage} /></div>
          </PhoneHub>
        )}
        {activeTab === 'meta' && (
          <PhoneHub hub="meta" page={activeTab} onNavigate={goPage}>
            <MetaTab playStyle={playStyle} org={org} scannedCards={scannedCards} wishlist={wishlist} showNotification={showNotification} />
          </PhoneHub>
        )}
        {activeTab === 'actus' && (
          <PhoneHub hub="meta" page={activeTab} onNavigate={goPage}>
            <ActusTab org={org} wishlist={wishlist} showNotification={showNotification} />
          </PhoneHub>
        )}

        {activeTab === 'table' && (
          <ScoreCounter deckStore={org.decks} matches={org.matches.items} legends={legends}
            quick={!!quickCounter} defaultDeckId={quickCounter?.deck?.id} defaultMyLegendId={quickCounter?.deck?.legendId}
            onSave={async (m) => { await org.matches.saveConfirmed(m); showNotification(t('commun.match_enregistre'), 'success'); }}
            onClose={() => { setQuickCounter(null); setActiveTab(readLastTab('jeux') || 'qg'); }} />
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
            key={moreVisit}
            universe={universe}
            onOpenScan={(_item, label) => { setScanSource(label); setBatchDefaults(d => ({ ...d, burst: true })); setActiveTab('scan'); }}
            playStyle={playStyle}
            scannedCards={scannedCards}
            collection={collection}
            org={org}
            wishlist={wishlist}
            onAddCopy={handleAddCopy}
            onRemoveCopy={handleRemoveCopy}
            onUpdateCard={handleUpdateCard}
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
        playStyle={playStyle}
        onTabChange={(id) => {
          // The Scanner button of the bar also scans when the scanner is already open.
          if (id === 'scan' && activeTab === 'scan') handleSnapScan();
          // « Plus » touché depuis une de ses pages : retour à la liste
          else if (id === 'more' && activeTab === 'more') setMoreVisit(n => n + 1);
          else goPage(id);
        }}
        scannedCount={collection.totalCopies}
      />}

      {/* Toast */}
      {styleChoice&&!welcomeOpen&&<PlayStyleChoice mobile onDone={(v)=>{writePlayStyle(v);setPlayStyle(v);writeStyleChoiceSeen();setStyleChoice(false);}} />}
      <MomentsHost copies={collection.copies} matches={org.matches.items} />
      <LegendTipsHost layout="mobile" style={playStyle} org={org} scannedCards={scannedCards} wishlist={wishlist} notify={showNotification}
        onAddCopy={handleAddCopy} onAddCopies={handleAddCopies} onRemoveCopy={handleRemoveCopy} onUpdateCard={handleUpdateCard}
        defaultLanguage={batchDefaults.language} onOpenDeck={(id, opts = {}) => { const d = opts.create ? org.decks.save({ name: `${t('matchs.deck_2')} ${org.decks.items.length + 1}`, legendId: opts.legendId || id, championId: null, cards: [], note: '', format: getPrefs().gameFormat || 'standard' }) : null; requestOpen({ kind: 'deck', id: d?.id || id }); setActiveTab('decks'); }} />
      <ScanSummary batch={scanBatch} org={org} wishlist={wishlist} onClose={() => setScanBatch(null)} onUndo={undoScanBatch} />
      <ToastNotification />
      <UndoBar undo={undo} onClose={() => setUndo(null)} />
    </AppShell>
    </SplashGate>
  );
}
