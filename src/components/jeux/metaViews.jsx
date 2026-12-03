import React, { useMemo } from 'react';

import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { circleMeta } from '../../lib/metaStats.js';
import { ownedByCard, ownedByOracle } from '../../lib/friendLists.js';
import { usePrices, unitPrice, priceRef, euro } from '../../lib/prices.js';
import { getPrefs } from '../../lib/uiPrefs.js';
import { canonicalLegend, legendName } from '../matches/MatchesView.jsx';
import { tx } from '../../lib/i18n.js';
import { artOf, thumbOf, Chip, Grow, H, Head, Pp, Src, Tabs, shortLegend } from './bits.jsx';
import { useCercle } from './cercleViews.jsx';

/**
 * Vues Méta (PLAN-jeux-pages.md § 7, maquette arene-pages.html#meta /
 * arene-mobile.html « Méta ») : tier list S/A/B/C des Légendes du Cercle,
 * fiche (présence, victoires, tendance, matchups, liste type avec les
 * manquantes en grisé), actions COPIER / ♥ MANQUANTES. Le volet « Monde »
 * attend la source étudiée au § 2 du plan (« Source à venir »).
 */

export function useMeta(org, scannedCards) {
  const cercle = useCercle(org, scannedCards, null);
  const rows = useMemo(() => circleMeta({
    matches: cercle.all,
    decks: org.decks.items,
    legendOf: canonicalLegend,
  }), [cercle.all, org.decks.items]);
  const owned = useMemo(() => ownedByCard(scannedCards || []), [scannedCards]);
  // Possédé par oracle (toutes impressions d'une même carte ensemble) : les tournois
  // du monde comparent les decklists à la collection par oracle (PLAN § 5.3).
  const ownedGroups = useMemo(() => ownedByOracle(scannedCards || []), [scannedCards]);
  const { prices } = usePrices();
  return { rows, owned, ownedGroups, prices, cercle };
}

const cardOf = (id) => getMatcher().getCardData(id);
const nameOf = (id) => { const c = cardOf(id); return c ? getLocalizedName(c, displayLanguage()) : (legendName(id) || '—'); };

