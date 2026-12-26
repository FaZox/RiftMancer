import { shortageText } from '../../lib/prices.js';
import React, { useCallback, useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react';

import { t } from '../../lib/i18n.js';

import { getMatcher } from '../../lib/cardMatcher.js';

import { useMonde, refreshWorldEvent, refreshWorldDeck } from '../../lib/worldSources.js';
import { tournamentRows, hasDecklists, defaultTournament, eventLegendShares, topDecks, deckCollectionSummary, sortByBuildable } from '../../lib/worldTournaments.js';
import { groupKey } from '../../lib/cardsBrowser.js';
import { legendKey } from '../../lib/worldMeta.js';
import { priceRef, PRICE_REF_LABEL, euro } from '../../lib/prices.js';

import { useBackHandler } from '../../lib/backButton.js';
import { takeWorldEvent, onWorldEvent } from '../../lib/worldNav.js';

import { Pp, artOf, legendIdByName, shortLegend } from './bits.jsx';
import { DeckTable } from './deckTable.jsx';
import { ZONE_LABELS, dateFr, dateShortFr, copyAndOpenWorldDeck, readListDays, writeListDays } from './mondeViews.jsx';

/**
 * « Monde » › Tournois (PLAN-tournois-monde.md § 6.3-6.5 et § 6.8, maquette
 * archive/maquettes/jeux/tournois-monde.html proposition 01 « Tableau de
 * résultats » + section « Téléphone ») : liste des tournois passés avec
 * résultats (vainqueur + top 3 légendes), bandeau vainqueur, légendes jouées
 * comparées à la zone, decks publiés avec prix et cartes manquantes, deck
 * ouvert avec COPIER / ♥ MANQUANTES.
 *
 * PC (layout="pc") : liste 400 px à gauche, détail à droite ; le deck ouvert
 * remplace le corps sous le bandeau. Téléphone (layout="mobile") : pile
 * liste → tournoi → deck, lecture seule (« Lecture depuis le PC »).
 */

const canRefresh = () => !!(typeof window !== 'undefined' && window.riftboundDesktop?.content?.fetch && window.riftboundDesktop?.content?.install);

/** Pastille de tier (maquette .tier) : S doré, A gris, « OR » pour OpenRift competitive. */
const TierChip = ({ tier }) => (
  tier === 'competitive'
    ? <span className="wt-tier C">OR</span>
    : <span className={`wt-tier${tier === 'A' ? ' A' : ''}`}>{tier || '?'}</span>
);

/** « 1er » (exposant), « 6e », « 17e »… depuis placementNum ; « — » si inconnu. */
const Rank = ({ r }) => {
  if (r == null) return <span>—</span>;
  return <>{r}<sup>{r === 1 ? t('meta.er') : t('meta.e_2')}</sup></>;
};

/** Au moins une carte reconnue ET avec un prix (les cartes non reconnues ne comptent ni dans le prix ni dans « sans prix »). */
const hasPrice = (s) => !!s && s.total - s.unknown - s.unpriced > 0;

/** Colonne « Prix » : euro du deck complet, « ≈ » si des cartes sont sans prix, « — » sinon. */
const PriceCell = ({ s }) => {
  if (!s) return <span className="wt-px">—</span>;
  const hasAny = hasPrice(s);
  return (
    <span className="wt-px" title={s.unpriced > 0 ? t('meta.cartes_sans_prix', { n: s.unpriced }) : undefined}>
      {hasAny ? <>{s.unpriced > 0 ? '≈ ' : ''}{euro(s.price)}</> : '—'}
      <small>{t('meta.deck_complet')}</small>
    </span>
  );
};

/** Colonne « Ma collection » : ✓ complet | il manque N · coût | liste non lue. */
const MissCell = ({ s }) => {
  if (!s) return <span className="wt-miss na">{t('meta.liste_non_lue')}</span>;
  if (s.complete) return <span className="wt-miss ok">✓ {t('meta.complet')}</span>;
  const tips = [
    s.unknown > 0 ? t('meta.cartes_non_reconnues_dans_le_catalogue', { n: s.unknown }) : null,
    s.unpriced > 0 ? t('meta.cartes_sans_prix', { n: s.unpriced }) : null,
  ].filter(Boolean).join(' · ');
  // aucun prix connu (cache des prix vide) : pas de « 0,00 € » trompeur, seulement le nombre
  const noPrice = s.unpriced >= s.total - s.unknown;
  return (
    <span className="wt-miss" title={tips || undefined}>
      {noPrice
        ? (s.unknown > 0 ? t('meta.il_manque_2', { n: s.missing }) : t('meta.il_manque', { n: s.missing }))
        : s.unknown > 0
          ? t('meta.il_manque_3', { n: s.missing, cost: shortageText(s) })
          : t('meta.il_manque_4', { n: s.missing, cost: shortageText(s) })}
    </span>
  );
};

/** Libellé du lien source du bandeau (§ 6.4 : « riftboundfrance ↗ »). */
const SRC_LINK = { rfr: 'riftboundfrance', ort: 'openrift', atl: 'riftatlas' };

export function MondeTournois({ layout = 'pc', org, wishlist, notify, owned, prices, onOpenCard, onPrepare }) {
  const monde = useMonde();
  const events = useMemo(() => monde?.meta?.events || [], [monde]);
  const details = useMemo(() => monde?.meta?.details || {}, [monde]);
  const decks = useMemo(() => monde?.meta?.decks || {}, [monde]);
  const byZone = useMemo(() => monde?.meta?.byZone || {}, [monde]);
  const windowDays = monde?.meta?.window?.days || 30;

  const [zone, setZone] = useState('ALL');
  const [days, setDays] = useState(() => readListDays());
  const [daysOpen, setDaysOpen] = useState(false);
  const [sortKey, setSortKey] = useState('rank');
  const [sortOpen, setSortOpen] = useState(false);
  const [askedEvent] = useState(() => takeWorldEvent());   // « Voir dans Tournois › » depuis Actus
  const [selId, setSelId] = useState(askedEvent);
  const [expanded, setExpanded] = useState(false);   // tous les decks publiés (lecture à la demande)
  const [page, setPage] = useState(1);              // pagination par 40
  const [screen, setScreen] = useState(askedEvent && layout === 'mobile' ? 'event' : 'list');     // téléphone : list → event → deck
  useEffect(() => onWorldEvent((id) => {
    takeWorldEvent();
    setZone('ALL');
    setSelId(id);
    setDeckSlug(null);
    setScrollToSel((n) => n + 1);
    if (layout === 'mobile') setScreen('event');
  }), [layout]);
  // Tournoi demandé depuis Actus : la ligne sélectionnée est amenée dans la liste (PC)
  const listRef = useRef(null);
  const [scrollToSel, setScrollToSel] = useState(1);
  useEffect(() => {
    if (!scrollToSel) return;
    const t = setTimeout(() => listRef.current?.querySelector('.wt-row.sel')?.scrollIntoView({ block: 'center' }), 0);
    return () => clearTimeout(t);
  }, [scrollToSel]);
  const [deckSlug, setDeckSlug] = useState(null);    // deck ouvert (PC : remplace le corps)
  const [busyEvent, setBusyEvent] = useState(false);
  const [busyDeck, setBusyDeck] = useState(null);
  const [err, setErr] = useState(null);

  useBackHandler(layout === 'mobile' && screen !== 'list', () => {
    setScreen((s) => (s === 'deck' ? 'event' : 'list'));
  });

  // Téléphone : la page entière défile. Un tournoi s'ouvre en haut ; au retour, la liste reprend où elle en était.
  const mobileRef = useRef(null);
  const listTop = useRef(0);
  const scroller = () => mobileRef.current?.closest('.jp');
  const openScreen = (next) => {
    if (screen === 'list') listTop.current = scroller()?.scrollTop || 0;
    setScreen(next);
  };
  useLayoutEffect(() => {
    if (layout === 'mobile') scroller()?.scrollTo({ top: screen === 'list' ? listTop.current : 0 });
  }, [layout, screen]);

  const getCard = useCallback((id) => getMatcher().getCardData(id), []);
  /** Possédé par oracle : toutes les impressions de la même carte ensemble (§ 5.3). */
  const ownedOf = useCallback((cardId) => {
    const c = getMatcher().getCardData(cardId);
    return c ? (owned?.get(groupKey(c)) || 0) : 0;
  }, [owned]);

  const [listsOnly, setListsOnly] = useState(false);
  const rows = useMemo(() => {
    const all = tournamentRows(events, details, { zone, days });
    return listsOnly ? all.filter(hasDecklists) : all;
  }, [events, details, zone, days, listsOnly]);
  const zones = useMemo(() => {
    const present = new Set(tournamentRows(events, details, {}).map(r => r.event.zone).filter(Boolean));
    return ['ALL', 'EU', 'US', 'AS', 'OC'].filter(z => z === 'ALL' || present.has(z));
  }, [events, details]);
  const sel = useMemo(() => rows.find(r => r.event.id === selId) || defaultTournament(rows), [rows, selId]);
  const selEvent = sel?.event || null;
  const selDetail = sel?.detail || null;
  const selWinner = sel?.winner || null;
  const shares = selDetail ? eventLegendShares(selDetail) : null;

  const select = (r) => {
    setSelId(r.event.id);
    setDeckSlug(null);
    setExpanded(false);
    setPage(1);
    setErr(null);
    if (layout === 'mobile') openScreen('event');
  };

  const readEvent = async () => {
    if (!selEvent || !canRefresh()) return;
    setBusyEvent(true);
    setErr(null);
    const r = await refreshWorldEvent(selEvent.slug);
    setBusyEvent(false);
    if (!r.ok) setErr(r.message || r.reason);
  };

  const openDeck = async (slug) => {
    setDeckSlug(slug);
    setErr(null);
    if (!decks[slug] && canRefresh()) {
      setBusyDeck(slug);
      const r = await refreshWorldDeck(slug);
      setBusyDeck(null);
      if (!r.ok) setErr(r.message || r.reason);
    }
    if (layout === 'mobile') setScreen('deck');
  };

  const deckEntry = deckSlug ? (decks[deckSlug] || null) : null;
  const deckRow = deckSlug && Array.isArray(selDetail?.decks) ? selDetail.decks.find(d => d.slug === deckSlug) : null;
  const deckSum = useMemo(
    () => (deckEntry ? deckCollectionSummary(deckEntry, ownedOf, prices, getCard) : null),
    [deckEntry, ownedOf, prices, getCard],
  );

  const setPeriod = (n) => { setDays(n); writeListDays(n); setDaysOpen(false); };

  // ─── Filtres (zones + période, maquette .filters / .fch) ────────────────────
  const filters = (
    <div className="wt-filters">
      {zones.map(z => (
        <button key={z} type="button" className={`wt-fch${zone === z ? ' on' : ''}`} onClick={() => setZone(z)}>
          {z === 'ALL' ? t('meta.toutes_zones') : (ZONE_LABELS[z] ? ZONE_LABELS[z]() : z)}
        </button>
      ))}
      <button type="button" className={`wt-fch${listsOnly ? ' on' : ''}`} aria-pressed={listsOnly} onClick={() => setListsOnly(!listsOnly)}>
        {t('meta.avec_decklists')}
      </button>
      {layout === 'pc' && (
        <span className="wt-days">
          <button type="button" className={`wt-fch${daysOpen ? ' on' : ''}`} onClick={() => { setDaysOpen(!daysOpen); setSortOpen(false); }}>
            {t('meta.j', { n: days })} ▾
          </button>
          {daysOpen && (
            <span className="wt-pop">
              {[30, 60, 90].map(n => (
                <button key={n} type="button" className={`wt-fch${days === n ? ' on' : ''}`} onClick={() => setPeriod(n)}>{t('meta.j', { n })}</button>
              ))}
            </span>
          )}
        </span>
      )}
    </div>
  );

  // ─── Ligne de la liste (maquette .row) ──────────────────────────────────────
  const ListRow = ({ r }) => {
    const win = r.winner;
    const lid = win?.legend ? legendIdByName(win.legend) : null;
    return (
      <button type="button" className={`wt-row${sel?.event?.id === r.event.id ? ' sel' : ''}`} onClick={() => select(r)}>
        <Pp id={lid} cls="md" char={win?.legend ? shortLegend(win.legend)[0] : null} />
        <div style={{ minWidth: 0 }}>
          <div className="t1"><TierChip tier={r.event.tier} /><span>{r.event.name}</span></div>
          <div className="t2">
            {dateShortFr(r.event.date)} · {r.event.country || '—'} · {r.players ?? '—'} {t('meta.joueurs_3')}
            {r.event.src?.length === 1 && r.event.src[0] === 'ort' ? ` · ${t('meta.openrift')}` : ''}
          </div>
          {win && (
            <div className="win">🏆 <b>{win.player}</b> <span className="mu">· {shortLegend(win.legend || '')}</span></div>
          )}
          {r.hasDetail && r.legends3.length > 0 && (
            <div className="pills">
              {r.legends3.map(l => (
                <span key={l.name} className="wt-pill">
                  <Pp id={legendIdByName(l.name)} char={shortLegend(l.name)[0]} />
                  {shortLegend(l.name)}
                  <b>{Math.round((l.share || 0) * 100)}%</b>
                </span>
              ))}
            </div>
          )}
        </div>
      </button>
    );
  };

  // ─── Bandeau vainqueur (maquette .banner) ──────────────────────────────────
  const Banner = ({ compact = false }) => {
    if (!sel) return null;
    const lid = selWinner?.legend ? legendIdByName(selWinner.legend) : null;
    const winnerDeck = selWinner?.deckSlug ? (decks[selWinner.deckSlug] || null) : null;
    const winnerSum = winnerDeck ? deckCollectionSummary(winnerDeck, ownedOf, prices, getCard) : null;
    const ctx = [
      dateFr(selEvent.date),
      selEvent.zone && selEvent.zone !== 'OTHER' && ZONE_LABELS[selEvent.zone]
        ? `${ZONE_LABELS[selEvent.zone]()} (${selEvent.country || '—'})`
        : (selEvent.country || ''),
      sel.players ? `${sel.players} ${t('meta.joueurs_3')}` : null,
      selEvent.set ? `${t('cartes.set_2')} ${selEvent.set}` : null,
    ].filter(Boolean).join(' · ');
    return (
      <div className="wt-banner" style={{ '--a': artOf(lid) }}>
        <Pp id={lid} cls={compact ? 'md' : 'lg'} char={selWinner?.legend ? shortLegend(selWinner.legend)[0] : null} />
        <div className="in">
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span className="wt-tag gd">{t('meta.vainqueur')}</span>
            <TierChip tier={selEvent.tier} />
          </div>
          <h2>{selEvent.name}</h2>
          <div className="ctx">
            {ctx}
            {selEvent.url ? <> · <a href={selEvent.url} target="_blank" rel="noreferrer">{SRC_LINK[(selEvent.src || [])[0]] || 'source'} ↗</a></> : null}
          </div>
          {selWinner && <div className="wn"><b>{selWinner.player}</b> — {shortLegend(selWinner.legend || '')}</div>}
          {!compact && (
            <div className="cta">
              {selWinner?.deckSlug && (
                <button type="button" className="a-btn" onClick={() => openDeck(selWinner.deckSlug)}>
                  <span className="a-unskew">{t('meta.voir_le_deck')}</span>
                </button>
              )}
              <button type="button" className="a-btn ghost" disabled={!winnerDeck} onClick={() => winnerDeck && copyAndOpenWorldDeck(org, winnerDeck, notify)}>
                <span className="a-unskew">{t('meta.copier_dans_decks')}</span>
              </button>
              {onPrepare && <button type="button" className="a-btn ghost" onClick={onPrepare}><span className="a-unskew">{t('nav.preparer_un_tournoi')}</span></button>}
              <span className="wt-bstate">
                {winnerSum ? (
                  <span>
                    <span className="mu">{t('meta.deck_complet_2')}</span>{' '}
                    <b className="jp-mono">{hasPrice(winnerSum) ? `${winnerSum.unpriced > 0 ? '≈ ' : ''}${euro(winnerSum.price)}` : '—'}</b>
                    {' · '}{winnerSum.complete ? <span className="wt-miss ok">✓ {t('meta.complet')}</span> : <MissCell s={winnerSum} />}
                  </span>
                ) : selWinner?.deckSlug ? (
                  <>
                    <span className="wt-miss na">{t('meta.liste_non_lue')}</span>
                    {canRefresh() && (
                      <button type="button" className="a-btn ghost sm" disabled={busyDeck === selWinner.deckSlug} onClick={() => openDeck(selWinner.deckSlug)}>
                        <span className="a-unskew">{busyDeck === selWinner.deckSlug ? t('meta.lecture') : t('meta.lire_la_liste')}</span>
                      </button>
                    )}
                  </>
                ) : (
                  <span className="mu">{t('meta.decklist_non_publiee')}</span>
                )}
              </span>
            </div>
          )}
          {compact && (
            <div className="cta">
              {selWinner?.deckSlug && (
                <button type="button" className="a-btn sm" onClick={() => openDeck(selWinner.deckSlug)}>
                  <span className="a-unskew">{t('meta.voir_le_deck')}</span>
                </button>
              )}
              <button type="button" className="a-btn sm ghost" disabled={!winnerDeck} onClick={() => winnerDeck && copyAndOpenWorldDeck(org, winnerDeck, notify)}>
                <span className="a-unskew">{t('collection.copier')}</span>
              </button>
              {onPrepare && <button type="button" className="a-btn sm ghost" onClick={onPrepare}><span className="a-unskew">{t('meta.preparer')}</span></button>}
            </div>
          )}
        </div>
      </div>
    );
  };

  // ─── Carte « Légendes jouées » (maquette .lgr / .bar ; inline = téléphone) ──
  const LegendsCard = ({ top = 5, inline = false }) => {
    if (!shares || !shares.legends.length) return null;
    const zoneLegends = byZone[selEvent?.zone]?.legends || [];
    const zoneByKey = new Map(zoneLegends.map(l => [legendKey(l.name), l.share]));
    const marker = zoneLegends.length > 0;
    const zoneLabel = selEvent?.zone && ZONE_LABELS[selEvent.zone] ? ZONE_LABELS[selEvent.zone]() : selEvent?.zone;
    const note = shares.sample === 'field'
      ? t('meta.parts_sur_le_champ_complet_joueurs', { p: shares.total })
      : t('meta.parts_calculees_sur_les_decks_publies', {
        n: shares.total, p: sel.players || shares.total, pct: sel.players ? Math.round((shares.total / sel.players) * 100) : 0,
      });
    const body = (
      <>
        {shares.legends.slice(0, top).map(l => {
          const lid = legendIdByName(l.name);
          const zshare = zoneByKey.get(legendKey(l.name));
          const isWinner = selWinner?.legend && legendKey(selWinner.legend) === legendKey(l.name);
          return (
            <div className="wt-lgr" key={l.name}>
              <Pp id={lid} cls="sm" char={shortLegend(l.name)[0]} />
              <div>
                <div className="nm">
                  <span>{shortLegend(l.name)}</span>
                  <span className="jp-mono mu">{shares.sample === 'field' ? t('meta.joueurs_4', { n: l.count }) : t('meta.decks', { n: l.count })}</span>
                </div>
                <div className="wt-bar">
                  <i className={isWinner ? 'c' : ''} style={{ width: `${Math.min(100, (l.share || 0) * 200)}%` }} />
                  {marker && zshare != null && <u style={{ left: `${Math.min(100, zshare * 200)}%` }} />}
                </div>
              </div>
              <div className="e jp-mono">{Math.round((l.share || 0) * 100)}%</div>
            </div>
          );
        })}
        <div className="wt-note">
          {note}
          {marker && <> <span style={{ color: '#e8c973' }}>▮</span> {t('meta.part_dans_la_meta_sur_j', { zone: zoneLabel, d: windowDays })}</>}
        </div>
      </>
    );
    if (inline) return body;
    return (
      <div className="wt-card wt-scroll">
        <div className="wt-h">{t('meta.legendes_jouees_2')} <span>{t('meta.top', { n: top })}</span></div>
        {body}
      </div>
    );
  };

  // ─── Decks publiés : tableau PC (maquette .dkh / .dk), lignes téléphone ─────
  const decksData = () => {
    // « constructible » classe tous les decks publiés, pas seulement les 8 mieux placés
    const all = topDecks(selEvent, selDetail, expanded || sortKey === 'missing' ? 10000 : 8);
    const total = Array.isArray(selDetail.decks) ? selDetail.decks.length : 0;
    const sums = new Map(all.map(d => [d.slug, d.slug && decks[d.slug] ? deckCollectionSummary(decks[d.slug], ownedOf, prices, getCard) : null]));
    const ordered = sortKey === 'missing' ? sortByBuildable(all, d => sums.get(d.slug))
      : sortKey === 'price' ? [...all].sort((a, b) => (sums.get(b.slug)?.price || 0) - (sums.get(a.slug)?.price || 0))
        : all;
    const sorted = ordered.slice(0, page * 40);
    return { sorted, sums, total, others: Math.max(0, total - 8), hidden: all.length - sorted.length };
  };

  const DecksCard = () => {
    if (!selDetail) {
      return (
        <div className="wt-card" style={{ display: 'grid', placeItems: 'center', minHeight: 160 }}>
          <p className="a-where" style={{ margin: 0 }}>{t('meta.detail_non_lu')}</p>
          {canRefresh()
            ? <button type="button" className="a-btn" disabled={busyEvent} onClick={readEvent} style={{ marginTop: 10 }}>
                <span className="a-unskew">{busyEvent ? t('meta.lecture') : t('meta.lire_ce_tournoi')}</span>
              </button>
            : <p className="wt-note" style={{ marginTop: 10 }}>{t('meta.lecture_depuis_le_pc')}</p>}
        </div>
      );
    }
    const { sorted, sums, total, others, hidden } = decksData();
    const sortLabels = { rank: t('meta.tri_rang'), price: t('meta.tri_prix'), missing: t('meta.tri_constructible') };
    return (
      <div className="wt-card wt-scroll">
        <div className="wt-h">
          {t('meta.decks_publies')} <span>{t('meta.meilleurs_placements_au_total', { n: 8, t: total })}</span>
          <span className="jp-grow" />
          <span className="wt-days">
            <button type="button" className="wt-srcbtn" onClick={() => { setSortOpen(!sortOpen); setDaysOpen(false); }}>{sortLabels[sortKey]} ▾</button>
            {sortOpen && (
              <span className="wt-pop">
                {Object.entries(sortLabels).map(([k, l]) => (
                  <button key={k} type="button" className={`wt-fch${sortKey === k ? ' on' : ''}`} onClick={() => { setSortKey(k); setSortOpen(false); }}>{l}</button>
                ))}
              </span>
            )}
          </span>
        </div>
        <div className="wt-dk wt-dkh">
          <span>{t('meta.rang')}</span><span /><span>{t('meta.joueur_legende')}</span>
          <span style={{ textAlign: 'right' }}>{t('collection.prix')}</span><span>{t('nav.ma_collection')}</span><span />
        </div>
        {sorted.map((d, i) => {
          const s = sums.get(d.slug);
          const lid = d.legend ? legendIdByName(d.legend) : null;
          return (
            <div className="wt-dk" key={d.slug || i}>
              <span className={`rk${d.rank === 1 ? ' g' : ''}`}><Rank r={d.rank} /></span>
              <Pp id={lid} cls="sm" char={d.legend ? shortLegend(d.legend)[0] : null} />
              <span style={{ minWidth: 0 }}>
                <span className="pl" style={{ display: 'block' }}>{d.player}</span>
                <span className="lg">{d.legend}</span>
              </span>
              <PriceCell s={s} />
              <MissCell s={s} />
              <button type="button" className="a-btn ghost sm" onClick={() => d.slug && openDeck(d.slug)}>
                <span className="a-unskew">{t('meta.ouvrir')}</span>
              </button>
            </div>
          );
        })}
        <div className="wt-note" style={{ marginTop: 10 }}>
          {t('meta.prix_deck_complet_au_prix_du', { ref: PRICE_REF_LABEL[priceRef()] })}
          {others > 0 && (canRefresh() || expanded) && (
            <> {t('meta.les_autres_decks', { n: others })}
              {!expanded && <button type="button" className="wt-link" onClick={() => setExpanded(true)}>{t('meta.lire_a_la_demande_pc')}</button>}</>
          )}
          {others > 0 && !canRefresh() && !expanded && <> {t('meta.lire_a_la_demande_pc')}</>}
        </div>
        {hidden > 0 && (
          <button type="button" className="wt-link" onClick={() => setPage(page + 1)}>
            {t('meta.autres_decks', { n: hidden })}
          </button>
        )}
      </div>
    );
  };

  /** Téléphone : « Decks publiés » en lignes rang · portrait · joueur · prix / manque (maquette .phone .dk). */
  const DecksCardMobile = () => {
    if (!selDetail) return <p className="wt-note">{t('meta.lecture_depuis_le_pc')}</p>;
    const { sorted, sums } = decksData();
    return (
      <>
        <button type="button" className={`wt-fch${sortKey === 'missing' ? ' on' : ''}`} aria-pressed={sortKey === 'missing'} onClick={() => setSortKey(sortKey === 'missing' ? 'rank' : 'missing')}>
          {t('meta.constructibles_d_abord')}
        </button>
        {sorted.map((d, i) => {
          const s = sums.get(d.slug);
          const lid = d.legend ? legendIdByName(d.legend) : null;
          return (
            <button type="button" className="wt-dk m" key={d.slug || i} onClick={() => d.slug && openDeck(d.slug)}>
              <span className={`rk${d.rank === 1 ? ' g' : ''}`}><Rank r={d.rank} /></span>
              <Pp id={lid} cls="xs" char={d.legend ? shortLegend(d.legend)[0] : null} />
              <span style={{ minWidth: 0 }}>
                <span className="pl">{d.player} <span className="jp-mono mu" style={{ fontSize: 12 }}>· {hasPrice(s) ? `${s.unpriced > 0 ? '≈ ' : ''}${euro(s.price)}` : '—'}</span></span>
                <MissCell s={s} />
              </span>
              <span className="wt-open">›</span>
            </button>
          );
        })}
      </>
    );
  };

  // ─── Deck ouvert : « Table de jeu » (deckTable.jsx, maquette 01 de jeux/deck-ouvert.html) ──
  const closeDeck = () => {
    setDeckSlug(null);
    setScrollToSel((n) => n + 1);
    if (layout === 'mobile') setScreen('event');
  };
  // Fonction de rendu, PAS un composant : déclaré dans MondeTournois, un composant serait un
  // type neuf à chaque rendu → React démonterait la Table de jeu (et fermerait la planche ouverte)
  // à chaque mise à jour de la page (lecture « monde », prix, ♥…).
  const renderDeckView = () => {
    if (deckEntry && deckSum) {
      return (
        <DeckTable
          layout={layout} entry={deckEntry} row={deckRow} sum={deckSum} event={selEvent} slug={deckSlug}
          onBack={closeDeck} onOpenCard={onOpenCard}
          org={org} wishlist={wishlist} notify={notify} ownedOf={ownedOf} prices={prices}
        />
      );
    }
    return (
      <div className="wt-deckview wt-scroll">
        <button type="button" className="wt-back" onClick={closeDeck}>‹ {t('meta.retour_au_tournoi')}</button>
        {canRefresh()
          ? <p className="a-where">{busyDeck ? t('meta.lecture') : (err || t('meta.la_liste_n_a_pas_pu'))}</p>
          : <div className="wt-offline">{t('meta.lecture_depuis_le_pc')}</div>}
      </div>
    );
  };

  // ─── Téléphone : pile liste → tournoi → deck (§ 6.8) ────────────────────────
  if (layout === 'mobile') {
    return (
      <div className="wt-mobile" data-screen={screen} ref={mobileRef}>
        {screen === 'list' && (
          <>
            {filters}
            <div className="wt-scroll">
              {rows.map(r => <ListRow key={r.event.id} r={r} />)}
              {!rows.length && <p className="a-where" style={{ padding: '0 14px' }}>{t('meta.aucun_tournoi_avec_resultats_pour_ce')}</p>}
            </div>
          </>
        )}
        {screen === 'event' && sel && (
          <div className="wt-scroll">
            <button type="button" className="wt-back" onClick={() => setScreen('list')}>‹ {t('nav.tournois')}</button>
            {err && <p className="a-where">{t('meta.lecture_refusee', { m: err })}</p>}
            <Banner compact />
            {!selDetail && <div className="wt-offline">{t('meta.lecture_depuis_le_pc')}</div>}
            {shares && shares.legends.length > 0 && (
              <div className="wt-sec">
                <div className="wt-h">{t('meta.legendes_jouees_2')} <span>{t('meta.top', { n: 4 })}</span></div>
                <LegendsCard top={4} inline />
              </div>
            )}
            <div className="wt-sec">
              <div className="wt-h">{t('meta.decks_publies')} <span>{t('meta.top', { n: 8 })}</span></div>
              <DecksCardMobile />
            </div>
          </div>
        )}
        {screen === 'deck' && renderDeckView()}
      </div>
    );
  }

  // ─── PC : deck lu → page dédiée « Table de jeu » (remplace liste + détail) ────
  if (deckSlug && deckEntry && deckSum) return renderDeckView();

  // ─── PC : liste 400 px + détail (maquette .d1) ──────────────────────────────
  return (
    <div className="wt-pc">
      <div className="wt-list">
        {filters}
        <div className="wt-scroll" ref={listRef}>
          {rows.map(r => <ListRow key={r.event.id} r={r} />)}
          {!rows.length && <p className="a-where" style={{ padding: '0 14px' }}>{t('meta.aucun_tournoi_avec_resultats_pour_ce')}</p>}
        </div>
      </div>
      <div className="wt-det">
        {err && <p className="a-where" style={{ margin: '8px 18px 0' }}>{t('meta.lecture_refusee', { m: err })}</p>}
        <Banner />
        {deckSlug ? (
          renderDeckView()
        ) : (
          <div className="wt-body">
            <LegendsCard top={5} />
            <DecksCard />
          </div>
        )}
      </div>
    </div>
  );
}
