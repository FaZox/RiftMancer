import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PageLoading from '../components/PageLoading.jsx';
import ErrorBoundary from '../components/common/ErrorBoundary.jsx';
import StartupError from '../components/common/StartupError.jsx';
import WhatsNew from '../components/common/WhatsNew.jsx';
import useAppController from '../hooks/useAppController.js';
import { SplashGate } from '../components/common/ForgeSplash.jsx';
import ToastNotification from '../components/ToastNotification.jsx';
import UndoBar from '../components/UndoBar.jsx';
import CollectionTopBar from './CollectionTopBar.jsx';
import CollectionStatusBar from './CollectionStatusBar.jsx';
import CollectionBackdrop from './CollectionBackdrop.jsx';
import CollectionCelebration from './CollectionCelebration.jsx';
import useCollectionSummary from '../hooks/useCollectionSummary.js';

import UniverseVolet, { playVolet } from '../components/common/UniverseVolet.jsx';

import ThresholdGate from '../components/common/ThresholdGate.jsx';

import { readLastTab, tabUniverse } from '../lib/universe.js';

import { nextEventLabel, readNextEvent, tickerMessages } from '../lib/arena.js';

import { getBanlist } from '../lib/banlist.js';

import { useContentNotices } from '../lib/contentNotices.js';

import { APP_VERSION } from '../lib/appVersion.js';

import { buildDeckSheetHtml, printHtml } from '../lib/deckSheet.js';

import { displayLanguage } from '../lib/cardLocale.js';

import { getPrefs } from '../lib/uiPrefs.js';

import { withDeckVersion } from '../lib/deckVersions.js';

import ScoreCounter from '../components/matches/ScoreCounter.jsx';

import { useLegends } from '../components/matches/MatchesView.jsx';