/** Archétype affiché : domaine dominant de la liste type (maquette .arch). */
function archOf(deck) {
  if (!deck?.cards?.length) return '—';
  const n = new Map();
  for (const it of deck.cards) {
    const c = cardOf(it.cardId);
    const d = c?.domain || c?.domains?.[0];
    if (d) n.set(d, (n.get(d) || 0) + it.quantity);
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
}

/** Tiers S/A/B/C (maquette .tier/.lg). */
export function Tiers({ rows, sel, onSel, maxPerTier = Infinity }) {
  return (
    <div className="tiers">
      {['S', 'A', 'B', 'C'].map(t => (
        <div className="tier" key={t}>
          <div className={`tl ${t}`}>{t}</div>
          <div className="ls">
            {rows.filter(r => r.tier === t).slice(0, maxPerTier).map(r => (
              <button type="button" key={r.legendId} className={`lg${sel === r.legendId ? ' on' : ''}`} onClick={() => onSel(r.legendId)}>
                <Pp id={r.legendId} cls="sm" />
                <b>{r.share}%</b>
                <span className={`tr ${r.trend >= 0 ? 'cy' : 'pk'}`}>{r.trend >= 0 ? '▲' : '▼'}{Math.abs(r.trend)}</span>
                <small>{shortLegend(nameOf(r.legendId))}</small>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Fiche de la Légende sélectionnée, PC (maquette .side). */
export function SideFiche({ row, owned, prices, onCopy, onMissing, onOpenCard }) {
  const deck = row?.deck;
  const main = useMemo(() => {
    const cards = (deck?.cards || []).filter(c => c.zone === 'main' || !c.zone);
    return cards.slice(0, 16).map(c => ({ ...c, owned: owned.get(c.cardId) || 0 }));
  }, [deck, owned]);
  const tot = (deck?.cards || []).reduce((s, c) => s + c.quantity, 0);
  const own = (deck?.cards || []).reduce((s, c) => s + Math.min(c.quantity, owned.get(c.cardId) || 0), 0);
  const cost = main.reduce((s, c) => s + Math.max(0, c.quantity - c.owned) * (unitPrice(prices, c.cardId, false, priceRef()) || 0), 0);
  if (!row) return null;
  return (
    <aside className="jp-side" style={{ '--a': artOf(row.legendId) }}>
      <div className="top">
        <Pp id={row.legendId} cls="lg" />
        <div>
          <span className="a-tag"><span className="a-unskew">{archOf(deck).toUpperCase()} · TIER {row.tier}</span></span>
          <h2>{nameOf(row.legendId)}</h2>
          <div className="a-bug">
            <div><small>{tx('PRÉSENCE')}</small><b>{row.share}%</b></div>
            <div><small>{tx('VICT.')}</small><b>{row.winrate}%</b></div>
            <div><small>{tx('TENDANCE')}</small><b className={row.trend >= 0 ? 'cy' : 'pk'} style={{ fontSize: 22 }}>{row.trend >= 0 ? '+' : ''}{row.trend}</b></div>
          </div>
        </div>
      </div>
      <div className="mu">
        <H>{tx('MATCHUPS')} <span>{tx('victoires contre')}</span></H>
        {row.matchups.map(m => (
          <div className="r" key={m.opp}>
            <Pp id={m.opp} cls="sm" />
            <span style={{ font: '600 12px "Barlow Condensed", Bahnschrift, sans-serif' }}>{shortLegend(nameOf(m.opp))}</span>
            <span className="bar"><i style={{ width: `${m.winrate}%` }} /></span>
            <b className={`jp-mono ${m.winrate >= 50 ? 'cy' : 'pk'}`}>{m.winrate}%</b>
          </div>
        ))}
      </div>
      <div className="decklist">
        <H>{tx('LISTE TYPE')} <span>{tx('grisées = il te manque')}</span></H>
        <div className="g">
          {main.map(c => (
            <div key={c.cardId} className={c.owned >= c.quantity ? '' : 'miss'}>
              <img src={thumbOf(c.cardId)} alt={nameOf(c.cardId)} loading="lazy" onClick={() => onOpenCard?.(c.cardId)} />
              <b>×{c.quantity}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="ft">
        <span style={{ font: '600 12px "Barlow Condensed", Bahnschrift, sans-serif', color: '#9aa1ad' }}>
          {tx('Tu as')} <b className="cy jp-mono">{own}/{tot}</b> {tx('cartes · il manque')} <b className="pk jp-mono">{euro(cost)}</b>
        </span>
        <Grow />
        <button type="button" className="a-btn ghost" style={{ padding: '8px 12px', fontSize: 12 }} onClick={onMissing}>♥ {tx('MANQUANTES')}</button>
        <button type="button" className="a-btn" style={{ padding: '8px 12px', fontSize: 12 }} onClick={onCopy}>{tx('COPIER')}</button>
      </div>
    </aside>
  );
}

/** Actions COPIER / ♥ MANQUANTES : branchées sur decks.save et wishlist.setWanted. */
export function useMetaActions(org, wishlist, notify) {
  const copyDeck = (row) => {
    const deck = row?.deck;
    if (!deck) { notify?.(tx('Aucune liste type pour cette Légende dans le Cercle.'), 'info'); return; }
    const saved = org.decks.save({
      name: `${shortLegend(nameOf(row.legendId))} — ${tx('liste type')}`,
      legendId: row.legendId,
      championId: deck.championId || null,
      cards: deck.cards,
      note: '',
      format: getPrefs().gameFormat || 'standard',
    });
    notify?.(tx('Deck « {name} » créé dans Decks.', { name: saved.name }), 'success');
  };
  const missingToWishes = (row, owned, prices) => {
    const deck = row?.deck;
    if (!deck) return;
    let n = 0;
    let cost = 0;
    for (const c of deck.cards || []) {
      const miss = c.quantity - (owned.get(c.cardId) || 0);
      if (miss > 0) {
        wishlist.setWanted(c.cardId, miss);
        n += miss;
        cost += miss * (unitPrice(prices, c.cardId, false, priceRef()) || 0);
      }
    }
    notify?.(tx('{n} cartes manquantes ajoutées aux Souhaits ({cost}).', { n, cost: euro(cost) }), 'success');
  };
  return { copyDeck, missingToWishes };
}

/** Fiche compacte téléphone (maquette .sheet). */
export function SheetFiche({ row, owned, onCopy, onMissing }) {
  const deck = row?.deck;
  const tot = (deck?.cards || []).reduce((s, c) => s + c.quantity, 0) || 40;
  const own = (deck?.cards || []).reduce((s, c) => s + Math.min(c.quantity, owned.get(c.cardId) || 0), 0);
  if (!row) return null;
  return (
    <div className="sheet">
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <Pp id={row.legendId} />
        <div style={{ minWidth: 0 }}>
          <Chip c>{`${archOf(deck)} · tier ${row.tier}`}</Chip>
          <div style={{ font: "italic 700 18px 'Barlow Condensed', Bahnschrift, sans-serif", textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{shortLegend(nameOf(row.legendId))}</div>
          <div className="a-bug">
            <div><small>{tx('PRÉS.')}</small><b>{row.share}%</b></div>
            <div><small>{tx('VICT.')}</small><b>{row.winrate}%</b></div>
            <div><small>{tx('TU AS')}</small><b>{own}/{tot}</b></div>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        <button type="button" className="a-btn ghost" style={{ padding: '8px 10px', fontSize: 11, flex: 1 }} onClick={onMissing}>♥ {tx('MANQUANTES')}</button>
        <button type="button" className="a-btn" style={{ padding: '8px 10px', fontSize: 11, flex: 1 }} onClick={onCopy}>{tx('COPIER DANS DECKS')}</button>
      </div>
    </div>
  );
}

export { Head, Tabs, Src, Grow, Chip };
