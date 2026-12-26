import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PageLoading from '../components/PageLoading.jsx';
import ErrorBoundary from '../components/common/ErrorBoundary.jsx';
import StartupError from '../components/common/StartupError.jsx';
import WhatsNew from '../components/common/WhatsNew.jsx';
import useAppController from '../hooks/useAppController.js';
import { SplashGate } from '../components/common/ForgeSplash.jsx';
import ToastNotification from '../components/ToastNotification.jsx';
import UndoBar from '../components/UndoBar.jsx';
import LegendTipsHost from '../components/jeux/LegendTips.jsx';
import MomentsHost from '../components/moments/MomentsHost.jsx';
import ReadOnlyBanner from './ReadOnlyBanner.jsx';
import CollectionTopBar from './CollectionTopBar.jsx';
import SealedPage from './pages/SealedPage.jsx';
import { setScanSource } from '../lib/scanSource.js';
import CollectionStatusBar from './CollectionStatusBar.jsx';
import CollectionBackdrop from './CollectionBackdrop.jsx';
import CollectionCelebration from './CollectionCelebration.jsx';
import useCollectionSummary from '../hooks/useCollectionSummary.js';

import UniverseVolet, { playVolet } from '../components/common/UniverseVolet.jsx';

import ThresholdGate from '../components/common/ThresholdGate.jsx';

import { readUniverse, readLastTab, tabUniverse } from '../lib/universe.js';

import { nextEventLabel, readNextEvent, tickerMessages } from '../lib/arena.js';

import { getBanlist } from '../lib/banlist.js';

import { useContentNotices } from '../lib/contentNotices.js';

import { APP_VERSION } from '../lib/appVersion.js';

import { buildDeckSheetHtml, printHtml } from '../lib/deckSheet.js';

import { displayLanguage } from '../lib/cardLocale.js';
import { getMatcher } from '../lib/cardMatcher.js';

import { getPrefs } from '../lib/uiPrefs.js';


import ScoreCounter from '../components/matches/ScoreCounter.jsx';

import { useLegends } from '../components/matches/MatchesView.jsx';

