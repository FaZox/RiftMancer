import React, { useEffect, useMemo, useState } from 'react';

import { tx } from '../../lib/i18n.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { euro, priceRef, PRICE_REF_LABEL } from '../../lib/prices.js';

import { artOf, thumbOf, legendIdByName, shortLegend } from './bits.jsx';
import { copyWorldDeck, worldMissingToWishes, dateShortFr } from './mondeViews.jsx';
import { rfrCodeToDeck } from '../../lib/worldSources.js';
import DeckBoard from '../board/DeckBoard.jsx';

/**
 * « Table de jeu » — deck ouvert d'un tournoi du monde (maquette retenue 01 de
 * archive/maquettes/jeux/deck-ouvert.html, choisie le 2026-12-01).
 *
 * PC : page dédiée (remplace liste + détail de Tournois) — bandeau vainqueur +
 * 4 chiffres ; à gauche les cartes en grand par section (grisées « −n » si
 * absentes de la collection, cadre rose s'il en manque une partie, prix à
 * l'unité) ; à droite la decklist (j'ai / qté · prix) et les totaux. Survoler
 * une carte allume sa ligne et inversement. Filtre Tout / Il me manque / Je l'ai.
 * Téléphone : écran plein, onglets Cartes / Liste / Il me manque, barre
 * « il te manque » en bas, toucher une carte → détail.
 *
 * `sum` = deckCollectionSummary(entry, ownedOf, prices, getCard) (calculé par
 * MondeTournois) : manque compté par oracle, side inclus, prix non foil.
 */

const ZONES = ['legend', 'champion', 'main', 'rune', 'battlefield', 'side'];
const ZONE_LABEL = {
  legend: () => tx('Légende'),
  champion: () => tx('Champion'),
  main: () => tx('Deck principal'),
  rune: () => tx('Runes'),
  battlefield: () => tx('Champs de bataille'),
  side: () => tx('Side'),
};
/** Rangées de visuels : les cartes « seules » (légende, champion, champs) partagent une rangée. */
const VIS_ROWS = [
  [['legend', 'champion', 'battlefield'], () => tx('Légende · champion · champs de bataille')],
  [['main'], () => tx('Deck principal')],
  [['rune'], () => tx('Runes')],
  [['side'], () => tx('Side')],
];
const DOMAIN_COL = { fury: '#ff5a4e', calm: '#3ddc97', mind: '#4aa3ff', body: '#e8834a', chaos: '#b48cff', order: '#e8c973' };

const hasPrice = (s) => !!s && s.total - s.unknown - s.unpriced > 0;
const money = (v) => (v == null ? '—' : euro(v));

/** Lignes enrichies (nom localisé, type, énergie, domaine) à partir du résumé. */
function useRows(sum) {
  return useMemo(() => {
    const m = getMatcher();
    return (sum?.cards || []).map((c) => {
      const d = m.getCardData(c.cardId) || {};
      return {
        ...c,
        name: getLocalizedName(d, displayLanguage()) || d.name || c.cardId,
        type: d.type || null,
        energy: d.energy ?? null,
        domain: d.domain || null,

      };
    });
  }, [sum]);
}

/**
 * Une carte en visuel : au-dessus, la quantité qui te manque (« il manque 2 ») ;
 * en dessous, son nom. Grisée (absente) / cadre rose (en partie) seulement
 * quand « Voir possédés » est actif (`owned`).
 */
function CardTile({ r, hl, onHover, onOpen, owned = false, showPrice = true }) {
  const all = r.missing > 0 && r.missing >= r.quantity;
  const part = r.missing > 0 && !all;
  return (
    <div className="dt-tile">
      <span className={`dt-need${r.missing ? '' : ' ok'}`}>
        {r.missing ? tx('il manque {n}', { n: r.missing }) : (owned ? `✓ ${tx('possédée')}` : '')}
      </span>
      <button
        type="button"
        className={`dt-cd${owned && all ? ' miss' : ''}${owned && part ? ' part' : ''}${owned && !r.missing ? ' have' : ''}${hl ? ' hl' : ''}`}
        style={{ backgroundImage: `url(${thumbOf(r.cardId)})` }}
        onMouseEnter={() => onHover?.(r.cardId)}
        onMouseLeave={() => onHover?.(null)}
        onClick={() => onOpen?.(r.cardId)}
        aria-label={`${r.quantity} × ${r.name}${r.missing ? ` — ${tx('il manque {n}', { n: r.missing })}` : ''}`}
        title={`${r.quantity} × ${r.name}`}
      >
        <span className="q">×{r.quantity}</span>
        {showPrice && r.unit != null && <span className="px">{euro(r.unit)}</span>}
      </button>
      <span className="dt-name" title={r.name}>{r.name}</span>
    </div>
  );
}

