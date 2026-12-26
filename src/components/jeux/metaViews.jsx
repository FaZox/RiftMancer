import React, { useMemo, useState } from 'react';

import { LayoutGrid } from 'lucide-react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { groupKey } from '../../lib/cardsBrowser.js';
import { locale } from '../../lib/i18n.js';
import DeckBoard from '../board/DeckBoard.jsx';
import { circleMeta } from '../../lib/metaStats.js';
import { ownedByCard, ownedByOracle } from '../../lib/friendLists.js';
import { estimateText, priceEstimate, usePrices, unitPrice, priceRef } from '../../lib/prices.js';
import { getPrefs } from '../../lib/uiPrefs.js';
import { canonicalLegend, legendName } from '../matches/MatchesView.jsx';
import { t } from '../../lib/i18n.js';
import { artOf, thumbOf, Chip, Grow, H, Head, Pp, Src, Tabs, shortLegend } from './bits.jsx';
import { useCercle } from './cercleViews.jsx';
import MetaTierBands from './MetaTierBands.jsx';
import { navLabelNow } from '../../lib/navLabels.js';

/**
 * Vues Méta (PLAN-jeux-pages.md § 7, maquette arene-pages.html#meta /
 * arene-mobile.html « Méta ») : tier list S/A/B/C des Légendes du Cercle,
 * fiche (présence, victoires, tendance, matchups, liste type avec les
 * manquantes en grisé), actions COPIER / ♥ MANQUANTES. Le volet « Monde »
 * est dans mondeViews.jsx.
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

/** Bouton « ▦ Planche » de la liste type (PLAN-planche-deck.md, Q4). */
function MetaBoard({ row, ownedGroups, layout, className, style }) {
  const [open, setOpen] = useState(false);
  const ownedOf = (id) => ownedGroups?.get(groupKey(cardOf(id))) || 0;
  if (!row?.deck?.cards?.length) return null;
  return (
    <>
      <button type="button" className={className} style={style} onClick={() => setOpen(true)}><LayoutGrid className="w-4 h-4" aria-hidden="true" /> {navLabelNow('planche')}</button>
      {open && (
        <DeckBoard open deck={row.deck} boardId={`meta:${row.legendId}`} title={`${shortLegend(nameOf(row.legendId))} · ${t('meta.liste_type')}`}
          footer={`RiftMancer · ${t('meta.mon_cercle')} · ${new Date().toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}`}
          ownedOf={ownedOf} onClose={() => setOpen(false)} layout={layout} />
      )}
    </>
  );
}

/** Tiers S/A/B/C en bandes biseautées (voir MetaTierBands.jsx). */
export function Tiers({ rows, sel, onSel, maxPerTier = Infinity, ownedGroups }) {
  return <MetaTierBands rows={rows} sel={sel} onSel={onSel} ownedGroups={ownedGroups} maxPerTier={maxPerTier} />;
}

/** Fiche de la Légende sélectionnée, PC (maquette .side). */
export function SideFiche({ row, owned, ownedGroups, prices, onCopy, onMissing, onOpenCard, onPrepare }) {
  const deck = row?.deck;
  const main = useMemo(() => {
    const cards = (deck?.cards || []).filter(c => c.zone === 'main' || !c.zone);
    return cards.slice(0, 16).map(c => ({ ...c, owned: owned.get(c.cardId) || 0 }));
  }, [deck, owned]);
  const tot = (deck?.cards || []).reduce((s, c) => s + c.quantity, 0);
  const own = (deck?.cards || []).reduce((s, c) => s + Math.min(c.quantity, owned.get(c.cardId) || 0), 0);
  const cost = priceEstimate(main, c => unitPrice(prices, c.cardId), c => c.quantity - c.owned);
  if (!row) return null;
  return (
    <aside className="jp-side" style={{ '--a': artOf(row.legendId) }}>
      <div className="top">
        <Pp id={row.legendId} cls="lg" />
        <div>
          <span className="a-tag"><span className="a-unskew">{archOf(deck).toUpperCase()} · TIER {row.tier}</span></span>
          <h2>{nameOf(row.legendId)}</h2>
          <div className="a-bug">
            <div><small>{t('meta.presence')}</small><b>{row.share}%</b></div>
            <div><small>{t('meta.vict')}</small><b>{row.winrate}%</b><small>{row.n} {t('meta.matchs_2')}</small></div>
            <div><small>{t('meta.tendance')}</small><b className={row.trend >= 0 ? 'cy' : 'pk'} style={{ fontSize: 22 }}>{row.trend >= 0 ? '+' : ''}{row.trend}</b></div>
          </div>
        </div>
      </div>
      <div className="mu">
        <H>{t('meta.matchups')} <span>{t('meta.victoires_contre')}</span></H>
        {row.matchups.map(m => (
          <div className="r" key={m.opp}>
            <Pp id={m.opp} cls="sm" />
            <span style={{ font: '600 12px "Barlow Condensed", sans-serif' }}>{shortLegend(nameOf(m.opp))}</span>
            <span className="bar"><i style={{ width: `${m.winrate}%` }} /></span>
            <b className={`jp-mono ${m.winrate >= 50 ? 'cy' : 'pk'}`}>{m.winrate}% <small>· {m.w + m.l + m.d} {t('meta.matchs_2')}</small></b>
          </div>
        ))}
      </div>
      <div className="decklist">
        <H>{t('meta.liste_type_2')} <span>{t('meta.grisees_il_te_manque')}</span></H>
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
        <span style={{ font: '600 12px "Barlow Condensed", sans-serif', color: '#9aa1ad' }}>
          {t('meta.tu_as')} <b className="cy jp-mono">{own}/{tot}</b> {t('meta.cartes_il_manque')} <b className="pk jp-mono">{estimateText(cost)}</b>
        </span>
        <Grow />
        {onPrepare && <button type="button" className="a-btn ghost" style={{ padding: '8px 12px', fontSize: 12 }} onClick={onPrepare}>{t('nav.preparer_un_tournoi')}</button>}
        <MetaBoard key={row.legendId} row={row} ownedGroups={ownedGroups} layout="pc" className="a-btn ghost" style={{ padding: '8px 12px', fontSize: 12 }} />
        <button type="button" className="a-btn ghost" style={{ padding: '8px 12px', fontSize: 12 }} onClick={onMissing}>♥ {t('meta.manquantes_4')}</button>
        <button type="button" className="a-btn" style={{ padding: '8px 12px', fontSize: 12 }} onClick={onCopy}>{t('meta.copier')}</button>
      </div>
    </aside>
  );
}

