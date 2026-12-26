import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Users, Settings, ChevronRight, ArrowLeft, RefreshCw, Heart, Package, PackageOpen, Trophy, BarChart3, Circle, Newspaper, BookOpen, Swords, Shield } from 'lucide-react';

import PageLoading from '../PageLoading.jsx';

// PLAN-jeux-pages.md § 1 : les 5 pages Jeux s'ouvrent depuis « Plus » (maquette jeux/arene-mobile.html)
const QGTab = lazy(() => import('../jeux/QGTab.jsx'));
const MatchesView = lazy(() => import('../matches/MatchesView.jsx'));
const MetaTab = lazy(() => import('../jeux/MetaTab.jsx'));
const TournoiTab = lazy(() => import('../jeux/TournoiTab.jsx'));
const CercleTab = lazy(() => import('../jeux/CercleTab.jsx'));
const ActusTab = lazy(() => import('../jeux/ActusTab.jsx'));
const CodexTab = lazy(() => import('../jeux/CodexTab.jsx'));
import { useNeedsAttention } from '../../lib/attention.js';
import ExchangeRoom from '../organize/ExchangeRoom.jsx';
import CardReliquary from '../collection/CardReliquary.jsx';
import { WishlistView } from '../collection/WishlistView.jsx';
import OrganizeTab from '../organize/OrganizeTab.jsx';
import SettingsTab from '../settings/SettingsTab.jsx';
import { getSyncState, subscribeSync, checkPcOffer } from '../../lib/syncClient.js';
import { SyncButtons } from '../settings/SyncSection.jsx';
import { isDesktop } from '../../lib/collectionDB.js';
import { useBackHandler } from '../../lib/backButton.js';
import { takeRequest, onRequest } from '../../lib/navRequest.js';
import { t } from '../../lib/i18n.js';
import { isBorrow } from '../../lib/bourse.js';
import SealedVault from '../sealed/SealedVault.jsx';
import LegendesTab from '../jeux/LegendesTab.jsx';
import { navLabel } from '../../lib/navLabels.js';
import { gameNavigation } from '../../lib/gameNavigation.js';
import { getMatcher } from '../../lib/cardMatcher.js';

/**
 * « Plus » tab: everything that is not used every day — trades, boxes,
 * loans, settings (with the phone ↔ PC sync).
 */