/** Bascule « Voir possédés » : grise les cartes absentes de la collection. */
function OwnedToggle({ on, onChange }) {
  return (
    <button type="button" className={`dt-toggle${on ? ' on' : ''}`} aria-pressed={on} onClick={() => onChange(!on)}>
      <span>{on ? '◉' : '○'} {tx('Voir possédés')}</span>
    </button>
  );
}

const Energy = ({ r }) => (
  <span className="dt-en" style={{ borderColor: DOMAIN_COL[r.domain] || undefined }}>{r.energy == null ? '–' : r.energy}</span>
);

/** Ligne de decklist (maquette .ln) : qté · énergie · nom · j'ai/qté · prix. */
function ListLine({ r, hl, onHover, onOpen }) {
  return (
    <button
      type="button"
      className={`dt-ln${r.missing ? ' miss' : ''}${hl ? ' hl' : ''}`}
      onMouseEnter={() => onHover?.(r.cardId)}
      onMouseLeave={() => onHover?.(null)}
      onClick={() => onOpen?.(r.cardId)}
    >
      <span className="q">{r.quantity}</span>
      <Energy r={r} />
      <span className="n">{r.name}</span>
      <span className="o">{r.owned}/{r.quantity}</span>
      <span className="p">{money(r.unit)}</span>
    </button>
  );
}

/** Texte « liste d'achat » (presse-papiers) : manquantes triées par coût. */
function shoppingText(rows, sum, title) {
  const miss = rows.filter(r => r.missing > 0).sort((a, b) => (b.unit || 0) * b.missing - (a.unit || 0) * a.missing);
  const lines = miss.map(r => `${r.missing} ${r.name}${r.unit != null ? ` — ${euro(r.unit)} / u.` : ''}`);
  return [title, ...lines, hasPrice(sum) ? tx('Total : {cost}', { cost: euro(sum.missingCost) }) : ''].filter(Boolean).join('\n');
}

