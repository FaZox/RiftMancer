import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { tx } from '../../lib/i18n.js';

import { getMatcher } from '../../lib/cardMatcher.js';

import { useMonde, refreshWorldEvent, refreshWorldDeck } from '../../lib/worldSources.js';
import { tournamentRows, eventLegendShares, topDecks, deckCollectionSummary } from '../../lib/worldTournaments.js';
import { groupKey } from '../../lib/cardsBrowser.js';
import { legendKey } from '../../lib/worldMeta.js';
import { priceRef, PRICE_REF_LABEL, euro } from '../../lib/prices.js';

import { useBackHandler } from '../../lib/backButton.js';
import { takeWorldEvent, onWorldEvent } from '../../lib/worldNav.js';

import { Pp, artOf, legendIdByName, shortLegend } from './bits.jsx';
import { DeckTable } from './deckTable.jsx';
import { ZONE_LABELS, dateFr, dateShortFr, copyWorldDeck, readListDays, writeListDays } from './mondeViews.jsx';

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
  return <>{r}<sup>{r === 1 ? tx('er') : tx('e')}</sup></>;
};

/** Au moins une carte reconnue ET avec un prix (les cartes non reconnues ne comptent ni dans le prix ni dans « sans prix »). */
const hasPrice = (s) => !!s && s.total - s.unknown - s.unpriced > 0;

/** Colonne « Prix » : euro du deck complet, « ≈ » si des cartes sont sans prix, « — » sinon. */
const PriceCell = ({ s }) => {
  if (!s) return <span className="wt-px">—</span>;
  const hasAny = hasPrice(s);
  return (
    <span className="wt-px" title={s.unpriced > 0 ? tx('{n} cartes sans prix', { n: s.unpriced }) : undefined}>
      {hasAny ? <>{s.unpriced > 0 ? '≈ ' : ''}{euro(s.price)}</> : '—'}
      <small>{tx('deck complet')}</small>
    </span>
  );
};

/** Colonne « Ma collection » : ✓ complet | il manque N · coût | liste non lue. */
const MissCell = ({ s }) => {
  if (!s) return <span className="wt-miss na">{tx('liste non lue')}</span>;
  if (s.complete) return <span className="wt-miss ok">✓ {tx('complet')}</span>;
  const tips = [
    s.unknown > 0 ? tx('{n} cartes non reconnues dans le catalogue', { n: s.unknown }) : null,
    s.unpriced > 0 ? tx('{n} cartes sans prix', { n: s.unpriced }) : null,
  ].filter(Boolean).join(' · ');
  // aucun prix connu (cache des prix vide) : pas de « 0,00 € » trompeur, seulement le nombre
  const noPrice = s.unpriced >= s.total - s.unknown;
  return (
    <span className="wt-miss" title={tips || undefined}>
      {noPrice
        ? (s.unknown > 0 ? tx('il manque ≥ {n}', { n: s.missing }) : tx('il manque {n}', { n: s.missing }))
        : s.unknown > 0
          ? tx('il manque ≥ {n} · {cost}', { n: s.missing, cost: euro(s.missingCost) })
          : tx('il manque {n} · {cost}', { n: s.missing, cost: euro(s.missingCost) })}
    </span>
  );
};

/** Libellé du lien source du bandeau (§ 6.4 : « riftboundfrance ↗ »). */
const SRC_LINK = { rfr: 'riftboundfrance', ort: 'openrift', atl: 'riftatlas' };