/** Actions COPIER / ♥ MANQUANTES : branchées sur decks.save et wishlist.setWanted. */
export function useMetaActions(org, wishlist, notify) {
  const copyDeck = (row) => {
    const deck = row?.deck;
    if (!deck) { notify?.(t('meta.aucune_liste_type_pour_cette_legende'), 'info'); return; }
    const saved = org.decks.save({
      name: `${shortLegend(nameOf(row.legendId))} — ${t('meta.liste_type')}`,
      legendId: row.legendId,
      championId: deck.championId || null,
      cards: deck.cards,
      note: '',
      format: getPrefs().gameFormat || 'standard',
    });
    notify?.(t('meta.deck_cree_dans_decks', { name: saved.name }), 'success');
  };
  const missingToWishes = (row, owned, prices) => {
    const deck = row?.deck;
    if (!deck) return;
    let n = 0;
    const additions = [];
    for (const c of deck.cards || []) {
      const miss = c.quantity - (owned.get(c.cardId) || 0);
      if (miss > 0) {
        wishlist.setWanted(c.cardId, miss);
        n += miss;
        additions.push({ quantity: miss, price: unitPrice(prices, c.cardId, false, priceRef()) });
      }
    }
    notify?.(t('meta.cartes_manquantes_ajoutees_aux_souhaits_2', { n, cost: estimateText(priceEstimate(additions, r => r.price)) }), 'success');
  };
  return { copyDeck, missingToWishes };
}

/** Fiche compacte téléphone (maquette .sheet). */
export function SheetFiche({ row, owned, ownedGroups, onCopy, onMissing, onPrepare }) {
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
          <div style={{ font: "italic 700 18px 'Barlow Condensed', sans-serif", textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{shortLegend(nameOf(row.legendId))}</div>
          <div className="a-bug">
            <div><small>{t('meta.pres')}</small><b>{row.share}%</b></div>
            <div><small>{t('meta.vict')}</small><b>{row.winrate}%</b><small>{row.n} {t('meta.matchs_2')}</small></div>
            <div><small>{t('meta.tu_as_2')}</small><b>{own}/{tot}</b></div>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
        <MetaBoard key={row.legendId} row={row} ownedGroups={ownedGroups} layout="mobile" className="a-btn ghost" style={{ padding: '8px 10px', fontSize: 12 }} />
        <button type="button" className="a-btn ghost" style={{ padding: '8px 10px', fontSize: 12, flex: 1 }} onClick={onMissing}>♥ {t('meta.manquantes_4')}</button>
        <button type="button" className="a-btn" style={{ padding: '8px 10px', fontSize: 12, flex: 1 }} onClick={onCopy}>{t('meta.copier_dans_decks_2')}</button>
      </div>
      {onPrepare && <button type="button" className="a-btn ghost" style={{ padding: '8px 10px', fontSize: 12, width: '100%', marginTop: 6 }} onClick={onPrepare}>{t('nav.preparer_un_tournoi')}</button>}
    </div>
  );
}

export { Head, Tabs, Src, Grow, Chip };
