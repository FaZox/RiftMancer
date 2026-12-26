import { openBoosterRoom } from '../boosters/openBoosterRoom.js';
import { LibraryTools, LibraryItem, useDeckLibrary } from '../../components/organize/DeckLibrary.jsx';
import React, { useMemo, useState, useCallback, useEffect } from 'react';
import {
  Swords, Package, Plus, CheckCircle, AlertTriangle,
  FileInput, UserCheck, Heart,
} from 'lucide-react';
import DeckEditor from './DeckEditor.jsx';
import { DeckMenu, useDeckActions } from './DeckActions.jsx';
import { getPrefs } from '../../lib/uiPrefs.js';
import CounterFab from '../matches/CounterFab.jsx';
import { ImportDeckDialog } from './DeckDialogs.jsx';
import MissingForDecks from './MissingForDecks.jsx';
import BuildableDecks from './BuildableDecks.jsx';
import BoxRoom from './BoxRoom.jsx';
import CardReliquary from '../collection/CardReliquary.jsx';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { validateDeck } from '../../lib/deckRules.js';
import { usePrices, deckPriceText } from '../../lib/prices.js';
import { takeRequest, onRequest } from '../../lib/navRequest.js';
import { t } from '../../lib/i18n.js';
import { isBorrow } from '../../lib/bourse.js';

const VIEWS = [
  { id: 'decks', label: t('nav.decks'), icon: Swords },
  { id: 'boxes', label: t('nav.boites'), icon: Package },
];

/**
 * Organisation: decks, storage boxes, loans.
 * `fixedView` shows one of them only (Decks tab, or a section of « Plus »);
 * `hideHeader` when the parent draws its own title.
 */