import CollectionPage from './pages/CollectionPage.jsx';
import GlobalSearch from '../components/common/GlobalSearch.jsx';
import Welcome from '../components/common/Welcome.jsx';
import { resolveStartIntent } from '../lib/startIntent.js';
import ScanSummary from '../components/common/ScanSummary.jsx';
import NoCards from '../components/common/NoCards.jsx';
import ContentOnboarding from '../components/common/ContentOnboarding.jsx';
import { UpdateBanner } from '../components/settings/UpdateSection.jsx';
import ShortcutsDialog from '../components/common/ShortcutsDialog.jsx';
import { keyToAction, isTyping } from '../lib/shortcuts.js';
import { onRequest, requestOpen, takeRequest } from '../lib/navRequest.js';
import { t, getLang } from '../lib/i18n.js';
import { useMonde, worldNewsItems } from '../lib/worldSources.js';
import { readPlayStyle, writePlayStyle, needsStyleChoice, readStyleChoiceSeen, writeStyleChoiceSeen, subscribePlayStyle } from '../lib/playStyle.js';
import PlayStyleChoice from '../components/jeux/PlayStyleChoice.jsx';
import LegendesTab from '../components/jeux/LegendesTab.jsx';
import CompetTab from '../components/jeux/CompetTab.jsx';
// The other pages are loaded when first opened (smaller startup code).
const WishlistPage = lazy(() => import('./pages/WishlistPage.jsx'));
const ScanPage = lazy(() => import('./pages/ScanPage.jsx'));
const DecksPage = lazy(() => import('./pages/DecksPage.jsx'));
const CardsPage = lazy(() => import('./pages/CardsPage.jsx'));
const ValuePage = lazy(() => import('./pages/ValuePage.jsx'));
const MatchesView = lazy(() => import('../components/matches/MatchesView.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));
const BoxesPage = lazy(() => import('./pages/OrganizePages.jsx').then(m => ({ default: m.BoxesPage })));
const ExchangesPage = lazy(() => import('./pages/ExchangesPage.jsx'));
import JouerPage from './pages/jeux/JouerPage.jsx';
import MetaHubPage from './pages/jeux/MetaHubPage.jsx';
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
  // Page d'accueil PC, lue avant le contrôleur : il part du Scanner (téléphone) et le mémorise aussitôt
  const [homeTab] = useState(() => {
    const u = readUniverse();
    return readLastTab(u) || (u === 'jeux' ? 'qg' : 'collection');
  });
  const c = useAppController();
  // Résumé pour la barre d'état de l'univers Collection (PLAN-collection-ecrin.md § 2.2)
  const summary = useCollectionSummary({ scannedCards: c.scannedCards, copies: c.collection.copies, ready: !c.isLoading && !c.startupError });
  const { activeTab: page, setActiveTab: setPage, universe, universeRef, setBatchDefaults } = c;
  const [matchTab, setMatchTab] = useState('play');
  const [prepOpen, setPrepOpen] = useState(false);
  const [playStyle,setPlayStyle]=useState(()=>readPlayStyle()||'amis');
  const [styleChoice,setStyleChoice]=useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  useEffect(()=>subscribePlayStyle(v=>setPlayStyle(v)),[]);
  // L'univers actif se reflète sur <html> : [data-universe="jeux"] restyle tout (couleurs, typo)
  useEffect(() => {
    document.documentElement.dataset.universe = universe;
    document.documentElement.dataset.playStyle = playStyle;
  }, [universe,playStyle]);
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
        if(to==='jeux'&&needsStyleChoice(readPlayStyle())&&!readStyleChoiceSeen())setStyleChoice(true);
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
  const start = (intent) => {
    const target = resolveStartIntent(intent);
    if (!target) return;
    if (target.style) { writePlayStyle(target.style); writeStyleChoiceSeen(); setStyleChoice(false); }
    c.setUniverse(target.universe);
    setPage(target.page);
    if (target.action === 'add') setSearchMode('add');
  };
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
    if (r.kind === 'deck') { setSearchMode(null); goPage('decks'); }
    if (r.kind === 'cards') { setSearchMode(null); goPage('cards'); }
    if (r.kind === 'box') { setSearchMode(null); goPage('boxes'); } // la page Boîtes prend la demande
    if (r.kind === 'scanPage') { setBatchDefaults(d => ({ ...d, target: `box:${r.id}` })); goPage('scan'); } // page d'un classeur (ScanPage prend la demande)
    if (r.kind === 'page') { takeRequest('page'); setPrepOpen(!!r.prep); if (r.tab) setMatchTab(r.tab); goPage(r.id); } // clic sur une notification « banlist / règles » → Actus
  }), [goPage, setBatchDefaults]);
  // The PC opens on the collection (the phone opens on the scanner) — or on the last tab of the active universe
  const started = useRef(false);
  useEffect(() => {
    if (!started.current) {
      started.current = true;
      setPage(homeTab);
    }
  }, [setPage, homeTab]);
  // Bandeau « Infos » + indicateur « J-n · soirée » de la barre Arène (sources locales uniquement)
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
  }), [notices, now, c.decks.items, c.matches.items, newsItems, c.isLoading]); // eslint-disable-line react-hooks/exhaustive-deps -- isLoading : catalogue prêt
  const live = useMemo(() => nextEventLabel(readNextEvent(undefined, playStyle), now), [now, playStyle]);
  const legends = useLegends();

  // Écran d'ouverture « Le Seuil » (PLAN-ouverture-seuil.md) : après le choix, on pose l'univers et sa page d'accueil
  const goThreshold = useCallback((u) => {
    c.setUniverse(u);
    setPage(readLastTab(u) || (u === 'jeux' ? 'qg' : 'collection'));
    if(u==='jeux'&&needsStyleChoice(readPlayStyle())&&!readStyleChoiceSeen())setStyleChoice(true);
  }, [c, setPage]);


  if (c.isLoading) return <SplashGate isLoading pc progress={c.loadProgress} stage={c.loadStage} />;
  if (c.startupError) return <SplashGate isLoading={false} pc><StartupError error={c.startupError} onContinue={c.continueWithoutScanner} /></SplashGate>;

  /** Feuille de deck officielle (Accueil et Jouer › Compétition). */
  const printDeck = (deck) => {
    let player = '';
    try { player = localStorage.getItem('rb.playerName') || ''; } catch { /* ignore */ }
    printHtml(buildDeckSheetHtml(deck, { playerName: player, language: displayLanguage() === 'French' ? 'French' : 'English' }));
  };

  const pages = (
    <>
      <NoCards />
      <ContentOnboarding page={page} onSettings={() => goPage('settings')} />
      <UpdateBanner onOpen={() => goPage('settings', { setting: 'about' })} />
      <ErrorBoundary key={page} where={page} page>
      <Suspense fallback={<PageLoading />}>
      {page === 'qg' && (
        <ArenaQG org={c.org} copies={c.collection.copies} collection={c.collection} notify={c.showNotification}
          onLaunch={(deck) => setCounter({ deckId: deck?.id || null, legendId: deck?.legendId || null, quick: true })}
          onPdf={printDeck}
          onCreateDeck={(legendId = null) => {
            const d = c.decks.save({ name: `${t('matchs.deck_2')} ${c.decks.items.length + 1}`, legendId, championId: null, cards: [], note: '', format: getPrefs().gameFormat || 'standard' });
            requestOpen({ kind: 'deck', id: d.id });
            goPage('decks');
          }}
          onRecordMatch={() => setCounter({ deckId: null, legendId: null })} onNavigate={goPage} />
      )}
      {page === 'legendes' && <MetaHubPage page={page} onNavigate={goPage}><LegendesTab ownedNames={c.decks.items.filter(d=>!d.deleted&&d.legendId).map(d=>getMatcher().getCardData(d.legendId)?.tags?.at(-1)).filter(Boolean)} /></MetaHubPage>}
      {page === 'collection' && (
        <CollectionPage
          scannedCards={c.scannedCards}
          copies={c.collection.copies}
          wishlist={c.wishlist}
          org={c.org}
          onAddCopy={c.handleAddCopy}
          onReceiveCards={c.handleReceiveCards}
          onAddCopies={c.handleAddCopies}
          onUpdateCard={c.handleUpdateCard}
          onRemoveCopy={c.handleRemoveCopy}
          defaultLanguage={c.batchDefaults.language}
          onSearch={() => setSearchMode('search')}
        />
      )}
      {page === 'wishlist' && (
        <WishlistPage copies={c.collection.copies} scannedCards={c.scannedCards} wishlist={c.wishlist} org={c.org} onAddCopy={c.handleAddCopy} onAddCopies={c.handleAddCopies}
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
        <DecksPage collection={c.collection} org={c.org} wishlist={c.wishlist} onAddCopy={c.handleAddCopy} onAddCopies={c.handleAddCopies} onRemoveCopy={c.handleRemoveCopy} onUpdateCard={c.handleUpdateCard} defaultLanguage={c.batchDefaults.language} showNotification={c.showNotification} />
      )}
      {page === 'matches' && (
        <JouerPage page={page} playStyle={playStyle} sub={matchTab} onSub={setMatchTab} onNavigate={goPage}>
          <div className="flex-1 min-h-0 overflow-y-auto px-8 py-6"><MatchesView org={c.org} showNotification={c.showNotification} tab={matchTab} onTabChange={setMatchTab} hideTabs /></div>
        </JouerPage>
      )}
      {page === 'tournois' && (
        <JouerPage page={page} playStyle={playStyle} sub={matchTab} onSub={setMatchTab} onNavigate={goPage}><TournoisPage org={c.org} showNotification={c.showNotification} /></JouerPage>
      )}
      {page === 'compet' && (
        <JouerPage page={page} playStyle={playStyle} sub={matchTab} onSub={setMatchTab} onNavigate={goPage}>
          <div className="flex-1 min-h-0 overflow-y-auto px-8 py-6"><CompetTab key={prepOpen ? 'prep' : ''} org={c.org} openPrep={prepOpen} onPdf={printDeck} onNavigate={goPage} /></div>
        </JouerPage>
      )}
      {page === 'meta' && (
        <MetaHubPage page={page} onNavigate={goPage}><MetaPage playStyle={playStyle} org={c.org} scannedCards={c.scannedCards} wishlist={c.wishlist}
          onAddCopy={c.handleAddCopy} onAddCopies={c.handleAddCopies} onRemoveCopy={c.handleRemoveCopy} onUpdateCard={c.handleUpdateCard}
          defaultLanguage={c.batchDefaults.language} showNotification={c.showNotification} /></MetaHubPage>
      )}
      {page === 'actus' && (
        <MetaHubPage page={page} onNavigate={goPage}><ActusPage org={c.org} wishlist={c.wishlist} showNotification={c.showNotification} onNavigate={goPage}
          onAddCopy={c.handleAddCopy} onAddCopies={c.handleAddCopies} onRemoveCopy={c.handleRemoveCopy} onUpdateCard={c.handleUpdateCard}
          defaultLanguage={c.batchDefaults.language} /></MetaHubPage>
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
      {page === 'sealed' && (
        <SealedPage c={c} onOpenScan={(_item, label) => { setScanSource(label); c.setBatchDefaults(d => ({ ...d, burst: true })); goPage('scan'); }} />
      )}
      {page === 'loans' && <ExchangesPage c={c} />}
      {/* Échanges fusionnés avec les Prêts : un ancien lien « trades » ouvre la même page */}
      {page === 'trades' && <ExchangesPage c={c} />}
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
      <Welcome copies={c.collection.totalCopies} pending={c.pendingCards.length} onIntent={start} onVisibility={setWelcomeOpen} />
      <GlobalSearch open={!!searchMode} mode={searchMode || 'search'} onOpen={setSearchMode} onClose={() => setSearchMode(null)}
        scannedCards={c.scannedCards} wishlist={c.wishlist} org={c.org} collection={c.collection} onAddCopy={c.handleAddCopy}
        language={c.batchDefaults.language} notify={c.showNotification}
        navigate={(p, opts = {}) => (opts.box ? requestOpen({ kind: 'box', id: opts.box }) : goPage(p, opts))} />
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      {universe === 'jeux' ? (
        <Suspense fallback={<PageLoading />}>
          <ArenaShell page={page} onChange={goPage} onSearch={() => setSearchMode('search')} onCollection={() => goUniverse('collection')} live={live} ticker={ticker} decks={c.decks.items} matches={c.matches.items} onSettings={(section) => { setSettingsSection(section ? { section, n: Date.now() } : null); goPage('settings'); }} onHelp={() => setShortcutsOpen(true)} onTable={() => setCounter({ deckId: null, legendId: null, quick: true })} playStyle={playStyle} onStyleChange={(v)=>{writePlayStyle(v);setPlayStyle(v);}}>
            <main className="flex-1 min-w-0 flex flex-col relative">
              {pages}
            </main>
          </ArenaShell>
        </Suspense>
      ) : (
        <div className="cuniv flex-1 min-w-0 flex flex-col relative">
          <CollectionBackdrop />
          <ReadOnlyBanner />
          <CollectionTopBar page={page} onChange={setPage} onSearch={() => setSearchMode('search')}
            onSettings={(section) => { setSettingsSection(section ? { section, n: Date.now() } : null); setPage('settings'); }}
            onHelp={() => setShortcutsOpen(true)} summary={summary}
            counts={{ scan: c.pendingCards.length, wishlist: wishTodo }} onJeux={() => goUniverse('jeux')} />
          <main key={page} className="cpage flex-1 min-h-0 min-w-0 flex flex-col relative">
            {pages}
          </main>
          <CollectionCelebration scannedCards={c.scannedCards} totalCopies={c.collection.totalCopies} ready={!c.isLoading && !c.startupError} />
          <CollectionStatusBar summary={summary} onSettings={(section) => { setSettingsSection({ section, n: Date.now() }); setPage('settings'); }} />
        </div>
      )}

      {counter && (
        <ScoreCounter deckStore={c.decks} matches={c.matches.items} legends={legends} quick={counter.quick}
          defaultDeckId={counter.deckId || null} defaultMyLegendId={counter.legendId || null} defaultOppLegendId={null}
          onSave={async (m) => { await c.matches.saveConfirmed(m); c.showNotification(t('commun.match_enregistre'), 'success'); }}
          onClose={() => setCounter(null)} />
      )}

      {styleChoice&&!welcomeOpen&&<PlayStyleChoice onDone={(v)=>{writePlayStyle(v);setPlayStyle(v);writeStyleChoiceSeen();setStyleChoice(false);}} />}
      <MomentsHost copies={c.collection.copies} matches={c.matches.items} />
      <LegendTipsHost layout="pc" style={playStyle} org={c.org} scannedCards={c.scannedCards} wishlist={c.wishlist} notify={c.showNotification}
        onAddCopy={c.handleAddCopy} onAddCopies={c.handleAddCopies} onRemoveCopy={c.handleRemoveCopy} onUpdateCard={c.handleUpdateCard}
        defaultLanguage={c.batchDefaults?.language} onOpenDeck={(id, opts = {}) => { const d = opts.create ? c.decks.save({ name: `${t('matchs.deck_2')} ${c.decks.items.length + 1}`, legendId: opts.legendId || id, championId: null, cards: [], note: '', format: getPrefs().gameFormat || 'standard' }) : null; requestOpen({ kind: 'deck', id: d?.id || id }); goPage('decks'); }} />
      <ScanSummary batch={c.scanBatch} org={c.org} wishlist={c.wishlist} onClose={() => c.setScanBatch(null)} onUndo={c.undoScanBatch} />
      <ToastNotification />
      <UndoBar undo={c.undo} onClose={() => c.setUndo(null)} />
    </div>
    </SplashGate>
  );
}
