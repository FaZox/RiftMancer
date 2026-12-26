import { stockKey } from '../../lib/deckAvailability.js';
import DeckStockSummary from './DeckStockSummary.jsx';
import TournamentPrep from '../jeux/TournamentPrep.jsx';
import { readNextEvent } from '../../lib/arena.js';
import React, { useEffect, useMemo, useState, lazy, Suspense } from 'react';
import { requestOpen } from '../../lib/navRequest.js';
import { openMatchups } from '../../lib/featureTips.js';
import { HandDialog, HandIcon } from './DeckTools.jsx';
import {
  ArrowLeft, Plus, Minus, Trash2, Heart, Undo2, BarChart3, Crown, Star,
  Share2, UserCheck, Users, Swords, ArrowDownToLine, ArrowUpFromLine, Compass, LayoutGrid } from 'lucide-react';
import { RiftCard } from '../collection/RiftCard.jsx';
import CardPicker from './CardPicker.jsx';
import { ExportDeckDialog, LendDeckDialog } from './DeckDialogs.jsx';
import DeckCurve from './DeckCurve.jsx';
import { FormatChip, DeckCheckBanner } from './DeckFormat.jsx';
import StatusPill from '../common/StatusPill.jsx';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { thumbSrc, fullImageSrc, downloadedImageSrc, handleImageError } from '../../lib/nativeAssets.js';
import {
  ZONES, RULES, isChampionFor, legendChampion,
  cardDomains,
} from '../../lib/deckRules.js';
import { domainLabel, DOMAIN_COLORS } from '../../data/sampleCards.js';
import { estimateText } from '../../lib/prices.js';

import { useBackHandler } from '../../lib/backButton.js';
import useDeckEditor, { deckZoomControls } from '../../hooks/useDeckEditor.js';
import CardReliquary from '../collection/CardReliquary.jsx';
import CardmarketWantsButton from '../common/CardmarketWantsButton.jsx';
import { useDialog } from '../common/Dialog.jsx';
import DeckVersions from './DeckVersions.jsx';
import OpponentNotes from './OpponentNotes.jsx';
import { t, locale } from '../../lib/i18n.js';
import { readPlayStyle, subscribePlayStyle } from '../../lib/playStyle.js';

import { groupKey } from '../../lib/cardsBrowser.js';
import { ownedByOracle } from '../../lib/friendLists.js';

import DeckBoard from '../board/DeckBoard.jsx';
import { LenderSheet } from '../jeux/bourse.jsx';
import { navLabelNow } from '../../lib/navLabels.js';

const DeckCoach = lazy(() => import('./DeckCoach.jsx'));
/**
 * Deck editor: list of cards (independent of what you own), rule check, and
 * the link with your physical copies (which copies are in this deck, what is
 * missing).
 */