export default function OrganizeTab({ collection, org, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage, fixedView, hideHeader, onDeckOpen, showNotification, startBox = null }) {
  const [chosenView, setView] = useState('decks');
  const view = fixedView || chosenView;
  const [zoom, setZoom] = useState(null); // cardId, or { cardId, list }
  const copies = collection.copies;

  const ownedByCard = useMemo(() => {
    const m = new Map();
    for (const c of copies) m.set(c.cardId, (m.get(c.cardId) || 0) + 1);
    return m;
  }, [copies]);
  // list (facultatif) : les cartes affichées, dans l'ordre — le balayage du zoom les parcourt
  const openCard = useCallback((cardId, list = null) => setZoom(list ? { cardId, list } : cardId), []);

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      {!hideHeader && (
        <div className="px-4 pt-5 lg:px-8 lg:pt-7 flex-shrink-0">
          <h1 className="h-title text-[22px]">{fixedView ? VIEWS.find(v => v.id === fixedView)?.label : t('boites.organiser')}</h1>
          {!fixedView && (
            <div className="seg mt-3 lg:max-w-xl" role="tablist">
              {VIEWS.map(v => (
                <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)}>
                  <v.icon className="w-4 h-4" /> {v.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {view === 'decks' && <DecksView org={org} copies={copies} ownedByCard={ownedByCard} collection={collection} wishlist={wishlist} onOpen={openCard} onDeckOpen={onDeckOpen} showNotification={showNotification}
        cardActions={{ onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage }} />}
      {view === 'boxes' && <div className="flex-1 min-h-0 overflow-y-auto"><BoxRoom mobile startBox={startBox} org={org} collection={collection} onOpen={openCard} /></div>}

      {zoom && (
        <CardReliquary
          cardId={typeof zoom === 'string' ? zoom : zoom.cardId}
          list={typeof zoom === 'string' ? null : zoom.list}
          stacks={collection.stacks}
          wanted={wishlist.byCard.get(typeof zoom === 'string' ? zoom : zoom.cardId)?.quantity || 0}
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

// ─── Decks ───────────────────────────────────────────────────────────────
function DecksView({ org, copies, ownedByCard, collection, wishlist, onOpen, onDeckOpen, showNotification, cardActions }) {
  const { decks } = org;
  const [openId, setOpenId] = useState(null);
  const [importing, setImporting] = useState(() => !!takeRequest('deckImport'));
  const [missingView, setMissingView] = useState(false);
  const [buildable, setBuildable] = useState(() => !!takeRequest('buildable'));
  useEffect(() => onRequest((q) => {
    if (q.kind !== 'buildable' && q.kind !== 'deckImport') return;
    takeRequest(q.kind); setOpenId(null);
    setBuildable(q.kind === 'buildable'); setImporting(q.kind === 'deckImport');
  }), []);
  const library = useDeckLibrary(decks.items, copies, org.loans.items);
  const actions = useDeckActions({ decks, org, collection });
  const { prices } = usePrices();
  const open = openId && decks.byId.get(openId);
  useEffect(() => { onDeckOpen?.(!!open); }, [open, onDeckOpen]);
  // Global search: « open this deck »
  useEffect(() => {
    const r = takeRequest('deck');
    if (r) setOpenId(r.id);
    return onRequest((q) => { if (q.kind === 'deck') { takeRequest('deck'); setOpenId(q.id); } });
  }, []);

  if (buildable) return <BuildableDecks layout="mobile" collection={collection} org={org} copies={copies} wishlist={wishlist} notify={showNotification} onOpenCard={onOpen} onBack={() => setBuildable(false)} />;
  if (missingView) {
    return <MissingForDecks decks={decks} copies={copies} loans={org.loans.items} wishlist={wishlist} onOpen={onOpen} onBack={() => setMissingView(false)} />;
  }
  if (open) {
    return (
      <>
        <DeckEditor deck={open} decks={decks} org={org} copies={copies} ownedByCard={ownedByCard}
          collection={collection} wishlist={wishlist} cardActions={cardActions} onBack={() => setOpenId(null)} />
        {/* B.3: the points counter in one gesture from an open deck (phone; Decks tab only) */}
        {onDeckOpen && <CounterFab org={org} deck={open} showNotification={showNotification} />}
      </>
    );
  }
  const create = () => {
    const d = decks.save({ name: `Deck ${decks.items.length + 1}`, legendId: null, championId: null, cards: [], note: '', format: getPrefs().gameFormat || 'standard' });
    setOpenId(d.id);
  };

  return (
    <div className="flex-1 overflow-y-auto pb-20 lg:pb-8">
      <div className="px-4 pt-3 pb-4 space-y-3 lg:px-8 lg:max-w-[1800px]">
        <div className="flex gap-2">
          <button onClick={create} className="btn-primary flex-1 lg:flex-none lg:px-6 text-sm py-2.5 rounded-xl"><Plus className="w-4 h-4" /> {t('decks.nouveau_deck')}</button>
          <button onClick={() => setImporting(true)} className="btn-secondary text-sm py-2.5 px-4 rounded-xl"><FileInput className="w-4 h-4" /> {t('scanner.importer')}</button>
        </div>
        <button onClick={() => setBuildable(true)} className="btn-secondary w-full lg:w-auto lg:px-6 text-sm">{t('matchs.avec_mes_cartes')}</button>
        <button onClick={openBoosterRoom} className="btn-secondary w-full lg:w-auto lg:px-6 text-sm">{t('boosters.scelle_d_entrainement')}</button>
        {importing && (
          <ImportDeckDialog
            onClose={() => setImporting(false)}
            onImport={(d) => {
              const saved = decks.save({ note: '', ...d, name: d.name || `Deck ${decks.items.length + 1}` });
              setImporting(false);
              setOpenId(saved.id);
            }}
          />
        )}
        {decks.items.length === 0 && (
          <p className="text-xs text-rift-400 text-center py-8">{t('boites.aucun_deck_creez_en_un_choisissez')}</p>
        )}
        {decks.items.length > 0 && (
          <button onClick={() => setMissingView(true)} className="btn-secondary w-full lg:w-auto lg:px-6 text-sm">
            <Heart className="w-4 h-4" /> {t('boites.ce_qui_me_manque_pour_tous')}
          </button>
        )}
        {decks.items.length > 0 && <LibraryTools library={library} />}
        {/* PC: decks side by side */}
        <div className="space-y-3 lg:space-y-0 lg:grid lg:grid-cols-2 2xl:grid-cols-3 lg:gap-3">
        {library.list.map(({ d, own }) => {
          const check = validateDeck(d);
          const inDeck = copies.filter(c => c.deckId === d.id).length;
          return (
            <LibraryItem library={library} deck={d} key={d.id}>
            <button onClick={() => setOpenId(d.id)} className="deck-row w-full text-left flex items-center gap-3 rounded-xl bg-rift-800/60 border border-rift-600/20 p-2.5 hover:border-gold-400/40">
              <div className="w-12 h-16 lg:w-[72px] lg:h-[100px] rounded-md overflow-hidden bg-rift-900 flex-shrink-0 flex items-center justify-center">
                {d.legendId
                  ? <img src={thumbSrc(d.legendId)} onError={e => handleImageError(e, d.legendId)} alt="" loading="lazy" className="w-full h-full object-cover" />
                  : <Swords className="w-5 h-5 text-rift-500" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm lg:text-base font-semibold text-rift-100 truncate">{d.name}</p>
                <p className="text-[12px] text-rift-400 truncate">{check.legend ? getLocalizedName(check.legend, displayLanguage()) : t('decks.pas_de_legende')}</p>
                <p className="text-[12px] flex flex-wrap items-center gap-1">
                  {check.ok
                    ? <span className="text-green-400 flex items-center gap-1 basis-full"><CheckCircle className="w-3 h-3" /> {t('decks.valide')} · {check.counts.main}/40</span>
                    : <span className="text-amber-400 flex items-center gap-1 basis-full"><AlertTriangle className="w-3 h-3 flex-shrink-0" /> {t('decks.a_completer_principal_40_runes_12', { main: check.counts.main, rune: check.counts.rune, field: check.counts.battlefield })}</span>}
                  <span className="text-rift-500">{inDeck} {t('boites.rangees')}</span>
                  {own.missing > 0
                    ? <span className="text-red-400">· {own.missing} {t('meta.manquantes_2')}</span>
                    : (d.cards || []).length > 0 && <span className="text-green-400">· {t('boites.montable_avec_votre_collection')}</span>}
                  {prices && <span className="text-gold-400">· {deckPriceText(prices, d)}</span>}
                  {org.loans.items.some(l => !isBorrow(l) && l.deckId === d.id && !l.returnedAt) && <span className="text-sky-300 flex items-center gap-0.5">· <UserCheck className="w-3 h-3" /> {t('decks.prete')}</span>}
                </p>
              </div>
            </button>
            <DeckMenu deck={d} actions={actions} onOpen={() => setOpenId(d.id)} />
            </LibraryItem>
          );
        })}
        </div>
      </div>
    </div>
  );
}