export function DeckTable({ layout = 'pc', entry, row, sum, event, slug, onBack, onOpenCard, org, wishlist, notify, ownedOf, prices }) {
  const [owned, setOwned] = useState(false);     // « Voir possédés » : grise les absentes (désactivé par défaut)
  const [hover, setHover] = useState(null);
  const [tab, setTab] = useState('cartes');     // téléphone : cartes | liste
  const [peek, setPeek] = useState(null);       // téléphone : carte touchée
  const [boardOpen, setBoardOpen] = useState(false); // planche plein écran (PLAN-planche-deck.md)
  const rows = useRows(sum);

  // Échap = retour au tournoi · P = planche (PC)
  useEffect(() => {
    if (layout !== 'pc') return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { if (!boardOpen) onBack?.(); return; }
      if (e.key.toLowerCase() === 'p' && !boardOpen && !/INPUT|TEXTAREA/.test(e.target?.tagName || '')) setBoardOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [layout, onBack, boardOpen]);

  // Le même modèle de deck que « mes decks » pour la planche (rfrCodeToDeck).
  const boardDeck = useMemo(() => rfrCodeToDeck(entry?.code || '', (id) => getMatcher().getCardData(id)), [entry]);

  const legendId = legendIdByName(entry.legendName) || rows.find(r => r.zone === 'legend')?.cardId || null;
  const championId = rows.find(r => r.zone === 'champion')?.cardId || null;
  const place = row?.placementNum ? (row.placementNum === 1 ? tx('1er') : tx('{n}e', { n: row.placementNum })) : null;
  const ctxShort = (entry.tournamentContext || '').replace(/\s*\(\d{4}-\d{2}-\d{2}\)$/, '') || event?.name || '';
  const interdites = row?.interdites || [];
  const priced = hasPrice(sum);
  const fullPrice = priced ? `${sum.unpriced > 0 ? '≈ ' : ''}${euro(sum.price)}` : '—';
  const missCost = priced ? euro(sum.missingCost) : '—';
  const refLabel = PRICE_REF_LABEL[priceRef()] || priceRef();

  const copy = () => copyWorldDeck(org, entry, notify);
  const toWishes = () => worldMissingToWishes(entry, ownedOf, prices, wishlist, notify);
  const copyShopping = async () => {
    try {
      await navigator.clipboard.writeText(shoppingText(rows, sum, `${entry.playerName} — ${entry.legendName}`));
      notify?.(tx('Liste d’achat copiée.'), 'success');
    } catch { notify?.(tx('Copie impossible.'), 'info'); }
  };
  const open = (id) => {
    if (layout === 'mobile') setPeek(id);
    else onOpenCard?.(id);
  };

  // Planche de deck (plein écran) : « {joueur} ({rang}) · {tournoi} » (PLAN-planche-deck.md § 8)
  const boardTitle = `${entry.playerName}${place ? ` (${place})` : ''} · ${ctxShort}`;
  const boardFooter = `RiftMancer · Riftbound France · ${dateShortFr((entry.fetchedAt || '').slice(0, 10))}`;
  const boardEl = boardOpen && slug ? (
    <DeckBoard open deck={boardDeck} boardId={`world:${slug}`} title={boardTitle} footer={boardFooter}
      ownedOf={ownedOf} onClose={() => setBoardOpen(false)} layout={layout} />
  ) : null;

  const zoneRows = (z) => rows.filter(r => r.zone === z);
  const count = (list) => list.reduce((s, r) => s + r.quantity, 0);

  // ─── Téléphone ──────────────────────────────────────────────────────────────
  if (layout === 'mobile') {
    const peekRow = rows.find(r => r.cardId === peek) || null;
    return (
      <div className="dt-m">
        <button type="button" className="wt-back" onClick={onBack}>‹ {tx('Retour au tournoi')}</button>
        <div className="dt-mhead">
          <span className="dt-cd static" style={{ backgroundImage: `url(${thumbOf(legendId)})` }} />
          <div style={{ minWidth: 0 }}>
            <b>{entry.playerName}</b>
            <span>{shortLegend(entry.legendName || '')}{place ? ` · ${place}` : ''} · {tx('{n} cartes', { n: sum.total })} · {fullPrice}</span>
          </div>
        </div>
        <div className="dt-mtabs" role="tablist">
          {[['cartes', tx('Cartes')], ['liste', tx('Liste')]].map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><span>{l}</span></button>
          ))}
          {tab === 'cartes' && <OwnedToggle on={owned} onChange={setOwned} />}
        </div>
        <div className="dt-mbody">
          {tab === 'cartes' && VIS_ROWS.map(([zs, label]) => {
            const rs = zs.flatMap(zoneRows);
            if (!rs.length) return null;
            return (
              <div key={zs.join()}>
                <div className="dt-sec">{label()} <b>{count(rs)}</b></div>
                <div className="dt-grid">{rs.map(r => <CardTile key={r.cardId + r.zone} r={r} onOpen={open} owned={owned} showPrice={false} />)}</div>
              </div>
            );
          })}
          {tab === 'liste' && ZONES.map(z => {
            const rs = zoneRows(z);
            if (!rs.length) return null;
            return (
              <div key={z}>
                <div className="dt-lsec">{ZONE_LABEL[z]()}<span>{count(rs)}</span></div>
                {rs.map(r => <ListLine key={r.cardId + r.zone} r={r} onOpen={open} />)}
              </div>
            );
          })}
        </div>
        <div className="dt-mbar">
          <div><b className="pk">{sum.missing}</b> <small>{tx('manquantes')}</small><br /><b className="pk">{missCost}</b> <small>{tx('à compléter')}</small></div>
          <span className="jp-grow" />
          {slug && <button type="button" className="a-btn ghost sm" onClick={() => setBoardOpen(true)}><span className="a-unskew">▦ {tx('Planche')}</span></button>}
          {org && <button type="button" className="a-btn ghost sm" onClick={copy}><span className="a-unskew">{tx('Copier')}</span></button>}
          {wishlist && <button type="button" className="a-btn pink sm" disabled={!sum.missing} onClick={toWishes}><span className="a-unskew">♥ {tx('Souhaits')}</span></button>}
        </div>
        {peekRow && (
          <div className="dt-peek" role="dialog" aria-label={peekRow.name} onClick={() => setPeek(null)}>
            <div onClick={(e) => e.stopPropagation()}>
              <span className="dt-cd static" style={{ backgroundImage: artOf(peekRow.cardId) }} />
              <div>
                <b>{peekRow.name}</b>
                <span className="jp-mono">×{peekRow.quantity} · {tx('j’en ai {n}', { n: peekRow.owned })}</span>
                {peekRow.missing > 0 && <span className="jp-mono pk">{tx('il manque {n}', { n: peekRow.missing })}</span>}
                <span className="jp-mono gd">{peekRow.unit != null ? tx('{cost} / u.', { cost: euro(peekRow.unit) }) : tx('sans prix')}</span>
                <button type="button" className="a-btn ghost sm" onClick={() => setPeek(null)}><span className="a-unskew">{tx('Fermer')}</span></button>
              </div>
            </div>
          </div>
        )}
        {boardEl}
      </div>
    );
  }

  // ─── PC : page dédiée ──────────────────────────────────────────────────────
  return (
    <div className="dt-page">
      <div className="dt-crumb">
        <button type="button" className="dt-backbtn" onClick={onBack}>‹ {tx('Retour au tournoi')}</button>
        <span>{tx('Tournois')} › {event?.name || ctxShort}</span>
        <span className="jp-grow" />
        <span>{tx('Source')} <b>Riftbound France</b> · {tx('lu le {date}', { date: dateShortFr((entry.fetchedAt || '').slice(0, 10)) })}</span>
      </div>
      <div className="dt-hero" style={{ '--a': artOf(legendId) }}>
        {legendId && <span className="dt-cd static" style={{ backgroundImage: `url(${thumbOf(legendId)})` }} />}
        {championId && <span className="dt-cd static sm" style={{ backgroundImage: `url(${thumbOf(championId)})` }} />}
        <div className="in">
          <span className="wt-tag gd">{place ? `${place} · ` : ''}{ctxShort}</span>
          <h3>{entry.playerName}</h3>
          <div className="ctx">
            {entry.legendName}
            {event?.set ? ` · ${tx('set')} ${event.set}` : ''}
            {' · '}
            <span className={interdites.length ? 'pk' : ''}>
              {interdites.length ? `⚠ ${tx('{n} cartes interdites : {list}', { n: interdites.length, list: interdites.join(', ') })}` : tx('aucune carte interdite')}
            </span>
          </div>
          <div className="acts">
            {org && <button type="button" className="a-btn" onClick={copy}><span className="a-unskew">{tx('Copier dans Decks')}</span></button>}
            {wishlist && (
              <button type="button" className="a-btn pink" disabled={!sum.missing} onClick={toWishes}>
                <span className="a-unskew">♥ {tx('{n} manquantes', { n: sum.missing })}</span>
              </button>
            )}
            <button type="button" className="a-btn ghost" disabled={!sum.missing} onClick={copyShopping}><span className="a-unskew">{tx('Liste d’achat')}</span></button>
            {slug && <button type="button" className="a-btn ghost" onClick={() => setBoardOpen(true)}><span className="a-unskew">▦ {tx('Planche')}</span></button>}
          </div>
        </div>
        <div className="dt-stats">
          <div><b>{sum.total}</b><small>{tx('cartes')}</small></div>
          <div className="gd"><b>{fullPrice}</b><small>{tx('deck complet')}</small></div>
          <div className={sum.missing ? 'pk' : 'ok'}><b>{sum.missing}</b><small>{tx('manquantes')}</small></div>
          <div className={sum.missing ? 'pk' : 'ok'}><b>{sum.missing ? missCost : '✓'}</b><small>{tx('à compléter')}</small></div>
        </div>
      </div>
      <div className="dt-body">
        <div className="dt-vis wt-scroll">
          <div className="dt-tools">
            <OwnedToggle on={owned} onChange={setOwned} />
            <span className="jp-grow" />
            <span className="dt-legend">
              {owned
                ? tx('Grisée = absente de ta collection · cadre rose = il en manque une partie · prix à l’unité ({ref}, non foil)', { ref: refLabel })
                : tx('« il manque n » au-dessus de la carte · prix à l’unité ({ref}, non foil)', { ref: refLabel })}
            </span>
          </div>
          {VIS_ROWS.map(([zs, label]) => {
            const rs = zs.flatMap(zoneRows);
            if (!rs.length) return null;
            return (
              <div key={zs.join()}>
                <div className="dt-sec">{label()} <b>{count(rs)}</b></div>
                <div className="dt-grid">
                  {rs.map(r => <CardTile key={r.cardId + r.zone} r={r} hl={hover === r.cardId} onHover={setHover} onOpen={open} owned={owned} />)}
                </div>
              </div>
            );
          })}
          {sum.unknown > 0 && <p className="dt-legend">{tx('{n} cartes non reconnues dans le catalogue', { n: sum.unknown })}</p>}
        </div>
        <div className="dt-list">
          <h4>{tx('Decklist')} <span>{tx('{n} cartes', { n: sum.total })}</span><span className="jp-grow" /><span className="jp-mono">{tx('j’ai / qté · prix')}</span></h4>
          <div className="wt-scroll">
            {ZONES.map(z => {
              const rs = zoneRows(z);
              if (!rs.length) return null;
              return (
                <div key={z}>
                  <div className="dt-lsec">{ZONE_LABEL[z]()}<span>{count(rs)}</span></div>
                  {rs.map(r => <ListLine key={r.cardId + r.zone} r={r} hl={hover === r.cardId} onHover={setHover} onOpen={open} />)}
                </div>
              );
            })}
          </div>
          <div className="dt-foot">
            <div><span>{tx('Deck complet')}</span><b className="gd">{fullPrice}</b></div>
            <div><span>{sum.missing ? tx('Il te manque {n} cartes', { n: sum.missing }) : `✓ ${tx('complet')}`}</span><b className="pk">{sum.missing ? missCost : ''}</b></div>
            {entry.priceTotal != null && <div className="mu"><span>{tx('Prix Riftbound France')}</span><span className="jp-mono">{euro(entry.priceTotal)}</span></div>}
          </div>
        </div>
      </div>
      {boardEl}
    </div>
  );
}