export default function DeckEditor({ deck, decks, org, copies, ownedByCard, collection, wishlist, cardActions, onBack }) {
  useBackHandler(true, onBack);
  const [picker, setPicker] = useState(null); // null | 'cards' | 'legend' | 'champion'
  const [dialog, setDialog] = useState(null); // null | 'export' | 'lend' | 'borrow'
  const [playStyle, setPlayStyle] = useState(() => readPlayStyle());
  useEffect(() => subscribePlayStyle(setPlayStyle), []);
  const casual = playStyle === 'amis'; // vues Adversaires / Préparation : masquées pour les joueurs « entre amis »
  const [view, setView] = useState('deck'); // 'deck' | 'opponents' (lot 7.4)
  const [addTo, setAddTo] = useState('deck'); // where « Ajouter des cartes » puts cards: 'deck' | 'side'
  const ed = useDeckEditor({ deck, decks, org, copies, collection, wishlist });
  const { inform } = useDialog();
  // Card zoom opened from this deck (tap a card, or hold a card in « Ajouter »):
  // its buttons change the copies in the deck, not in the collection.
  const [zoomId, setZoomId] = useState(null);
  const [boardOpen, setBoardOpen] = useState(false); // planche plein écran (PLAN-planche-deck.md)
  const onOpen = (id) => setZoomId(id);
  // possédés par oracle (comme la Table de jeu) pour « Voir possédés » de la planche
  const ownedOracle = useMemo(() => {
    const groups = ownedByOracle(collection.stacks);
    return (cardId) => groups.get(groupKey(getMatcher().getCardData(cardId))) || 0;
  }, [collection.stacks]);
  const {
    m, people, activeLoan, lendable, check, own, inThisDeck, legend, champion, money,
    save, slots, countOf, setQty, assign, release, wishMissing, toggleSide, lendDeck, giveBack,
  } = ed;
  const addCard = (c) => { if (ed.addCard(c, addTo === 'side') === 'legend') setPicker(null); };
  const pickChampion = (c) => { ed.pickChampion(c); setPicker(null); };
  const removeDeck = () => ed.removeDeck(onBack);

  // One zone of the list (Deck, Runes, Champs de bataille, Réserve)
  const renderZone = (z) => {
    const zs = slots.filter(s => s.zone === z.id)
      .map(s => ({ ...s, card: m.getCardData(s.cardId) }))
      .filter(s => s.card)
      .sort((a, b) => (a.card.energy ?? 99) - (b.card.energy ?? 99) || a.card.name.localeCompare(b.card.name));
    const total = zs.reduce((n, s) => n + s.quantity, 0);
    return (
      <section key={z.id} className="space-y-1.5">
        <h3 className="font-display text-[14px] font-bold text-gold-400">
          {z.label} · {total}
          {z.id === 'side' && <span className="font-body font-normal text-[12px] text-rift-400"> / {RULES.sideboard} {t('decks.en_tournoi')}</span>}
        </h3>
        {zs.length === 0 && (
          <p className="text-[12px] text-rift-500">
            {z.id === 'side'
              ? t('decks.aucune_carte_appuyez_sur_reserve_sur')
              : t('collection.aucune_carte')}
          </p>
        )}
        {/* PC (wide screens): two columns of rows */}
        <div className="2xl:grid 2xl:grid-cols-2 2xl:gap-x-6">
        {zs.map(s => {
          const o = own.byName.get(stockKey(s.card));
          const movable = s.zone !== 'rune' && s.zone !== 'battlefield';
          const last = s.quantity === 1;
          return (
            <div key={s.cardId + s.zone} className="flex items-center gap-2 py-1.5 border-b border-rift-600/50">
              <button onClick={() => onOpen(s.cardId)} className="w-9 h-12 lg:w-11 lg:h-[60px] rounded-md overflow-hidden flex-shrink-0 bg-rift-800">
                <img src={thumbSrc(s.cardId)} onError={e => handleImageError(e, s.cardId)} alt="" loading="lazy" className={`w-full h-full object-cover ${check.bannedIds.has(s.cardId) ? 'brightness-[.4]' : ''}`} />
              </button>
              <div className="flex-1 min-w-0">
                <p className="text-xs lg:text-sm font-semibold text-rift-100 truncate">
                  {s.card.energy != null && <span className="hexagon inline-flex w-[22px] h-[22px] items-center justify-center bg-[#1d3a5c] text-[#8fd0ff] text-[12px] font-bold mr-1.5 align-middle">{s.card.energy}</span>}
                  {getLocalizedName(s.card, displayLanguage())}
                  {deck.championId === s.cardId && <Star className="inline w-3 h-3 ml-1 text-gold-400" />}
                  {check.bannedIds.has(s.cardId) && <StatusPill kind="bannie" className="ml-1.5 align-middle" />}
                </p>
                {o && (
                  <p className="text-[12px] lg:text-xs text-rift-400">
                    {s.card.might != null && (
                      <span title={t('cartes.puissance')} className="inline-flex items-center gap-0.5 px-1 mr-1.5 bg-[#4a1f1a] border border-[#e2463a]/50 text-[#ffb4a2] font-bold align-middle">
                        <Swords className="w-2.5 h-2.5" />{s.card.might}
                      </span>
                    )}
                    {o.inDeck} {t('decks.dans_le_deck_2')} {o.free} {t('decks.libre')}{o.free > 1 ? 's' : ''}
                    {o.missing > 0 && <span className="text-red-400"> · {o.missing} {t('collection.manquante')}{o.missing > 1 ? 's' : ''}</span>}
                  </p>
                )}
              </div>
              {movable && (
                <button onClick={() => toggleSide(s)} title={s.zone === 'side' ? t('decks.remettre_dans_le_deck') : t('decks.mettre_en_reserve_sideboard')}
                  className="h-9 px-2 bg-rift-800 border border-rift-600 flex items-center gap-1 text-[12px] text-rift-300">
                  {s.zone === 'side'
                    ? <><ArrowUpFromLine className="w-3.5 h-3.5" /> {t('matchs.deck_2')}</>
                    : <><ArrowDownToLine className="w-3.5 h-3.5" /> {t('decks.reserve_2')}</>}
                </button>
              )}
              <div className="flex items-center gap-0.5">
                <button onClick={() => setQty(s.cardId, s.zone, s.quantity - 1)}
                  aria-label={last ? t('matchs.retirer_la_carte') : t('scanner.retirer_un_exemplaire')} title={last ? t('matchs.retirer_la_carte') : t('scanner.retirer_un_exemplaire')}
                  className={`w-9 h-9 bg-rift-800 border flex items-center justify-center ${last ? 'border-red-400/50 text-red-400' : 'border-rift-600 text-rift-200'}`}>
                  {last ? <Trash2 className="w-4 h-4" /> : <Minus className="w-3.5 h-3.5" />}
                </button>
                <span className="w-6 text-center text-sm font-mono text-rift-100">{s.quantity}</span>
                <button onClick={() => setQty(s.cardId, s.zone, s.quantity + 1)} aria-label={t('collection.ajouter_un_exemplaire')}
                  className="w-9 h-9 bg-rift-800 border border-rift-600 flex items-center justify-center text-rift-200"><Plus className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          );
        })}
        </div>
      </section>
    );
  };

  // Physical copies and other options: last on the phone, left column on the PC
  const copiesBlock = (
    <>
          <h3 className="font-display text-[14px] font-bold text-gold-400 pt-2">{t('decks.mes_exemplaires')}</h3>
          <div className="panel p-3 space-y-2">
            <p className="text-[13px] text-rift-200">
              <strong>{inThisDeck}</strong> {t('collection.exemplaire')}{inThisDeck > 1 ? 's' : ''} {t('decks.range')}{inThisDeck > 1 ? 's' : ''} {t('decks.dans_ce_deck')}
              {own.missing > 0
                ? <> · <span className="text-red-400">{t('decks.il_manque')} {own.missing} {t('collection.carte')}{own.missing > 1 ? 's' : ''}</span> {t('decks.ni_dans_le_deck_ni_libres')}</>
                : <> · <span className="text-green-400">{t('decks.toutes_les_cartes_sont_disponibles')}</span></>}
            </p>
            <DeckStockSummary ownership={own} copies={copies} boxes={org.boxes.items} />
            <div className="flex flex-wrap gap-2">
              <button onClick={assign} className="btn-primary text-xs py-1.5 px-3 rounded-xl">{t('decks.mettre_mes_exemplaires_libres_dans_ce')}</button>
              {inThisDeck > 0 && <button onClick={release} className="btn-ghost text-xs py-1.5 px-3 rounded-xl"><Undo2 className="w-3.5 h-3.5" /> {t('decks.vider_le_deck')}</button>}
              {own.missing > 0 && <button onClick={wishMissing} className="btn-ghost text-xs py-1.5 px-3 rounded-xl"><Heart className="w-3.5 h-3.5" /> {t('collection.manquantes_souhaits')}</button>}
              {own.missing > 0 && <button onClick={() => setDialog('borrow')} className="btn-ghost text-xs py-1.5 px-3 rounded-xl"><Users className="w-3.5 h-3.5" /> {t('valeur.qui_me_les_prete')}</button>}
              {own.missing > 0 && <CardmarketWantsButton items={ed.missingItems} label={t('decks.manquantes_cardmarket')} className="btn-ghost text-xs py-1.5 px-3 rounded-xl" />}
              {!activeLoan && lendable.length > 0 && (
                <button onClick={() => setDialog('lend')} className="btn-ghost text-xs py-1.5 px-3 rounded-xl"><UserCheck className="w-3.5 h-3.5" /> {t('decks.preter_le_deck')}</button>
              )}
            </div>
            {activeLoan && (
              <div className="flex items-center gap-2 rounded-lg bg-sky-500/10 border border-sky-500/30 px-2.5 py-1.5 text-xs text-sky-200">
                <UserCheck className="w-4 h-4 flex-shrink-0" />
                <span className="mr-auto">{t('decks.prete_a')} <strong>{people.byId.get(activeLoan.personId)?.name || '—'}</strong> {t('decks.depuis_le')} {new Date(activeLoan.startedAt).toLocaleDateString(locale())}</span>
                <button onClick={giveBack} className="btn-ghost text-[12px] py-1 px-2 rounded-lg text-green-400"><Undo2 className="w-3 h-3" /> {t('valeur.rendu')}</button>
              </div>
            )}
            {money && (
              <p className="text-xs text-rift-300">
                {t('decks.valeur_du_deck')} <span className="font-semibold text-gold-400">{estimateText(money)}</span>
                {(money.missingCost.priced + money.missingCost.unpriced > 0) && <> {t('decks.cartes_manquantes')} <span className="font-semibold text-red-300">{estimateText(money.missingCost)}</span></>}
                {money.unpriced > 0 && <span className="text-rift-500"> · {money.unpriced} {t('collection.sans_prix')}</span>}
              </p>
            )}
            <p className="text-[12px] text-rift-500">{t('decks.libre_exemplaire_qui_n_est_dans')}</p>
          </div>
    </>
  );

  return (
    <div className="play-tool deck-studio flex-1 overflow-y-auto pb-20 lg:pb-8">
      <div className="px-4 pt-4 pb-4 space-y-4 lg:px-8 lg:pt-6 lg:max-w-[1800px]">
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-end gap-2">
          <button onClick={onBack} className="p-2 rounded-lg text-rift-300 hover:bg-rift-700" aria-label={t('collection.retour')}><ArrowLeft className="w-5 h-5" /></button>
          <input
            value={deck.name}
            onChange={e => save({ name: e.target.value })}
            aria-label={t('decks.nom_du_deck')}
            className="flex-1 min-w-[calc(100%-4rem)] lg:min-w-0 h-11 px-2 bg-transparent border border-transparent hover:border-rift-600 font-display text-[19px] font-bold text-gold-400 focus:outline-none focus:border-gold-500/60"
          />
          <FormatChip value={check.format} onChange={(format) => save({ format })} />
          <DeckVersions deck={deck} matches={org.matches.items} onSave={(d) => decks.save({ id: deck.id, versions: d.versions, versionSeq: d.versionSeq })} />
        </div>
        <div className="seg" role="group" aria-label={t('decks.vue_du_deck')}>
          <button aria-pressed={view === 'deck'} onClick={() => setView('deck')}>{t('matchs.deck_2')}</button>
          {!casual && <button aria-pressed={view === 'opponents'} onClick={() => setView('opponents')}>{t('decks.adversaires')}</button>}
          {!casual && <button aria-pressed={view === 'prep'} onClick={() => setView('prep')}>{t('tournois.preparation_de_tournoi')}</button>}
        </div>

        {view === 'prep' && !casual ? <TournamentPrep event={readNextEvent(undefined, 'compet')} deck={deck} org={org} copies={copies}
          onEdit={() => setView('deck')} onPdf={() => setDialog('export')} /> : view === 'opponents' && !casual ? (
          <OpponentNotes deck={deck} matches={org.matches.items} onSave={(d, base) => decks.saveConfirmed({ id: d.id, opponents: d.opponents }, base)} />
        ) : (<>

        {/* PC: two columns — legend, champion and rules on the left, cards on the right */}
        <div className="space-y-4 lg:space-y-0 lg:flex lg:gap-8 lg:items-start">
          <aside className="space-y-4 lg:w-[400px] xl:w-[440px] 2xl:w-[520px] lg:flex-shrink-0">
            {/* Legend + chosen champion, each rising out of its rift */}
            <div className="grid grid-cols-2 gap-3">
              <HeroStage
                label={t('cartes.legende')} icon={Crown} card={legend} legend
                sub={legend ? cardDomains(legend).map(domainLabel).join(' · ') : t('decks.definit_les_2_domaines_du_deck')}
                onPick={() => setPicker('legend')} onOpen={onOpen}
              />
              <HeroStage
                label={t('meta.champion_choisi')} icon={Star} card={champion}
                sub={legend ? t('decks.unite', { legendChampion: legendChampion(legend) }) : t('decks.choisissez_d_abord_la_legende')}
                onPick={() => legend && setPicker('champion')} onOpen={onOpen} disabled={!legend}
              />
            </div>

            {/* Rules: counters + messages */}
            <div className="grid grid-cols-3 gap-2">
              {[
                ['Deck', check.counts.main, RULES.mainMin, check.counts.main === RULES.mainMin ? 'ok' : check.counts.main > RULES.mainMin ? 'warn' : 'todo'],
                ['Runes', check.counts.rune, RULES.runes, check.counts.rune === RULES.runes ? 'ok' : 'todo'],
                ['Champs', check.counts.battlefield, RULES.battlefields, check.counts.battlefield === RULES.battlefields ? 'ok' : 'todo'],
              ].map(([label, n, max, st]) => (
                <div key={label} className="bg-rift-800 px-2.5 py-2 border-b-2" style={{ borderColor: st === 'ok' ? '#7fd6a4' : st === 'warn' ? '#f0c27a' : '#e8a33a' }}>
                  <p className="font-display text-lg font-bold text-rift-100 leading-tight">{n}<span className="text-[13px] text-rift-400">/{max}</span></p>
                  <p className="text-xs text-rift-400">{label}</p>
                </div>
              ))}
            </div>
            <DeckCheckBanner check={check} onAddChampion={ed.addMissingChampion} />

            <div className="hidden lg:block space-y-4">{copiesBlock}</div>
          </aside>
          <div className="flex-1 min-w-0 space-y-4">


            {/* Cards: choose where « Ajouter » puts them (deck or sideboard) */}
            <div className="space-y-2 lg:space-y-0 lg:flex lg:gap-3">
              <div className="seg lg:flex-1" role="group" aria-label={t('decks.ajouter_dans')}>
                <button aria-pressed={addTo === 'deck'} onClick={() => setAddTo('deck')}>{t('decks.ajouter_au_deck')}</button>
                <button aria-pressed={addTo === 'side'} onClick={() => setAddTo('side')}>{t('decks.ajouter_en_reserve')}</button>
              </div>
              <button onClick={() => setPicker('cards')} className="btn-primary w-full lg:w-auto lg:px-8 text-[15px] min-h-[48px]">
                <Plus className="w-4 h-4" /> {addTo === 'side' ? t('decks.ajouter_des_cartes_en_reserve') : t('decks.ajouter_des_cartes')}
              </button>
            </div>

            {ZONES.map(z => renderZone(z))}

            <DeckCurve deck={deck} />

            <textarea
              value={deck.note || ''}
              onChange={e => save({ note: e.target.value })}
              rows={2}
              placeholder={t('decks.notes_strategie_mulligan')}
              className="w-full bg-rift-800/50 border border-rift-600/30 rounded-xl text-xs text-rift-100 p-2 focus:outline-none focus:border-gold-500/60"
            />

            <div className="flex flex-wrap gap-2">
              <button onClick={() => setDialog('export')} className="btn-ghost text-xs py-1.5 px-3 rounded-xl"><Share2 className="w-3.5 h-3.5" /> {t('decks.partager')}</button>
              <button onClick={() => setBoardOpen(true)} className="btn-ghost text-xs py-1.5 px-3 rounded-xl"><LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" /> {navLabelNow('planche')}</button>
              <button onClick={() => setDialog('hand')} className="btn-ghost text-xs py-1.5 px-3 rounded-xl disabled:opacity-45" disabled={check.counts.main === 0} title={check.counts.main === 0 ? t('decks.ajoute_d_abord_des_cartes') : undefined}><HandIcon className="w-3.5 h-3.5" /> {t('commun.tester_une_main')}</button>
              <button onClick={() => setDialog('coach')} className="btn-ghost text-xs py-1.5 px-3 rounded-xl disabled:opacity-45" disabled={check.counts.main === 0} title={check.counts.main === 0 ? t('decks.ajoute_d_abord_des_cartes') : undefined}><Compass className="w-4 h-4" /> {t('decks.coach')}</button>
              <button onClick={() => openMatchups(requestOpen, deck.id)} className="btn-ghost text-xs py-1.5 px-3 rounded-xl"><BarChart3 className="w-3.5 h-3.5" /> {t('commun.matchups_du_deck')}</button>
              <button onClick={removeDeck} className="btn-ghost text-xs py-1.5 px-3 rounded-xl text-red-400"><Trash2 className="w-3.5 h-3.5" /> {t('decks.supprimer_le_deck')}</button>
            </div>
            <div className="lg:hidden space-y-4">{copiesBlock}</div>
          </div>
        </div>
        </>)}
      </div>

      {dialog === 'export' && <ExportDeckDialog deck={deck} own={ed.own} onClose={() => setDialog(null)} />}
      {dialog === 'hand' && <HandDialog deck={deck} onClose={() => setDialog(null)} />}
      {dialog === 'coach' && <Suspense fallback={null}><DeckCoach deck={deck} decks={decks} copies={copies} loans={org.loans.items} onClose={() => setDialog(null)} /></Suspense>}
      {dialog === 'borrow' && <LenderSheet deck={deck} org={org} copies={copies} wishlist={wishlist} notify={(message) => inform({ title: t('nav.prets'), message })} onClose={() => setDialog(null)} />}
      {dialog === 'lend' && <LendDeckDialog deck={deck} count={lendable.length} people={people} onLend={lendDeck} onClose={() => setDialog(null)} />}
      {zoomId && (
        // above the « Ajouter » window (same z-index otherwise)
        <div className="relative z-[60]">
        <CardReliquary cardId={zoomId} stacks={collection.stacks} byCard={wishlist.byCard}
          onSetWanted={wishlist.setWanted} wishlist={wishlist} {...cardActions} org={org} onClose={() => setZoomId(null)}
          deckControls={deckZoomControls(ed, deck, ed.m.getCardData(zoomId), addTo === 'side' && picker === 'cards')} />
        </div>
      )}
      {picker === 'cards' && (
        <CardPicker title={t('decks.ajouter_a', { name: deck.name })} legend={legend} ownedByCard={ownedByCard} countOf={countOf} onPick={addCard} onClose={() => setPicker(null)} onZoom={onOpen} />
      )}
      {picker === 'legend' && (
        <CardPicker title={t('decks.choisir_la_legende')} onlyType="legend" ownedByCard={ownedByCard} onPick={addCard} onClose={() => setPicker(null)} onZoom={onOpen} />
      )}
      {picker === 'champion' && (
        <ChampionPicker legend={legend} ownedByCard={ownedByCard} onPick={pickChampion} onClose={() => setPicker(null)} onZoom={onOpen} />
      )}
      {boardOpen && (
        <DeckBoard open deck={deck} boardId={`deck:${deck.id}`} title={`${t('matchs.mon_deck')} · ${deck.name}`}
          footer={`RiftMancer · ${t('nav.decks')} · ${new Date().toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}`}
          ownedOf={ownedOracle} onClose={() => setBoardOpen(false)} layout="mobile" />
      )}
    </div>
  );
}