import CollectionPage from './pages/CollectionPage.jsx';
import GlobalSearch from '../components/common/GlobalSearch.jsx';
import Welcome from '../components/common/Welcome.jsx';
import NoCards from '../components/common/NoCards.jsx';
import ShortcutsDialog from '../components/common/ShortcutsDialog.jsx';
import { keyToAction, isTyping } from '../lib/shortcuts.js';
import { onRequest, requestOpen, takeRequest } from '../lib/navRequest.js';
import { tx, getLang } from '../lib/i18n.js';
import { useMonde, worldNewsItems } from '../lib/worldSources.js';
// The other pages are loaded when first opened (smaller startup code).
const WishlistPage = lazy(() => import('./pages/WishlistPage.jsx'));
const ScanPage = lazy(() => import('./pages/ScanPage.jsx'));
const DecksPage = lazy(() => import('./pages/DecksPage.jsx'));
const CardsPage = lazy(() => import('./pages/CardsPage.jsx'));
const ValuePage = lazy(() => import('./pages/ValuePage.jsx'));
const MatchesView = lazy(() => import('../components/matches/MatchesView.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));
const BoxesPage = lazy(() => import('./pages/OrganizePages.jsx').then(m => ({ default: m.BoxesPage })));
const LoansPage = lazy(() => import('./pages/OrganizePages.jsx').then(m => ({ default: m.LoansPage })));
const TradesPage = lazy(() => import('./pages/OrganizePages.jsx').then(m => ({ default: m.TradesPage })));
const ArenaShell = lazy(() => import('./ArenaShell.jsx'));
const ArenaQG = lazy(() => import('./pages/ArenaQG.jsx'));

// PLAN-jeux-pages.md § 1 : les 5 pages de l'univers Jeux (maquettes jeux/arene-pages.html)
const TournoisPage = lazy(() => import('./pages/jeux/TournoisPage.jsx'));
const MetaPage = lazy(() => import('./pages/jeux/MetaPage.jsx'));
const ActusPage = lazy(() => import('./pages/jeux/ActusPage.jsx'));
const CodexPage = lazy(() => import('./pages/jeux/CodexPage.jsx'));
const CerclePage = lazy(() => import('./pages/jeux/CerclePage.jsx'));

/**
 * PC interface (the Android one is src/App.jsx). Same data and logic
 * (useAppController), its own navigation and screens for mouse and big screens.
 * Two universes (PLAN-jeux-arene.md): 'collection' shows CollectionTopBar + CollectionStatusBar (PLAN-collection-ecrin.md), 'jeux' the ArenaShell.
 */
export default function DesktopApp() {
  const c = useAppController();
  // Résumé pour la barre d'état de l'univers Collection (PLAN-collection-ecrin.md § 2.2)
  const summary = useCollectionSummary({ scannedCards: c.scannedCards, copies: c.collection.copies, ready: !c.isLoading && !c.startupError });
  const { activeTab: page, setActiveTab: setPage, universe, universeRef } = c;
  // L'univers actif se reflète sur <html> : [data-universe="jeux"] restyle tout (couleurs, typo)
  useEffect(() => {
    document.documentElement.dataset.universe = universe;
  }, [universe]);
  // coral badge of « Souhaits »: the number of wishes still to obtain
  const wishTodo = useMemo(() => {
    const owned = new Map();
    for (const s of c.scannedCards) owned.set(s.cardData.id, (owned.get(s.cardData.id) || 0) + s.quantity);
    return c.wishlist.items.filter(i => !i.deleted && (i.quantity | 0) > (owned.get(i.cardId) || 0)).length;
  }, [c.scannedCards, c.wishlist.items]);
  const [settingsSection, setSettingsSection] = useState(null); // B.3: status zone → a settings section
  const [searchMode, setSearchMode] = useState(null); // lot 6 e: 'search' | 'add' | null
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [counter, setCounter] = useState(null); // compteur de points ouvert depuis le QG (univers Jeux)
  // Bascule d'univers avec le passage « Volet » (UniverseVolet) : l'interface change quand l'écran est couvert
  const goUniverse = useCallback((to) => {
    if (to === universeRef.current) return;
    playVolet({
      to,
      onCovered: () => {
        c.setUniverse(to);
        setPage(readLastTab(to) || (to === 'jeux' ? 'qg' : 'collection'));
      },
    });
  }, [c, universeRef, setPage]);
  // Ouvrir une page : si elle vit dans l'autre univers, on y passe d'abord (Volet)
  const goPage = useCallback((p, opts = {}) => {
    if (p === 'settings') setSettingsSection({ section: opts.setting, n: Date.now() });
    const u = tabUniverse(p);
    if (u && u !== universeRef.current) {
      playVolet({ to: u, onCovered: () => { c.setUniverse(u); setPage(p); } });
    } else setPage(p);
  }, [c, universeRef, setPage]);
  // Lot 6 i: keyboard shortcuts (list: « ? »)
  useEffect(() => {
    const onKey = (e) => {
      const a = keyToAction(e, isTyping(document.activeElement));
      if (!a) return;
      e.preventDefault();
      if (a.search) setSearchMode('search');
      else if (a.add) setSearchMode('add');
      else if (a.help) setShortcutsOpen(true);
      else if (a.universe) goUniverse(universeRef.current === 'jeux' ? 'collection' : 'jeux');
      else if (a.page) { setSearchMode(null); goPage(a.page); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goPage, goUniverse, universeRef]);
  // « Voir dans Cartes » (global search, Progression): the page takes the request when it shows
  useEffect(() => onRequest((r) => {
    if (r.kind === 'cards') { setSearchMode(null); goPage('cards'); }
    if (r.kind === 'page') { takeRequest('page'); goPage(r.id); } // clic sur une notification « banlist / règles » → Actus
  }), [goPage]);
  // The PC opens on the collection (the phone opens on the scanner) — or on the last tab of the active universe
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      const u = universeRef.current;
      setPage(readLastTab(u) || (u === 'jeux' ? 'qg' : 'collection'));
    }
  }, [setPage, universeRef]);
  // Bandeau « EN DIRECT » + indicateur « J-n · soirée » de la barre Arène (sources locales uniquement)
  const notices = useContentNotices();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const monde = useMonde();
  const newsItems = useMemo(() => worldNewsItems(monde, { lang: getLang() }), [monde]);   // PLAN-actus.md § 6.9
  const ticker = useMemo(() => tickerMessages({
    ban: getBanlist(), notices, version: APP_VERSION, decks: c.decks.items, matches: c.matches.items, news: newsItems, now,
  }), [notices, now, c.decks.items, c.matches.items, newsItems]);
  const live = useMemo(() => nextEventLabel(readNextEvent(), now), [now]);
  const legends = useLegends();

  // Écran d'ouverture « Le Seuil » (PLAN-ouverture-seuil.md) : après le choix, on pose l'univers et sa page d'accueil
  const goThreshold = useCallback((u) => {
    c.setUniverse(u);
    setPage(readLastTab(u) || (u === 'jeux' ? 'qg' : 'collection'));
  }, [c, setPage]);


  if (c.isLoading) return <SplashGate isLoading pc progress={c.loadProgress} stage={c.loadStage} />;
  if (c.startupError) return <SplashGate isLoading={false} pc><StartupError error={c.startupError} onContinue={c.continueWithoutScanner} /></SplashGate>;

  const pages = (
    <>
      <NoCards />
      <ErrorBoundary key={page} where={page} page>
      <Suspense fallback={<PageLoading />}>
      {page === 'qg' && (
        <ArenaQG org={c.org}
          onLaunch={(deck) => setCounter({ deckId: deck?.id || null, legendId: deck?.legendId || null })}
          onPdf={(deck) => {
            let player = '';
            try { player = localStorage.getItem('rb.playerName') || ''; } catch { /* ignore */ }
            printHtml(buildDeckSheetHtml(deck, { playerName: player, language: displayLanguage() === 'French' ? 'French' : 'English' }));
          }}
          onCreateDeck={() => {
            const d = c.decks.save({ name: `${tx('Deck')} ${c.decks.items.length + 1}`, legendId: null, championId: null, cards: [], note: '', format: getPrefs().gameFormat || 'standard' });
            requestOpen({ kind: 'deck', id: d.id });
            goPage('decks');
          }}
          onRecordMatch={() => setCounter({ deckId: null, legendId: null })} />
      )}
      {page === 'collection' && (
        <CollectionPage
          scannedCards={c.scannedCards}
          copies={c.collection.copies}
          wishlist={c.wishlist}
          org={c.org}
          onAddCopy={c.handleAddCopy}
          onAddCopies={c.handleAddCopies}
          onUpdateCard={c.handleUpdateCard}
          onRemoveCopy={c.handleRemoveCopy}
          defaultLanguage={c.batchDefaults.language}
          onSearch={() => setSearchMode('search')}
        />
      )}
      {page === 'wishlist' && (
        <WishlistPage scannedCards={c.scannedCards} wishlist={c.wishlist} org={c.org} onAddCopy={c.handleAddCopy} onAddCopies={c.handleAddCopies}
          onRemoveCopy={c.handleRemoveCopy} onUpdateCard={c.handleUpdateCard} defaultLanguage={c.batchDefaults.language} setPage={setPage} />
      )}
      {page === 'cards' && (
        <CardsPage scannedCards={c.scannedCards} wishlist={c.wishlist} org={c.org} onAddCopy={c.handleAddCopy} onAddCopies={c.handleAddCopies}
          onRemoveCopy={c.handleRemoveCopy} onUpdateCard={c.handleUpdateCard} onQuickAdd={c.handleQuickAdd} notify={c.showNotification}
          defaultLanguage={c.batchDefaults.language} />
      )}
      {page === 'scan' && (
        <ScanPage
          camera={c.camera}
          detection={c.detection}
          onSnapScan={c.handleSnapScan}
          scanFeedback={c.scanFeedback}
          onUndoScan={c.handleUndoScan}
          onCorrectScan={c.handleCorrectScan}
          onConfirmDuplicate={c.handleConfirmDuplicate}
          onDismissScan={c.handleDismissScan}
          onUpdatePending={c.handleUpdatePending}
          scannedCards={c.scannedCards}
          wishlist={c.wishlist}
          onAddCopy={c.handleAddCopy}
          onAddCopies={c.handleAddCopies}
          onRemoveCopy={c.handleRemoveCopy}
          onUpdateCard={c.handleUpdateCard}
          onManualAdd={c.handleManualAdd}
          onClearScan={c.handleClearScan}
          pendingCards={c.pendingCards}
          onConfirmPending={c.handleConfirmPending}
          onConfirmAllPending={c.handleConfirmAllPending}
          onRemovePending={c.handleRemovePending}
          onClearPending={c.handleClearPending}
          onAddCardToExport={c.handleAddCardToExport}
          onAddCardsToExport={c.handleAddToPending}
          onAddCardsToCollection={c.handleAddCardsToExport}
          copies={c.collection.copies}
          showNotification={c.showNotification}
          batchDefaults={c.batchDefaults}
          onUpdateDefaults={c.setBatchDefaults}
          org={c.org}
          autoScanEnabled={c.autoScan.autoScanEnabled}
          onToggleAutoScan={c.autoScan.toggleAutoScan}
          handsFree={c.handsFree}
        />
      )}
      {page === 'decks' && (
        <DecksPage collection={c.collection} org={c.org} wishlist={c.wishlist} onAddCopy={c.handleAddCopy} />
      )}
      {page === 'matches' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <header className="flex-shrink-0 px-8 pt-7 pb-4 border-b border-gold-500/15">
            <h1 className="h-title text-[28px] leading-none">{tx('Matchs')}</h1>
            <p className="text-sm text-rift-400 mt-2">{tx('Résultats de vos parties, statistiques par deck et par matchup, compteur de points')}</p>
          </header>
          <div className="flex-1 min-h-0 overflow-y-auto px-8 py-6"><MatchesView org={c.org} showNotification={c.showNotification} /></div>
        </div>
      )}
      {page === 'tournois' && (
        <TournoisPage org={c.org} showNotification={c.showNotification} />
      )}
      {page === 'meta' && (
        <MetaPage org={c.org} scannedCards={c.scannedCards} wishlist={c.wishlist}
          onAddCopy={c.handleAddCopy} onAddCopies={c.handleAddCopies} onRemoveCopy={c.handleRemoveCopy} onUpdateCard={c.handleUpdateCard}
          defaultLanguage={c.batchDefaults.language} showNotification={c.showNotification} />
      )}
      {page === 'actus' && (
        <ActusPage org={c.org} wishlist={c.wishlist} showNotification={c.showNotification} onNavigate={goPage}
          onAddCopy={c.handleAddCopy} onAddCopies={c.handleAddCopies} onRemoveCopy={c.handleRemoveCopy} onUpdateCard={c.handleUpdateCard}
          defaultLanguage={c.batchDefaults.language} />
      )}
      {page === 'codex' && (
        <CodexPage org={c.org} scannedCards={c.scannedCards} wishlist={c.wishlist}
          onAddCopy={c.handleAddCopy} onAddCopies={c.handleAddCopies} onRemoveCopy={c.handleRemoveCopy} onUpdateCard={c.handleUpdateCard}
          defaultLanguage={c.batchDefaults.language} />
      )}
      {page === 'cercle' && (
        <CerclePage org={c.org} scannedCards={c.scannedCards} wishlist={c.wishlist} showNotification={c.showNotification} />
      )}
      {page === 'value' && (
        <ValuePage scannedCards={c.scannedCards} wishlist={c.wishlist} org={c.org} onAddCopy={c.handleAddCopy} onAddCopies={c.handleAddCopies}
          onRemoveCopy={c.handleRemoveCopy} onUpdateCard={c.handleUpdateCard} defaultLanguage={c.batchDefaults.language} />
      )}
      {page === 'boxes' && <BoxesPage c={c} />}
      {page === 'loans' && <LoansPage c={c} />}
      {page === 'trades' && <TradesPage c={c} />}
      {page === 'settings' && (
        <SettingsPage key={settingsSection?.n} initialSection={settingsSection?.section} batchDefaults={c.batchDefaults} onUpdateDefaults={c.setBatchDefaults} />
      )}
      </Suspense>
      </ErrorBoundary>
    </>
  );

  return (
    <SplashGate isLoading={false} pc>
    <div className="flex h-[100dvh] bg-rift-900 overflow-hidden">
      <UniverseVolet />
      <ThresholdGate c={c} mobile={false} onNavigate={goThreshold} />
      <WhatsNew />
      <Welcome copies={c.collection.totalCopies} pending={c.pendingCards.length} />
      <GlobalSearch open={!!searchMode} mode={searchMode || 'search'} onOpen={setSearchMode} onClose={() => setSearchMode(null)}
        scannedCards={c.scannedCards} wishlist={c.wishlist} org={c.org} collection={c.collection} onAddCopy={c.handleAddCopy}
        language={c.batchDefaults.language} notify={c.showNotification}
        navigate={goPage} />
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      {universe === 'jeux' ? (
        <Suspense fallback={<PageLoading />}>
          <ArenaShell page={page} onChange={goPage} onSearch={() => setSearchMode('search')} onCollection={() => goUniverse('collection')} live={live} ticker={ticker}>
            <main className="flex-1 min-w-0 flex flex-col relative">
              {pages}
            </main>
          </ArenaShell>
        </Suspense>
      ) : (
        <div className="cuniv flex-1 min-w-0 flex flex-col relative">
          <CollectionBackdrop />
          <CollectionTopBar page={page} onChange={setPage} onSearch={() => setSearchMode('search')}
            onSettings={() => { setSettingsSection(null); setPage('settings'); }}
            counts={{ scan: c.pendingCards.length, wishlist: wishTodo }} onJeux={() => goUniverse('jeux')} />
          <main key={page} className="cpage flex-1 min-h-0 min-w-0 flex flex-col relative">
            {pages}
          </main>
          <CollectionCelebration scannedCards={c.scannedCards} totalCopies={c.collection.totalCopies} ready={!c.isLoading && !c.startupError} />
          <CollectionStatusBar summary={summary} onSettings={(section) => { setSettingsSection({ section, n: Date.now() }); setPage('settings'); }} />
        </div>
      )}

      {counter && (
        <ScoreCounter decks={c.decks.items} matches={c.matches.items} legends={legends}
          defaultDeckId={counter.deckId || null} defaultMyLegendId={counter.legendId || null} defaultOppLegendId={null}
          onSave={(m) => { c.matches.save(withDeckVersion(m, c.decks)); c.showNotification(tx('Match enregistré'), 'success'); }}
          onClose={() => setCounter(null)} />
      )}

      <ToastNotification notification={c.notification} />
      <UndoBar undo={c.undo} onClose={() => c.setUndo(null)} />
    </div>
    </SplashGate>
  );
}