export function MondeTournois({ layout = 'pc', org, wishlist, notify, owned, prices, onOpenCard }) {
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
  const [scrollToSel, setScrollToSel] = useState(askedEvent ? 1 : 0);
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

  const getCard = useCallback((id) => getMatcher().getCardData(id), []);
  /** Possédé par oracle : toutes les impressions de la même carte ensemble (§ 5.3). */
  const ownedOf = useCallback((cardId) => {
    const c = getMatcher().getCardData(cardId);
    return c ? (owned?.get(groupKey(c)) || 0) : 0;
  }, [owned]);

  const rows = useMemo(() => tournamentRows(events, details, { zone, days }), [events, details, zone, days]);
  const zones = useMemo(() => {
    const present = new Set(tournamentRows(events, details, {}).map(r => r.event.zone).filter(Boolean));
    return ['ALL', 'EU', 'US', 'AS', 'OC'].filter(z => z === 'ALL' || present.has(z));
  }, [events, details]);
  const sel = useMemo(() => rows.find(r => r.event.id === selId) || rows[0] || null, [rows, selId]);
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
    if (layout === 'mobile') setScreen('event');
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
          {z === 'ALL' ? tx('Toutes zones') : (ZONE_LABELS[z] ? ZONE_LABELS[z]() : z)}
        </button>
      ))}
      {layout === 'pc' && (
        <span className="wt-days">
          <button type="button" className={`wt-fch${daysOpen ? ' on' : ''}`} onClick={() => { setDaysOpen(!daysOpen); setSortOpen(false); }}>
            {tx('{n} j', { n: days })} ▾
          </button>
          {daysOpen && (
            <span className="wt-pop">
              {[30, 60, 90].map(n => (
                <button key={n} type="button" className={`wt-fch${days === n ? ' on' : ''}`} onClick={() => setPeriod(n)}>{tx('{n} j', { n })}</button>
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
            {dateShortFr(r.event.date)} · {r.event.country || '—'} · {r.players ?? '—'} {tx('joueurs')}
            {r.event.src?.length === 1 && r.event.src[0] === 'ort' ? ` · ${tx('OpenRift')}` : ''}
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
      sel.players ? `${sel.players} ${tx('joueurs')}` : null,
      selEvent.set ? `${tx('set')} ${selEvent.set}` : null,
    ].filter(Boolean).join(' · ');
    return (
      <div className="wt-banner" style={{ '--a': artOf(lid) }}>
        <Pp id={lid} cls={compact ? 'md' : 'lg'} char={selWinner?.legend ? shortLegend(selWinner.legend)[0] : null} />
        <div className="in">
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span className="wt-tag gd">{tx('Vainqueur')}</span>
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
                  <span className="a-unskew">{tx('Voir le deck')}</span>
                </button>
              )}
              <button type="button" className="a-btn ghost" disabled={!winnerDeck} onClick={() => winnerDeck && copyWorldDeck(org, winnerDeck, notify)}>
                <span className="a-unskew">{tx('Copier dans Decks')}</span>
              </button>
              <span className="wt-bstate">
                {winnerSum ? (
                  <span>
                    <span className="mu">{tx('Deck complet')}</span>{' '}
                    <b className="jp-mono">{hasPrice(winnerSum) ? `${winnerSum.unpriced > 0 ? '≈ ' : ''}${euro(winnerSum.price)}` : '—'}</b>
                    {' · '}{winnerSum.complete ? <span className="wt-miss ok">✓ {tx('complet')}</span> : <MissCell s={winnerSum} />}
                  </span>
                ) : selWinner?.deckSlug ? (
                  <>
                    <span className="wt-miss na">{tx('liste non lue')}</span>
                    {canRefresh() && (
                      <button type="button" className="a-btn ghost sm" disabled={busyDeck === selWinner.deckSlug} onClick={() => openDeck(selWinner.deckSlug)}>
                        <span className="a-unskew">{busyDeck === selWinner.deckSlug ? tx('Lecture…') : tx('Lire la liste')}</span>
                      </button>
                    )}
                  </>
                ) : (
                  <span className="mu">{tx('Decklist non publiée')}</span>
                )}
              </span>
            </div>
          )}
          {compact && (
            <div className="cta">
              {selWinner?.deckSlug && (
                <button type="button" className="a-btn sm" onClick={() => openDeck(selWinner.deckSlug)}>
                  <span className="a-unskew">{tx('Voir le deck')}</span>
                </button>
              )}
              <button type="button" className="a-btn sm ghost" disabled={!winnerDeck} onClick={() => winnerDeck && copyWorldDeck(org, winnerDeck, notify)}>
                <span className="a-unskew">{tx('Copier')}</span>
              </button>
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
      ? tx('Parts sur le champ complet ({p} joueurs, OpenRift).', { p: shares.total })
      : tx('Parts calculées sur les {n} decks publiés (sur {p} joueurs, {pct} %) — les mieux classés sont sur-représentés.', {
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
                  <span className="jp-mono mu">{shares.sample === 'field' ? tx('{n} joueurs', { n: l.count }) : tx('{n} decks', { n: l.count })}</span>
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
          {marker && <> <span style={{ color: '#e8c973' }}>▮</span> {tx('= part dans la méta {zone} sur {d} j.', { zone: zoneLabel, d: windowDays })}</>}
        </div>
      </>
    );
    if (inline) return body;
    return (
      <div className="wt-card wt-scroll">
        <div className="wt-h">{tx('Légendes jouées')} <span>{tx('top {n}', { n: top })}</span></div>
        {body}
      </div>
    );
  };

  // ─── Decks publiés : tableau PC (maquette .dkh / .dk), lignes téléphone ─────
  const decksData = () => {
    const all = topDecks(selEvent, selDetail, expanded ? 10000 : 8);
    const total = Array.isArray(selDetail.decks) ? selDetail.decks.length : 0;
    const visible = all.slice(0, page * 40);
    const sums = new Map(visible.map(d => [d.slug, d.slug && decks[d.slug] ? deckCollectionSummary(decks[d.slug], ownedOf, prices, getCard) : null]));
    const sorted = sortKey === 'rank'
      ? visible
      : [...visible].sort((a, b) => {
        const sa = sums.get(a.slug);
        const sb = sums.get(b.slug);
        if (!sa || !sb) return 0;
        return sortKey === 'price' ? (sb.price || 0) - (sa.price || 0) : (sb.missing || 0) - (sa.missing || 0);
      });
    return { sorted, sums, total, others: Math.max(0, total - 8), hidden: all.length - visible.length };
  };

  const DecksCard = () => {
    if (!selDetail) {
      return (
        <div className="wt-card" style={{ display: 'grid', placeItems: 'center', minHeight: 160 }}>
          <p className="a-where" style={{ margin: 0 }}>{tx('Détail non lu.')}</p>
          {canRefresh()
            ? <button type="button" className="a-btn" disabled={busyEvent} onClick={readEvent} style={{ marginTop: 10 }}>
                <span className="a-unskew">{busyEvent ? tx('Lecture…') : tx('Lire ce tournoi')}</span>
              </button>
            : <p className="wt-note" style={{ marginTop: 10 }}>{tx('Lecture depuis le PC')}</p>}
        </div>
      );
    }
    const { sorted, sums, total, others, hidden } = decksData();
    const sortLabels = { rank: tx('tri : rang'), price: tx('tri : prix'), missing: tx('tri : il me manque') };
    return (
      <div className="wt-card wt-scroll">
        <div className="wt-h">
          {tx('Decks publiés')} <span>{tx('{n} meilleurs placements · {t} au total', { n: 8, t: total })}</span>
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
          <span>{tx('Rang')}</span><span /><span>{tx('Joueur · légende')}</span>
          <span style={{ textAlign: 'right' }}>{tx('Prix')}</span><span>{tx('Ma collection')}</span><span />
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
                <span className="a-unskew">{tx('Ouvrir')}</span>
              </button>
            </div>
          );
        })}
        <div className="wt-note" style={{ marginTop: 10 }}>
          {tx('« Prix » = deck complet au prix du marché ({ref}) ; « Ma collection » compare chaque liste à ta collection.', { ref: PRICE_REF_LABEL[priceRef()] })}
          {others > 0 && (canRefresh() || expanded) && (
            <> {tx('Les {n} autres decks :', { n: others })}
              {!expanded && <button type="button" className="wt-link" onClick={() => setExpanded(true)}>{tx('lire à la demande (PC).')}</button>}</>
          )}
          {others > 0 && !canRefresh() && !expanded && <> {tx('lire à la demande (PC).')}</>}
        </div>
        {hidden > 0 && (
          <button type="button" className="wt-link" onClick={() => setPage(page + 1)}>
            {tx('{n} autres decks', { n: hidden })}
          </button>
        )}
      </div>
    );
  };

  /** Téléphone : « Decks publiés » en lignes rang · portrait · joueur · prix / manque (maquette .phone .dk). */
  const DecksCardMobile = () => {
    if (!selDetail) return <p className="wt-note">{tx('Lecture depuis le PC')}</p>;
    const { sorted, sums } = decksData();
    return (
      <>
        {sorted.map((d, i) => {
          const s = sums.get(d.slug);
          const lid = d.legend ? legendIdByName(d.legend) : null;
          return (
            <button type="button" className="wt-dk m" key={d.slug || i} onClick={() => d.slug && openDeck(d.slug)}>
              <span className={`rk${d.rank === 1 ? ' g' : ''}`}><Rank r={d.rank} /></span>
              <Pp id={lid} cls="xs" char={d.legend ? shortLegend(d.legend)[0] : null} />
              <span style={{ minWidth: 0 }}>
                <span className="pl">{d.player} <span className="jp-mono mu" style={{ fontSize: 11.5 }}>· {hasPrice(s) ? `${s.unpriced > 0 ? '≈ ' : ''}${euro(s.price)}` : '—'}</span></span>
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
        <button type="button" className="wt-back" onClick={closeDeck}>‹ {tx('Retour au tournoi')}</button>
        {canRefresh()
          ? <p className="a-where">{busyDeck ? tx('Lecture…') : (err || tx('La liste n’a pas pu être lue.'))}</p>
          : <div className="wt-offline">{tx('Lecture depuis le PC')}</div>}
      </div>
    );
  };

  // ─── Téléphone : pile liste → tournoi → deck (§ 6.8) ────────────────────────
  if (layout === 'mobile') {
    return (
      <div className="wt-mobile">
        {screen === 'list' && (
          <>
            {filters}
            <div className="wt-scroll">
              {rows.map(r => <ListRow key={r.event.id} r={r} />)}
              {!rows.length && <p className="a-where" style={{ padding: '0 14px' }}>{tx('Aucun tournoi avec résultats pour ce filtre.')}</p>}
            </div>
          </>
        )}
        {screen === 'event' && sel && (
          <div className="wt-scroll">
            <button type="button" className="wt-back" onClick={() => setScreen('list')}>‹ {tx('Tournois')}</button>
            {err && <p className="a-where">{tx('Lecture refusée : {m}', { m: err })}</p>}
            <Banner compact />
            {!selDetail && <div className="wt-offline">{tx('Lecture depuis le PC')}</div>}
            {shares && shares.legends.length > 0 && (
              <div className="wt-sec">
                <div className="wt-h">{tx('Légendes jouées')} <span>{tx('top {n}', { n: 4 })}</span></div>
                <LegendsCard top={4} inline />
              </div>
            )}
            <div className="wt-sec">
              <div className="wt-h">{tx('Decks publiés')} <span>{tx('top {n}', { n: 8 })}</span></div>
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
          {!rows.length && <p className="a-where" style={{ padding: '0 14px' }}>{tx('Aucun tournoi avec résultats pour ce filtre.')}</p>}
        </div>
      </div>
      <div className="wt-det">
        {err && <p className="a-where" style={{ margin: '8px 18px 0' }}>{tx('Lecture refusée : {m}', { m: err })}</p>}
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