/** Legend / champion slot: the card alone, with its animation, big enough to read. */
function HeroStage({ label, icon: Icon, card, sub, onPick, onOpen, disabled, legend = false }) {
  const colors = (card ? cardDomains(card) : []).map(d => DOMAIN_COLORS[d]?.hex).filter(Boolean);
  if (!colors.length) colors.push(DOMAIN_COLORS.colorless.hex);
  return (
    <div className={`min-w-0 ${disabled ? 'opacity-50' : ''}`}>
      {card ? (
        <button onClick={() => onOpen(card.id)} className="block w-full px-2.5 lg:px-1.5 pt-3 pb-3" aria-label={`Voir ${getLocalizedName(card, displayLanguage())}`}>
          <RiftCard key={card.id} colors={colors} legend={legend} plaque={legend ? t('collection.legende') : null}>
            <HeroImage cardId={card.id} />
          </RiftCard>
        </button>
      ) : (
        <button onClick={onPick} disabled={disabled} style={{ aspectRatio: '744 / 1039' }}
          className="w-full flex flex-col items-center justify-center gap-2 bg-[#07060d] border border-dashed border-rift-600 text-rift-400">
          <Icon className="w-7 h-7" />
          <span className="text-xs">{t('decks.choisir')}</span>
        </button>
      )}
      <div className="pt-1.5 text-center">
        <p className="text-[12px] text-rift-400 uppercase tracking-wider">{label}</p>
        <p className="text-[13px] font-semibold text-rift-100 truncate">{card ? getLocalizedName(card, displayLanguage()) : '—'}</p>
        <p className="text-[12px] text-rift-500 truncate">{sub}</p>
        {card && <button onClick={onPick} disabled={disabled} className="text-[12px] min-h-[44px] text-gold-400 hover:underline mt-0.5">{t('decks.changer')}</button>}
      </div>
    </div>
  );
}

