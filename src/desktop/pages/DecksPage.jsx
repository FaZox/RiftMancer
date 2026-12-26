import { LibraryTools, LibraryItem, useDeckLibrary } from '../../components/organize/DeckLibrary.jsx';
import { DeckMenu, useDeckActions } from '../../components/organize/DeckActions.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import React, { useEffect, useMemo, useState } from 'react';
import { Plus, FileInput, Heart, CheckCircle, Crown, Swords } from 'lucide-react';
import { getPrefs } from '../../lib/uiPrefs.js';
import CardReliquary from '../../components/collection/CardReliquary.jsx';
import MissingForDecks from '../../components/organize/MissingForDecks.jsx';
import BuildableDecks from '../../components/organize/BuildableDecks.jsx';
import { ImportDeckDialog } from '../../components/organize/DeckDialogs.jsx';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { validateDeck, cardDomains } from '../../lib/deckRules.js';
import { usePrices, deckPriceText } from '../../lib/prices.js';
import { DOMAIN_COLORS } from '../../data/sampleCards.js';
import { DeckWorkspace } from './DeckWorkspace.jsx';
import { takeRequest, onRequest } from '../../lib/navRequest.js';
import { t } from '../../lib/i18n.js';
import { isBorrow } from '../../lib/bourse.js';
import { deckTitleOf, DeckSubtitle } from '../../components/common/DeckTitle.jsx';
import { sameNameNumbers } from '../../lib/deckPresentation.js';
import DeckRack from '../../components/jeux/DeckRack.jsx';
import { openBoosterRoom } from '../../components/boosters/openBoosterRoom.js';

/**
 * PC decks. Home: every deck as a tile. Editor: the deck on the left (legend,
 * champion, rules, cards as pictures), the card catalog always open on the
 * right — click a card to add it.
 */
export default function DecksPage({ collection, org, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage, showNotification }) {
  const cardActions = { onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage };
  const { decks } = org;
  const copies = collection.copies;
  const [openId, setOpenId] = useState(() => takeRequest('deck')?.id || null);
  // Global search: « open this deck » while this page is shown
  useEffect(() => onRequest((q) => { if (q.kind === 'deck') { takeRequest('deck'); setOpenId(q.id); } }), []);
  const [importing, setImporting] = useState(() => !!takeRequest('deckImport'));
  const [missing, setMissing] = useState(false);
  const [buildable, setBuildable] = useState(() => !!takeRequest('buildable'));
  const [zoom, setZoom] = useState(null);
  const ownedByCard = useMemo(() => {
    const m = new Map();
    for (const c of copies) m.set(c.cardId, (m.get(c.cardId) || 0) + 1);
    return m;
  }, [copies]);
  useEffect(() => onRequest((q) => {
    if (q.kind !== 'buildable' && q.kind !== 'deckImport') return;
    takeRequest(q.kind); setOpenId(null); setMissing(false);
    setBuildable(q.kind === 'buildable'); setImporting(q.kind === 'deckImport');
  }), []);
  const library = useDeckLibrary(decks.items, copies, org.loans.items);
  const actions = useDeckActions({ decks, org, collection });
  const open = openId && decks.byId.get(openId);
  const numbers = sameNameNumbers(decks.items);

  const zoomView = zoom && (
    <CardReliquary cardId={zoom} stacks={collection.stacks} byCard={wishlist.byCard}
      onSetWanted={wishlist.setWanted} wishlist={wishlist} {...cardActions} onClose={() => setZoom(null)} />
  );

  if (buildable) return <><BuildableDecks collection={collection} org={org} copies={copies} wishlist={wishlist} notify={showNotification} onOpenCard={setZoom} onBack={() => setBuildable(false)} />{zoomView}</>;
  if (missing) {
    return (
      <div className="play-tool decks-home flex-1 min-h-0 flex flex-col">
        <MissingForDecks decks={decks} copies={copies} loans={org.loans.items} wishlist={wishlist} onOpen={setZoom} onBack={() => setMissing(false)} />
        {zoomView}
      </div>
    );
  }
  if (open) {
    return (
      <>
        <DeckWorkspace deck={open} decks={decks} org={org} copies={copies} collection={collection} wishlist={wishlist}
          ownedByCard={ownedByCard} cardActions={cardActions} onBack={() => setOpenId(null)} />
        {zoomView}
      </>
    );
  }

  const create = () => {
    const d = decks.save({ name: `Deck ${decks.items.length + 1}`, legendId: null, championId: null, cards: [], note: '', format: getPrefs().gameFormat || 'standard' });
    setOpenId(d.id);
  };
  const rack = document.documentElement.dataset.universe === 'jeux' && !library.compact;
  return (
    <div className="play-tool decks-home flex-1 min-h-0 flex flex-col">
      <header className="flex-shrink-0 px-8 pt-7 pb-4 flex items-end gap-4 border-b border-gold-500/15">
        <div>
          <h1 className="h-title text-[28px] leading-none">{t('nav.decks')}</h1>
          <p className="text-sm text-rift-400 mt-2">{decks.items.length} {t('decks.deck')}{decks.items.length > 1 ? 's' : ''}</p>
        </div>
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          <button onClick={openBoosterRoom} className="btn-ghost min-h-[44px] px-4 text-sm">{t('boosters.scelle_d_entrainement')}</button>
          <button onClick={() => setBuildable(true)} className="btn-ghost min-h-[44px] px-4 text-sm">{t('matchs.avec_mes_cartes')}</button>
          {decks.items.length > 0 && (
            <button onClick={() => setMissing(true)} className="btn-ghost h-10 px-4 text-sm"><Heart className="w-4 h-4" /> {t('meta.ce_qui_me_manque')}</button>
          )}
          <button onClick={() => setImporting(true)} className="btn-secondary h-10 px-4 text-sm"><FileInput className="w-4 h-4" /> {t('matchs.importer_une_liste')}</button>
          {!rack && <button onClick={create} className="btn-primary h-10 px-5 text-sm"><Plus className="w-4 h-4" /> {t('decks.nouveau_deck')}</button>}
        </div>
      </header>
      <div className="flex-1 min-h-0 overflow-y-auto px-8 py-6">
        {decks.items.length === 0 && !rack ? (
          <EmptyState icon={Swords} title={t('decks.aucun_deck')} hint={t('decks.cree_un_deck_choisis_sa_legende')} actionLabel={t('decks.nouveau_deck')} onAction={create} />
        ) : (
          <div>
          <LibraryTools library={library} />
          {rack ? <DeckRack library={library} numbers={numbers} matches={org.matches.items} actions={actions} onOpen={setOpenId} onCreate={create} /> : (
          <div className="grid gap-5" style={{ gridTemplateColumns: library.compact ? '1fr' : 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))' }}>
            {library.list.map(({ d, own }) => <LibraryItem library={library} deck={d} key={d.id}>
              <DeckTile deck={d} own={own} org={org} number={numbers.get(d.id)} onOpen={() => setOpenId(d.id)} />
              <DeckMenu deck={d} actions={actions} onOpen={() => setOpenId(d.id)} />
            </LibraryItem>)}
          </div>)}
          </div>
        )}
      </div>
      {importing && (
        <ImportDeckDialog onClose={() => setImporting(false)}
          onImport={(d) => {
            const saved = decks.save({ note: '', ...d, name: d.name || `Deck ${decks.items.length + 1}` });
            setImporting(false);
            setOpenId(saved.id);
          }} />
      )}
    </div>
  );
}