export default function MoreTab({ scannedCards, collection, org, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage, settingsProps, showNotification, playStyle = 'compet', universe = 'collection', onOpenScan }) {
  const [settingsOpen, setSettingsOpen] = useState(() => takeRequest('setting')?.id || null);
  const [first] = useState(() => (settingsOpen ? null : takeRequest('more')));
  const [boxAsked, setBoxAsked] = useState(first?.box || null); // rangement choisi dans la recherche générale
  const [section, setSection] = useState(settingsOpen ? 'settings' : first?.id || null);
  useEffect(() => onRequest((q) => {
    if (q.kind === 'more') { takeRequest('more'); setBoxAsked(q.box || null); setSection(q.id); }
    if (q.kind === 'setting') { takeRequest('setting'); setSettingsOpen(q.id); setSection('settings'); }
  }), []);
  useBackHandler(!!section, () => setSection(null));
  const [zoom, setZoom] = useState(null);
  const attention = useNeedsAttention();
  const ownedByCard = useMemo(() => {
    const m = new Map();
    for (const s of scannedCards) m.set(s.cardData.id, (m.get(s.cardData.id) || 0) + s.quantity);
    return m;
  }, [scannedCards]);
  const [sync, setSync] = useState(getSyncState());
  useEffect(() => subscribeSync(setSync), []);
  useEffect(() => { if (!isDesktop) checkPcOffer(); }, []);
  const openCard = useCallback((cardId, opts = {}) => setZoom({ cardId, ...opts }), []);
  const openFromList = useCallback((cardId, list = null) => setZoom({ cardId, list }), []);

  const activeLoans = org.loans.items.filter(l => !isBorrow(l) && !l.returnedAt).length;
  const activeBorrows = org.loans.items.filter(l => isBorrow(l) && !l.returnedAt).length;
  const syncLine = isDesktop
    ? t('nav.appairer_le_telephone_sauvegardes')
    : sync.paired
      ? (sync.status === 'syncing' ? 'Synchronisation…' : t('nav.pc', { v0: sync.pcName || t('nav.appaire'), v1: sync.pending ? ` · ${t('nav.changement_a_envoyer', { n: sync.pending })}` : '' }))
      : t('nav.synchronisation_avec_le_pc_options');

  const SECTIONS = [
    { id: 'wishlist', label: t('collection.souhaits'), sub: t('nav.carte_souhaitee', { n: wishlist.items.length }), icon: Heart },
    { id: 'sealed', label: t('collection.scelles'), sub: t('nav.boosters_displays_coffrets'), icon: PackageOpen },
    { id: 'boxes', label: t('nav.boites'), sub: t('nav.boite', { n: org.boxes.items.length }), icon: Package },
    { id: 'loans', label: t('echanges.prets_et_echanges'), sub: [activeLoans && t('nav.pret_s_en_cours', { n: activeLoans }), activeBorrows && t('nav.emprunt_s_a_rendre', { n: activeBorrows }), t('nav.echange_s_enregistre_s', { n: org.trades.items.length })].filter(Boolean).join(' · '), icon: Users },
    { id: 'settings', label: t('nav.reglages'), sub: syncLine, icon: Settings },
  ];
  // Côté Jeux (PLAN-jeux-pages.md § 1, maquette arene-mobile.html « Plus ») : les 5 pages + Réglages
  const JEUX_PAGES = [
    { id: 'qg', label: navLabel('qg', playStyle), sub: t('commun.accueil_des_jeux'), icon: Shield },
    { id: 'matches', label: t('nav.matchs'), sub: t('commun.matchs_et_soiree'), icon: Swords },
    { id: 'legendes', label: t('nav.legendes'), sub: t('nav.decouvrir_comment_les_decks_se_jouent'), icon: Swords },
    { id: 'meta', label: navLabel('meta', playStyle), sub: t('nav.tier_list_matchups_listes_types'), icon: BarChart3 },
    { id: 'tournois', label: t('nav.tournois'), sub: t('nav.organiser_une_soiree_en_suisse_bo3'), icon: Trophy },
    { id: 'cercle', label: navLabel('cercle', playStyle), sub: playStyle === 'compet' ? t('nav.ligue_elo_entre_amis_sceau') : t('cercle.classement_amical'), icon: Circle },
    { id: 'actus', label: t('commun.actus'), sub: t('nav.banlist_spoilers_calendrier'), icon: Newspaper },
    { id: 'codex', label: navLabel('codex', playStyle), sub: t('nav.mots_cles_rulings_arbitrage'), icon: BookOpen },
  ];
  const sections = universe === 'jeux'
    ? [...gameNavigation(playStyle, section, 5, { mobile: true }).more.map(id => JEUX_PAGES.find(p => p.id === id)), SECTIONS.find(s => s.id === 'settings')]
    : SECTIONS;
  const current = (universe === 'jeux' ? [...sections, ...JEUX_PAGES] : sections).find(s => s.id === section);
  const jeuxPage = universe === 'jeux' ? JEUX_PAGES.find(p => p.id === section) : null;

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      {section === 'settings' ? (
        // Réglages has its own header (list of sections, then each section with its back arrow)
        <SettingsTab key={settingsOpen || 'list'} {...settingsProps} initialOpen={settingsOpen} onClose={() => { setSection(null); setSettingsOpen(null); }} />
      ) : !current ? (
        <div className="flex-1 overflow-y-auto pb-6">
          <div className="px-4 pt-5 space-y-3 lg:px-8 lg:pt-7 lg:max-w-[1100px]">
            <h1 className="h-title text-[22px]">{t('commun.plus')}</h1>
            {!isDesktop && sync.paired && (
              <div className="panel p-3 space-y-2">
                <p className="flex items-center gap-2 text-sm text-rift-200">
                  <RefreshCw className={`w-4 h-4 text-gold-400 ${sync.status === 'syncing' ? 'animate-spin' : ''}`} />
                  {syncLine}
                </p>
                {sync.lastError && <p className="text-xs text-[#ff8a80]">{sync.lastError}</p>}
                <SyncButtons s={sync} />
              </div>
            )}
            <nav aria-label={t('collection.sections')} className="flex flex-col lg:grid lg:grid-cols-2 lg:gap-3">
              {sections.map(s => (
                <button key={s.id} onClick={() => setSection(s.id)}
                  className={`flex items-center gap-3 min-h-[64px] px-1 border-b border-rift-600/60 text-left active:bg-rift-800 lg:px-4 lg:min-h-[84px] lg:border lg:border-rift-600/50 lg:bg-rift-800/40 lg:hover:border-gold-500/50 lg:hover:bg-rift-800`}>
                  <span className="hex-cut-sm w-10 h-10 flex items-center justify-center bg-rift-800 border border-gold-500/30">
                    <s.icon className="w-5 h-5 text-gold-400" />
                  </span>
                  {s.id === 'settings' && attention && <span className="w-2 h-2 rotate-45 bg-gold-400 -ml-1" aria-label={t('nav.a_voir')} />}
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-rift-100">{s.label}</span>
                    <span className="block text-[13px] text-rift-400 truncate">{s.sub}</span>
                  </span>
                  <ChevronRight className="w-5 h-5 text-rift-500" />
                </button>
              ))}
            </nav>
          </div>
        </div>
      ) : (
        <>
          {section !== 'wishlist' && (
            <div className="px-2 pt-3 pb-1 lg:px-6 lg:pt-5 flex items-center gap-1 flex-shrink-0">
              <button onClick={() => setSection(null)} aria-label={t('collection.retour')} className="w-11 h-11 flex items-center justify-center text-rift-100">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="h-title text-[20px]">{current.label}</h1>
            </div>
          )}
          {section === 'wishlist' && (
            <WishlistView copies={collection.copies} decks={org.decks.items} ownedByCard={ownedByCard} wishlist={wishlist} onOpen={openCard} onBack={() => setSection(null)} notify={showNotification} onAddCopies={onAddCopies} />
          )}
          {jeuxPage && (
            <div className="flex-1 min-h-0 overflow-y-auto">
              <Suspense fallback={<PageLoading />}>
                {section === 'qg' && <QGTab org={org} copies={collection.copies} notify={showNotification} />}
                {section === 'matches' && <MatchesView org={org} showNotification={showNotification} counterButton={false} />}
                {section === 'meta' && <MetaTab playStyle={playStyle} org={org} scannedCards={scannedCards} wishlist={wishlist} showNotification={showNotification} />}
                {section === 'legendes' && <LegendesTab ownedNames={(org.decks.items||[]).filter(d=>!d.deleted&&d.legendId).map(d=>getMatcher().getCardData(d.legendId)?.tags?.at(-1)).filter(Boolean)} />}
                {section === 'tournois' && <TournoiTab org={org} showNotification={showNotification} />}
                {section === 'cercle' && <CercleTab org={org} scannedCards={scannedCards} wishlist={wishlist} showNotification={showNotification} />}
                {section === 'actus' && <ActusTab org={org} wishlist={wishlist} showNotification={showNotification} />}
                {section === 'codex' && <CodexTab org={org} scannedCards={scannedCards} wishlist={wishlist} showNotification={showNotification} />}
              </Suspense>
            </div>
          )}
          {section === 'sealed' && <SealedVault mobile onOpenCard={openFromList} scannedCards={scannedCards} wishlist={wishlist} notify={showNotification} onOpenScan={onOpenScan} />}
          {section === 'boxes' && (
            <OrganizeTab collection={collection} org={org} wishlist={wishlist} onAddCopy={onAddCopy} fixedView="boxes" hideHeader key={boxAsked || 'boxes'} startBox={boxAsked}
              onAddCopies={onAddCopies} onRemoveCopy={onRemoveCopy} onUpdateCard={onUpdateCard} defaultLanguage={defaultLanguage} />
          )}
          {/* Prêts et échanges « Qui a quoi » (trois onglets, comme les trois colonnes du PC).
              « trades » (ancien identifiant) ouvre la même section. */}
          {(section === 'loans' || section === 'trades') && (
            <div className="flex-1 min-h-0 overflow-y-auto"><ExchangeRoom mobile collection={collection} org={org} scannedCards={scannedCards} wishlist={wishlist}
              defaultLanguage={defaultLanguage} onOpen={openFromList} notify={showNotification} /></div>
          )}
        </>
      )}
      {zoom && (
        <CardReliquary
          cardId={zoom.cardId}
          list={zoom.list || null}
          tab={zoom.tab || null}
          forge={!!zoom.forge}
          stacks={scannedCards}
          byCard={wishlist.byCard}
          onSetWanted={wishlist.setWanted} wishlist={wishlist}
          onAddCopy={onAddCopy}
          onAddCopies={onAddCopies}
          onRemoveCopy={onRemoveCopy}
          onUpdateCard={onUpdateCard}
          org={org}
          defaultLanguage={defaultLanguage}
          onClose={() => setZoom(null)}
        />
      )}
    </div>
  );
}