/** Full-size image (readable), thumbnail shown until it is loaded. */
function HeroImage({ cardId }) {
  const [src, setSrc] = useState(thumbSrc(cardId));
  useEffect(() => {
    const sources = [fullImageSrc(cardId), downloadedImageSrc(cardId)].filter(Boolean);
    const img = new Image();
    let i = 0;
    img.onload = () => setSrc(sources[i]);
    img.onerror = () => { if (++i < sources.length) img.src = sources[i]; };
    img.src = sources[0];
    return () => { img.onload = null; img.onerror = null; };
  }, [cardId]);
  return <img src={src} onError={e => handleImageError(e, cardId)} alt="" className="block w-full h-auto" />;
}

function ChampionPicker({ legend, ownedByCard, onPick, onClose, onZoom }) {
  const { inform } = useDialog();
  const options = getMatcher().cards
    .map(c => getMatcher().getCardData(c.id))
    .filter(c => c && isChampionFor(c, legend));
  return (
    <CardPicker
      title={t('decks.choisir_le_champion_2', { legendChampion: legendChampion(legend) })}
      onlyType="unit"
      initialQuery={legendChampion(legend) || ''}
      legend={legend}
      ownedByCard={ownedByCard}
      onPick={(c) => (options.some(o => o.id === c.id) ? onPick(c) : inform({ title: t('decks.champion_impossible'), message: t('decks.le_champion_doit_etre_une_unite', { legendChampion: legendChampion(legend) }) }))}
      onZoom={onZoom}
      onClose={onClose}
    />
  );
}
