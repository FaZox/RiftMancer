import { stockKey } from '../../lib/deckAvailability.js';
import DeckStockSummary from '../../components/organize/DeckStockSummary.jsx';
import TournamentPrep from '../../components/jeux/TournamentPrep.jsx';
import { readNextEvent } from '../../lib/arena.js';
// PC deck editor (layout B: deck | catalog | preview).
import { zoomGesture } from '../../lib/zoomGesture.js';
import React, { useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { ArrowLeft, Plus, Minus, Heart, Share2, Trash2, UserCheck, Undo2, BarChart3, Crown, Star, ArrowDownToLine, ArrowUpFromLine, Users, Compass, LayoutGrid } from 'lucide-react';
import useDeckEditor, { deckZoomControls } from '../../hooks/useDeckEditor.js';
import { readPlayStyle, subscribePlayStyle } from '../../lib/playStyle.js';
import CardmarketWantsButton from '../../components/common/CardmarketWantsButton.jsx';
import { RiftCard } from '../../components/collection/RiftCard.jsx';
import CardReliquary from '../../components/collection/CardReliquary.jsx';
import DeckCurve from '../../components/organize/DeckCurve.jsx';
import { ExportDeckDialog, LendDeckDialog } from '../../components/organize/DeckDialogs.jsx';
import { requestOpen } from '../../lib/navRequest.js';
import { openMatchups } from '../../lib/featureTips.js';
import { HandDialog, HandIcon } from '../../components/organize/DeckTools.jsx';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { fullImageSrc, handleImageError } from '../../lib/nativeAssets.js';
import { ZONES, RULES, cardDomains, legendChampion, isChampionFor } from '../../lib/deckRules.js';
import { estimateText, unitPrice, euro } from '../../lib/prices.js';
import { domainLabel, DOMAIN_COLORS } from '../../data/sampleCards.js';
import { catalogDefault, CATALOG_MIN, Catalog, DECK_MIN, previewWidth, PreviewColumn } from './DeckCatalog.jsx';
import { FormatChip, DeckCheckBanner } from '../../components/organize/DeckFormat.jsx';
import StatusPill from '../../components/common/StatusPill.jsx';
import { useDialog } from '../../components/common/Dialog.jsx';
import DeckVersions from '../../components/organize/DeckVersions.jsx';
import OpponentNotes from '../../components/organize/OpponentNotes.jsx';
import { t, locale } from '../../lib/i18n.js';

import { getMatcher } from '../../lib/cardMatcher.js';
import { groupKey } from '../../lib/cardsBrowser.js';
import { ownedByOracle } from '../../lib/friendLists.js';

import DeckBoard from '../../components/board/DeckBoard.jsx';
import { LenderSheet } from '../../components/jeux/bourse.jsx';
import { navLabelNow } from '../../lib/navLabels.js';

const DeckCoach = lazy(() => import('../../components/organize/DeckCoach.jsx'));

// ─── Editor ────────────────────────────────────────────────────────────────
export function DeckWorkspace({ deck, decks, org, copies, collection, wishlist, ownedByCard, cardActions, onBack }) {
  const [playStyle, setPlayStyle] = useState(() => readPlayStyle());
  useEffect(() => subscribePlayStyle(setPlayStyle), []);
  const casual = playStyle === 'amis'; // Adversaires / Préparation masquées, comme au téléphone
  const { inform } = useDialog();
  const ed = useDeckEditor({ deck, decks, org, copies, collection, wishlist });
  // Zoom opened from this deck: − / + change the deck, not the collection
  const [zoomId, setZoomId] = useState(null);
  const [view, setView] = useState('deck'); // 'deck' | 'opponents' (lot 7.4)
  const onOpen = (id) => setZoomId(id);
  const { m, check, own, legend, champion, money, slots, countOf, setQty, toggleSide, save, inThisDeck, lendable, activeLoan } = ed;
  const [dialog, setDialog] = useState(null); // 'export' | 'lend' | 'borrow'
  const [boardOpen, setBoardOpen] = useState(false); // planche plein écran (PLAN-planche-deck.md)
  // possédés par oracle (comme la Table de jeu) pour « Voir possédés » de la planche
  const ownedOracle = useMemo(() => {
    const groups = ownedByOracle(collection.stacks);
    return (cardId) => groups.get(groupKey(getMatcher().getCardData(cardId))) || 0;
  }, [collection.stacks]);
  // raccourci P : ouvre la planche depuis le deck ouvert
  useEffect(() => {
    const onKey = (e) => {
      if (e.key.toLowerCase() === 'p' && !dialog && !zoomId && !/INPUT|TEXTAREA/.test(e.target?.tagName || '')) setBoardOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, zoomId]);
  const [pick, setPick] = useState(legend ? 'cards' : 'legend'); // what the catalog adds: cards | legend | champion
  const [toSide, setToSide] = useState(false);
  const [catalogW, setCatalogW] = useState(() => {
    try { return Number(localStorage.getItem('rb.pc.catalogW')) || catalogDefault(); } catch { return catalogDefault(); }
  });
  const rowRef = useRef(null);
  // Drag the left edge of the catalog. The deck keeps at least DECK_MIN px,
  // the catalog at least CATALOG_MIN px; the rest adapts by itself.
  const startResize = (e) => {
    e.preventDefault();
    const row = rowRef.current.getBoundingClientRect();
    const move = (ev) => {
      const w = Math.round(row.right - ev.clientX);
      setCatalogW(Math.max(CATALOG_MIN, Math.min(row.width - DECK_MIN - previewWidth(), w)));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      setCatalogW(w => { try { localStorage.setItem('rb.pc.catalogW', String(w)); } catch { /* ignore */ } return w; });
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const onPick = (c) => {
    if (pick === 'champion') {
      if (!isChampionFor(c, legend)) { inform({ title: t('decks.champion_impossible'), message: t('decks.le_champion_doit_etre_une_unite', { legendChampion: legendChampion(legend) }) }); return; }
      ed.pickChampion(c); setPick('cards'); return;
    }
    if (ed.addCard(c, toSide) === 'legend') setPick(champion ? 'cards' : 'champion');
  };
  const addTo = (c, side) => { ed.addCard(c, side); };
  // Card shown in the « Aperçu » column (last hovered, in the deck or the catalog)
  const [preview, setPreview] = useState(null);
  const shown = preview || legend; // nothing hovered yet: the deck's Legend
  // 3 cards per row by default: big enough to read the cards' text
  const [perRow, setPerRowState] = useState(() => { try { return Number(localStorage.getItem('rb.pc.deckPerRow3')) || 3; } catch { return 3; } });
  const setPerRow = (n) => { setPerRowState(n); try { localStorage.setItem('rb.pc.deckPerRow3', String(n)); } catch { /* ignore */ } };
  const [sortBy, setSortByState] = useState(() => { try { return localStorage.getItem('rb.pc.deckSort') || 'cost'; } catch { return 'cost'; } });
  const setSortBy = (v) => { setSortByState(v); try { localStorage.setItem('rb.pc.deckSort', v); } catch { /* ignore */ } };
  const priceOf = (id) => (ed.prices ? unitPrice(ed.prices, id) : null);

  const zones = ZONES.map(z => {
    const items = slots.filter(s => s.zone === z.id).map(s => ({ ...s, card: m.getCardData(s.cardId) })).filter(s => s.card)
      .sort((a, b) => {
        const byName = getLocalizedName(a.card, displayLanguage()).localeCompare(getLocalizedName(b.card, displayLanguage()));
        if (sortBy === 'price') return (priceOf(b.cardId) ?? -1) - (priceOf(a.cardId) ?? -1) || byName;
        if (sortBy === 'name') return byName;
        return (a.card.energy ?? 99) - (b.card.energy ?? 99) || byName;
      });
    return { ...z, items, total: items.reduce((n, s) => n + s.quantity, 0) };
  });

  const byZone = Object.fromEntries(zones.map(z => [z.id, z]));
  const zMain = byZone.main, zRune = byZone.rune, zBf = byZone.battlefield, zSide = byZone.side;
  const gauges = [
    [t('matchs.deck_2'), check.counts.main, RULES.mainMin, check.counts.main >= RULES.mainMin],
    [t('decks.runes'), check.counts.rune, RULES.runes, check.counts.rune === RULES.runes],
    [t('decks.champs_de_bataille'), check.counts.battlefield, RULES.battlefields, check.counts.battlefield === RULES.battlefields],
    [t('decks.reserve_2'), check.counts.side, RULES.sideboard, check.counts.side <= RULES.sideboard],
  ];
  const sideOver = Math.max(0, zSide.total - RULES.sideboard);
  const cardProps = (s) => ({
    slot: s, own: own.byName.get(stockKey(s.card)), champion: deck.championId === s.cardId, banned: check.bannedIds.has(s.cardId),
    onOpen: () => onOpen(s.cardId), onMinus: () => setQty(s.cardId, s.zone, s.quantity - 1), onPlus: () => setQty(s.cardId, s.zone, s.quantity + 1),
  });
  const zoneHead = (z, ok, extra) => (
    <div className="dkp-zh">
      <span className="dkp-zic" data-zone={z.id} />
      <h3>{z.label}</h3>
      <span className={`dkp-cnt ${ok ? 'ok' : 'w'}`}>{extra ?? z.total}</span>
    </div>
  );

  return (
    <div className="play-tool deck-studio dkp flex-1 min-h-0 flex flex-col">
      <div ref={rowRef} className="flex-1 min-h-0 flex">
        {/* 1. The table: title line, mat, board */}
        <div className="dkp-left flex-1 min-w-0 overflow-y-auto">
          <div className="dkp-head">
            <button onClick={onBack} className="btn-ghost h-10 px-3 text-sm dkp-back"><ArrowLeft className="w-4 h-4" /> {t('nav.decks')}</button>
            <input value={deck.name} onChange={e => save({ name: e.target.value })} aria-label={t('decks.nom_du_deck')} className="dkp-name" title={deck.name}
              style={{ width: `${Math.max(10, deck.name.length + 2)}ch` }} />
            <div className="dkp-pills">
              <FormatChip value={check.format} onChange={(format) => save({ format })} />
              <DeckVersions deck={deck} matches={org.matches.items} onSave={(d) => decks.save({ id: deck.id, versions: d.versions, versionSeq: d.versionSeq })} />
            </div>
          </div>
          <div className="dkp-tabs">
            <div className="seg" role="group" aria-label={t('decks.vue_du_deck')}>
              <button aria-pressed={view === 'deck'} onClick={() => setView('deck')}>{t('matchs.deck_2')}</button>
              {!casual && <button aria-pressed={view === 'opponents'} onClick={() => setView('opponents')}>{t('decks.adversaires')}</button>}
              {!casual && <button aria-pressed={view === 'prep'} onClick={() => setView('prep')}>{t('tournois.preparation_de_tournoi')}</button>}
            </div>
          </div>

          {view === 'prep' && !casual ? <div className="px-6 py-5"><TournamentPrep event={readNextEvent(undefined, 'compet')} deck={deck} org={org} copies={copies}
            onEdit={() => setView('deck')} onPdf={() => setDialog('export')} /></div> : view === 'opponents' && !casual ? (
            <div className="px-6 py-5"><div className="max-w-[760px]"><OpponentNotes deck={deck} matches={org.matches.items} onSave={(d, base) => decks.saveConfirmed({ id: d.id, opponents: d.opponents }, base)} /></div></div>
          ) : (<>
          {/* Mat: composition + legality | legend + champion | collection + actions */}
          <section className="dkp-mat">
            <div className="dkp-col dkp-l">
              <div className="dkp-tile">
                <h5>{t('decks.composition')}</h5>
                {gauges.map(([label, n, max, ok]) => (
                  <div key={label} className={`dkp-gauge ${ok ? '' : 'w'}`}>
                    <span>{label}</span><b>{n}/{max}</b>
                    <i style={{ '--v': `${Math.min(100, Math.round((n / max) * 100))}%` }} />
                  </div>
                ))}
              </div>
              <div className="dkp-tile">
                <h5>{t('decks.legalite')}</h5>
                <DeckCheckBanner check={check} onAddChampion={ed.addMissingChampion} />
              </div>
            </div>

            <div className="dkp-center">
            <div className="dkp-stage">
              <Hero cls="dkp-hero" label={t('cartes.legende')} icon={Crown} card={legend} legend onOpen={onOpen} active={pick === 'legend'} onChoose={() => setPick('legend')}
                sub={legend ? cardDomains(legend).map(domainLabel).join(' · ') : t('decks.definit_les_2_domaines')} />
              <Hero cls="dkp-hero" label={t('cartes.champion')} icon={Star} card={champion} onOpen={onOpen} active={pick === 'champion'} disabled={!legend} onChoose={() => legend && setPick('champion')}
                sub={legend ? t('decks.unite', { legendChampion: legendChampion(legend) }) : t('decks.apres_la_legende')} />
            </div>
              <section className="dkp-zone dkp-bf">
                {zoneHead(zBf, check.counts.battlefield === RULES.battlefields, `${zBf.total}/${RULES.battlefields}`)}
                {zBf.items.length === 0 ? <p className="dkp-empty">{t('decks.aucune_carte_ajoutez_en_depuis_le')}</p> : (
                  <div className="dkp-bfrow">
                    {zBf.items.map(s => <div key={s.cardId + s.zone} onMouseEnter={() => setPreview(s.card)}><MiniCard {...cardProps(s)} lying /></div>)}
                  </div>
                )}
              </section>
            </div>

            <div className="dkp-col dkp-r">
              <div className={`dkp-tile ${own.missing > 0 ? 'bad' : ''}`}>
                <h5>{t('nav.ma_collection')}</h5>
                <p>{t('cartes.possedees')} <b>{own.total - own.missing}/{own.total}</b></p>
                {money && <p><b>{estimateText(money)}</b></p>}
                {own.missing > 0
                  ? <p className="dkp-miss">{own.missing} {t('collection.manquante')}{own.missing > 1 ? 's' : ''}{money && (money.missingCost.priced + money.missingCost.unpriced > 0) && <> · {estimateText(money.missingCost)}</>}</p>
                  : own.total > 0 && <p className="dkp-okline">{t('decks.toutes_les_cartes_sont_disponibles')}</p>}
                {own.missing > 0 && (
                  <Menu label={<>{t('cartes.manquantes')} ▾</>} className="dkp-btn pk">
                    {(close) => (<>
                      <button onClick={() => { ed.assign(); close(); }}>{t('decks.mettre_mes_exemplaires_libres_dans_ce')}</button>
                      <button onClick={() => { ed.wishMissing(); close(); }}><Heart className="w-4 h-4" /> {t('collection.manquantes_souhaits')}</button>
                      <button onClick={() => { setDialog('borrow'); close(); }}><Users className="w-4 h-4" /> {t('valeur.qui_me_les_prete')}</button>
                      <CardmarketWantsButton items={ed.missingItems} label={t('decks.manquantes_cardmarket')} className="dkp-mi" />
                    </>)}
                  </Menu>
                )}
                {own.missing === 0 && own.total > 0 && <button onClick={ed.assign} className="dkp-btn">{t('decks.mettre_mes_exemplaires_libres_dans_ce')}</button>}
                {activeLoan && (
                  <span className="dkp-loan">
                    <UserCheck className="w-4 h-4" /> {t('decks.prete_a')} {org.people.byId.get(activeLoan.personId)?.name || '—'}
                    <button onClick={ed.giveBack}>{t('valeur.rendu')}</button>
                  </span>
                )}
              </div>
              <div className="dkp-acts">
                <button onClick={() => setDialog('hand')} className="dkp-btn gh" disabled={check.counts.main === 0} title={check.counts.main === 0 ? t('decks.ajoute_d_abord_des_cartes') : undefined}><HandIcon className="w-4 h-4" /> {t('commun.tester_une_main')}</button>
                <button onClick={() => setDialog('coach')} className="dkp-btn gh" disabled={check.counts.main === 0} title={check.counts.main === 0 ? t('decks.ajoute_d_abord_des_cartes') : undefined}><Compass className="w-4 h-4" /> {t('decks.coach')}</button>
                <button onClick={() => openMatchups(requestOpen, deck.id)} className="dkp-btn gh"><BarChart3 className="w-4 h-4" /> {t('commun.matchups_du_deck')}</button>
                <button onClick={() => setBoardOpen(true)} className="dkp-btn gh"><LayoutGrid className="w-4 h-4" aria-hidden="true" /> {navLabelNow('planche')}</button>
                <Menu label="⋯" ariaLabel={t('collection.plus_d_actions')} className="dkp-btn gh">
                  {(close) => (<>
                    <button onClick={() => { setDialog('export'); close(); }}><Share2 className="w-4 h-4" /> {t('decks.partager')}</button>
                    {inThisDeck > 0 && <button onClick={() => { ed.release(); close(); }}><Undo2 className="w-4 h-4" /> {t('decks.vider_le_deck')}</button>}
                    {!activeLoan && lendable.length > 0 && <button onClick={() => { setDialog('lend'); close(); }}><UserCheck className="w-4 h-4" /> {t('decks.preter_le_deck')}</button>}
                    <button className="danger" onClick={() => { close(); ed.removeDeck(onBack); }}><Trash2 className="w-4 h-4" /> {t('collection.supprimer')}</button>
                  </>)}
                </Menu>
              </div>
            </div>
          </section>

          <div className="dkp-stock">
            <p className="text-sm text-rift-200"><strong>{inThisDeck}</strong> {t('collection.exemplaire')}{inThisDeck > 1 ? 's' : ''} {t('decks.range')}{inThisDeck > 1 ? 's' : ''} {t('decks.dans_ce_deck')}</p>
            <DeckStockSummary ownership={own} copies={copies} boxes={org.boxes.items} />
          </div>

          {/* Board: main deck | battlefields, runes, sideboard */}
          <div className="dkp-board">
            <section className="dkp-zone dkp-main">
              <div className="dkp-zh">
                <span className="dkp-zic" data-zone="main" />
                <h3>{zMain.label}</h3>
                <span className={`dkp-cnt ${zMain.total >= RULES.mainMin ? 'ok' : 'w'}`}>{zMain.total}/{RULES.mainMin}</span>
                <span className="flex-1" />
                <span className="dkp-opt">
                  {t('decks.trier_par')}
                  <span className="dkp-seg" role="group" aria-label={t('decks.trier_les_cartes')}>
                    {[['cost', t('decks.cout')], ['price', t('collection.prix')], ['name', t('cartes.nom')]].map(([v, l]) => (
                      <button key={v} onClick={() => setSortBy(v)} aria-pressed={sortBy === v}>{l}</button>
                    ))}
                  </span>
                </span>
                <span className="dkp-opt">
                  {t('decks.cartes_par_ligne')}
                  <span className="dkp-seg" role="group" aria-label={t('decks.cartes_par_ligne')}>
                    {[3, 4, 5, 6].map(n => <button key={n} onClick={() => setPerRow(n)} aria-pressed={perRow === n}>{n}</button>)}
                  </span>
                </span>
              </div>
              {zMain.items.length === 0 ? (
                <p className="text-sm text-rift-500">{t('decks.aucune_carte_ajoutez_en_depuis_le')}</p>
              ) : (
                <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${perRow}, minmax(0, 1fr))` }}>
                  {zMain.items.map(s => (
                    <div key={s.cardId + s.zone} onMouseEnter={() => setPreview(s.card)}>
                      <DeckCard {...cardProps(s)} price={ed.prices ? unitPrice(ed.prices, s.cardId) : null} onSide={() => toggleSide(s)} />
                    </div>
                  ))}
                </div>
              )}
              <div className="dkp-sub">
                {zoneHead(zRune, check.counts.rune === RULES.runes, `${zRune.total}/${RULES.runes}`)}
                {zRune.items.length === 0 ? <p className="dkp-empty">{t('decks.aucune_carte_ajoutez_en_depuis_le')}</p> : (
                  <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${perRow}, minmax(0, 1fr))` }}>
                    {zRune.items.map(s => (
                      <div key={s.cardId + s.zone} onMouseEnter={() => setPreview(s.card)}>
                        <DeckCard {...cardProps(s)} price={ed.prices ? unitPrice(ed.prices, s.cardId) : null} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="dkp-sub">
                {zoneHead(zSide, sideOver === 0, `${zSide.total}/${RULES.sideboard}`)}
                {sideOver > 0 && <p className="dkp-over">{sideOver} {t('decks.de_trop')}</p>}
                {zSide.items.length === 0 ? (
                  <p className="dkp-empty">{t('decks.aucune_carte_survolez_une_carte_du')}</p>
                ) : (
                  <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${perRow}, minmax(0, 1fr))` }}>
                    {zSide.items.map(s => (
                      <div key={s.cardId + s.zone} onMouseEnter={() => setPreview(s.card)}>
                        <DeckCard {...cardProps(s)} price={ed.prices ? unitPrice(ed.prices, s.cardId) : null} onSide={() => toggleSide(s)} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

          </div>

          <div className="dkp-foot grid gap-6 items-start" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
            <DeckCurve deck={deck} />
            <textarea value={deck.note || ''} onChange={e => save({ note: e.target.value })} rows={5}
              placeholder={t('decks.notes_strategie_mulligan')}
              className="w-full bg-rift-800/50 border border-rift-600/40 text-sm text-rift-100 p-3 focus:outline-none focus:border-gold-500/60" />
          </div>
          </>)}
        </div>

        {/* 2. The catalog */}
        <Catalog width={catalogW} onResizeStart={startResize} onResetWidth={() => { setCatalogW(catalogDefault()); try { localStorage.removeItem('rb.pc.catalogW'); } catch { /* ignore */ } }} pick={pick} setPick={setPick} toSide={toSide} setToSide={setToSide} legend={legend}
          ownedByCard={ownedByCard} countOf={countOf} onPick={onPick} onZoom={onOpen} onHover={setPreview} previewId={preview?.id} />

        {/* 3. The preview: its own column, never over anything */}
        <PreviewColumn card={shown} pick={pick} inDeck={shown ? countOf(shown.id) : 0} owned={shown ? (ownedByCard.get(shown.id) || 0) : 0}
          price={shown && ed.prices ? unitPrice(ed.prices, shown.id) : null}
          missing={shown ? (own.byName.get(stockKey(shown))?.missing || 0) : 0}
          onAddTo={addTo} onPick={onPick} onZoom={onOpen} />
      </div>

      {dialog === 'export' && <ExportDeckDialog deck={deck} own={ed.own} onClose={() => setDialog(null)} />}
      {dialog === 'hand' && <HandDialog deck={deck} onClose={() => setDialog(null)} />}
      {dialog === 'coach' && <Suspense fallback={null}><DeckCoach deck={deck} decks={decks} copies={copies} loans={org.loans.items} onClose={() => setDialog(null)} /></Suspense>}
      {dialog === 'borrow' && <LenderSheet deck={deck} org={org} copies={copies} wishlist={wishlist} notify={(message) => inform({ title: t('nav.prets'), message })} onClose={() => setDialog(null)} />}
      {dialog === 'lend' && <LendDeckDialog deck={deck} count={lendable.length} people={org.people} onLend={ed.lendDeck} onClose={() => setDialog(null)} />}
      {zoomId && (
        <CardReliquary cardId={zoomId} stacks={collection.stacks} byCard={wishlist.byCard}
          onSetWanted={wishlist.setWanted} wishlist={wishlist} {...cardActions} onClose={() => setZoomId(null)}
          deckControls={deckZoomControls(ed, deck, m.getCardData(zoomId), toSide && pick === 'cards')} />
      )}
      {boardOpen && (
        <DeckBoard open deck={deck} boardId={`deck:${deck.id}`} title={`${t('matchs.mon_deck')} · ${deck.name}`}
          footer={`RiftMancer · ${t('nav.decks')} · ${new Date().toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}`}
          ownedOf={ownedOracle} onClose={() => setBoardOpen(false)} layout="pc" />
      )}
    </div>
  );
}

export function Hero({ label, icon: Icon, card, sub, legend = false, onOpen, onChoose, active, disabled, cls = 'w-[210px] 2xl:w-[240px]' }) {
  const colors = (card ? cardDomains(card) : []).map(d => DOMAIN_COLORS[d]?.hex).filter(Boolean);
  if (!colors.length) colors.push(DOMAIN_COLORS.colorless.hex);
  return (
    <div className={`${cls} text-center ${disabled ? 'opacity-50' : ''}`}>
      {card ? (
        <button onClick={() => onOpen(card.id)} className="block w-full px-1.5 pt-3 pb-3" title={t('decks.voir_en_grand')}>
          <RiftCard key={card.id} colors={colors} legend={legend} plaque={legend ? t('collection.legende') : null}>
            <img src={fullImageSrc(card.id)} onError={e => handleImageError(e, card.id)} alt="" className="block w-full h-auto" />
          </RiftCard>
        </button>
      ) : (
        <button onClick={onChoose} disabled={disabled} style={{ aspectRatio: '744 / 1039' }}
          className={`w-full flex flex-col items-center justify-center gap-2 border border-dashed ${active ? 'border-gold-400 text-gold-400 bg-gold-500/5' : 'border-rift-600 text-rift-400'}`}>
          <Icon className="w-8 h-8" /><span className="text-sm">{t('decks.choisir_dans_le_catalogue')}</span>
        </button>
      )}
      <p className="text-xs text-rift-400 uppercase tracking-wider mt-1">{label}</p>
      <p className="text-sm font-semibold text-rift-100 truncate">{card ? getLocalizedName(card, displayLanguage()) : '—'}</p>
      <p className="text-xs text-rift-500 truncate">{sub}</p>
      {card && <button onClick={onChoose} disabled={disabled} className={`min-h-[28px] text-sm mt-0.5 hover:underline ${active ? 'text-gold-300 font-bold' : 'text-gold-400'}`}>{active ? t('decks.choisissez_a_droite') : t('decks.changer')}</button>}
    </div>
  );
}

/** A card of the deck as a picture; quantity, −/+ and « Réserve » on hover. */
export function DeckCard({ slot, own, champion, banned, price, onOpen, onMinus, onPlus, onSide }) {
  const { card, quantity, zone } = slot;
  const last = quantity === 1;
  const missing = own?.missing || 0;
  return (
    <div>
    <div className="group relative">
      {/* clic : voir en grand · clic droit : un exemplaire de moins (la carte part au dernier) · molette : voir en grand */}
      <button {...zoomGesture(onOpen, onOpen)} onContextMenu={(e) => { e.preventDefault(); onMinus(); }} className="block w-full"
        title={`${getLocalizedName(card, displayLanguage())} — clic : voir en grand · clic droit : ${last ? 'retirer la carte' : 'un exemplaire de moins'}`}>
        <img src={fullImageSrc(card.id)} onError={e => handleImageError(e, card.id)} alt={getLocalizedName(card, displayLanguage())} loading="lazy"
          className={`w-full aspect-[5/7] object-cover rounded-[6px] ${own?.missing > 0 ? 'opacity-55' : ''} ${banned ? 'brightness-[.4]' : ''}`} />
      </button>
      {banned && <StatusPill kind="bannie" className={`absolute top-1.5 ${champion ? 'left-10' : 'left-1.5'}`} />}
      <span className="absolute top-1.5 right-1.5 min-w-[28px] h-7 px-1.5 flex items-center justify-center bg-rift-900/90 border border-gold-500/60 text-gold-400 font-bold text-sm">×{quantity}</span>
      {champion && <span className="absolute top-1.5 left-1.5 w-7 h-7 flex items-center justify-center bg-gold-500 text-rift-900" title={t('meta.champion_choisi')}><Star className="w-4 h-4" /></span>}
      {/* Controls on hover */}
      <div className="absolute inset-x-0 bottom-0 flex items-stretch h-9 bg-rift-900/95 border-t border-gold-500/40 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        <button onClick={onMinus} aria-label={last ? t('matchs.retirer_la_carte') : t('scanner.retirer_un_exemplaire')} title={last ? t('matchs.retirer_la_carte') : t('collection.un_de_moins')}
          className={`flex-1 flex items-center justify-center ${last ? 'text-[#ff8a80]' : 'text-rift-200'} hover:bg-rift-700`}>
          {last ? <Trash2 className="w-4 h-4" /> : <Minus className="w-4 h-4" />}
        </button>
        {onSide && (
          <button onClick={onSide} title={zone === 'side' ? t('decks.remettre_dans_le_deck') : t('decks.mettre_en_reserve')}
            className="flex-[1.6] flex items-center justify-center gap-1 text-xs text-rift-300 hover:bg-rift-700 border-x border-rift-600">
            {zone === 'side' ? <><ArrowUpFromLine className="w-3.5 h-3.5" /> {t('matchs.deck_2')}</> : <><ArrowDownToLine className="w-3.5 h-3.5" /> {t('decks.reserve_2')}</>}
          </button>
        )}
        <button onClick={onPlus} aria-label={t('collection.un_de_plus')} className="flex-1 flex items-center justify-center text-rift-200 hover:bg-rift-700"><Plus className="w-4 h-4" /></button>
      </div>
    </div>
    {/* Under the card: unit price, and the missing copies with what they cost */}
    <div className="pt-1.5 text-sm space-y-0.5">
      {price != null && <p className="text-rift-300">{euro(price)} <span className="text-rift-500">{t('collection.l_unite')}</span></p>}
      {missing > 0 && (
        <p className="font-semibold text-[#ff8a80]">
          {missing} {t('collection.manquante')}{missing > 1 ? 's' : ''}{price != null && <> · {euro(price * missing)}</>}
        </p>
      )}
    </div>
    </div>
  );
}

/** « ⋯ » / « Manquantes ▾ »: a button opening a small menu. The list stays mounted (its children keep their state); closes outside or on Escape. */
function Menu({ label, ariaLabel, className = '', children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span ref={ref} className="dkp-menu">
      <button type="button" className={className} aria-haspopup="menu" aria-expanded={open} aria-label={ariaLabel} onClick={() => setOpen(o => !o)}>{label}</button>
      <div className={`dkp-menu-list ${open ? 'open' : ''}`} role="menu">{children(() => setOpen(false))}</div>
    </span>
  );
}

/** Small card of the side column (battlefield lying down, or sideboard): quantity, − / + and « Deck » on hover. */
function MiniCard({ slot, own, banned, lying = false, onOpen, onMinus, onPlus, onSide }) {
  const { card, quantity, zone } = slot;
  const last = quantity === 1;
  const name = getLocalizedName(card, displayLanguage());
  return (
    <div className={`dkp-mini group ${lying ? 'lying' : ''}`}>
      <button {...zoomGesture(onOpen, onOpen)} onContextMenu={(e) => { e.preventDefault(); onMinus(); }} className="dkp-mini-pic" title={name}>
        <img src={fullImageSrc(card.id)} onError={e => handleImageError(e, card.id)} alt={name} loading="lazy"
          className={`${own?.missing > 0 ? 'opacity-55' : ''} ${banned ? 'brightness-[.4]' : ''}`} />
      </button>
      {quantity > 1 && <span className="dkp-mini-q">×{quantity}</span>}
      <div className="dkp-mini-bar">
        <button onClick={onMinus} aria-label={last ? t('matchs.retirer_la_carte') : t('scanner.retirer_un_exemplaire')}>{last ? <Trash2 className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}</button>
        {onSide && <button onClick={onSide} aria-label={zone === 'side' ? t('decks.remettre_dans_le_deck') : t('decks.mettre_en_reserve')} title={zone === 'side' ? t('decks.remettre_dans_le_deck') : t('decks.mettre_en_reserve')}><ArrowUpFromLine className="w-3.5 h-3.5" /></button>}
        <button onClick={onPlus} aria-label={t('collection.un_de_plus')}><Plus className="w-3.5 h-3.5" /></button>
      </div>
    </div>
  );
}