function DeckTile({ deck, own, org, number, onOpen }) {
  const view = deckTitleOf(deck);
  const check = validateDeck(deck);

  const { prices } = usePrices();
  const color = check.legend ? DOMAIN_COLORS[cardDomains(check.legend)[0]]?.hex : null;
  const lent = org.loans.items.some(l => !isBorrow(l) && l.deckId === deck.id && !l.returnedAt);
  return (
    <button onClick={onOpen} className="arena-deck-tile text-left bg-rift-800/60 border border-rift-600/50 hover:border-gold-500/60 transition-colors flex flex-col">
      <div className="relative h-[190px] overflow-hidden flex items-end justify-center gap-3 pb-4"
        style={{ background: `radial-gradient(circle at 50% 100%, ${color || '#3a4258'}55, transparent 70%), #0b0f19` }}>
        {deck.legendId ? (
          <>
            <img src={thumbSrc(deck.legendId)} onError={e => handleImageError(e, deck.legendId)} alt="" loading="lazy" className="h-[150px] shadow-[0_8px_24px_rgba(0,0,0,.6)] -rotate-3" />
            {deck.championId && <img src={thumbSrc(deck.championId)} onError={e => handleImageError(e, deck.championId)} alt="" loading="lazy" className="h-[150px] shadow-[0_8px_24px_rgba(0,0,0,.6)] rotate-3" />}
          </>
        ) : <Crown className="w-12 h-12 text-rift-500 mb-12" />}
      </div>
      <div className="p-4 space-y-1.5 min-w-0">
        <p className="font-display text-lg font-bold text-gold-400 break-words">{view.title}{number ? ` · ${t('collection.liste', { n: number })}` : ''}</p>
        <p className="text-sm text-rift-300 break-words"><DeckSubtitle view={view} /></p>
        <p className="text-sm text-rift-300 truncate">{check.legend ? getLocalizedName(check.legend, displayLanguage()) : t('decks.pas_de_legende')}</p>
        <p className="text-sm flex flex-wrap gap-x-2">
          {check.ok
            ? <span className="text-[#7fd6a4] flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5" /> {t('decks.valide')} · {check.counts.main}/40</span>
            : <span className="text-[#f0c27a]">{t('decks.a_completer_principal_40_runes_12', { main: check.counts.main, rune: check.counts.rune, field: check.counts.battlefield })}</span>}
          {own.missing > 0 ? <span className="text-[#ff8a80]">{t('decks.exemplaire_s_indisponible_s', { n: own.missing })}</span>
            : (deck.cards || []).length > 0 && <span className="text-[#7fd6a4]">{t('decks.montable')}</span>}
          {prices && <span className="text-gold-400 font-semibold">{t('decks.valeur_de_la_liste', { price: deckPriceText(prices, deck) })}</span>}
          {lent && <span className="text-sky-300">{t('decks.prete')}</span>}
        </p>
      </div>
    </button>
  );
}
