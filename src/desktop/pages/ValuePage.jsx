import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import useValueData from '../../hooks/useValueData.js';
import { refreshPrices, euro, priceRef } from '../../lib/prices.js';
import { displayName } from '../../lib/cardLocale.js';
import { movements } from '../../lib/priceMoves.js';
import { usePrefs } from '../../lib/uiPrefs.js';
import { VALUE_SORTS, selectionSummary } from '../../lib/valueView.js';
import useValueView, { valueSetsOf } from '../../components/value/useValueView.js';
import ValueTile from '../../components/value/ValueTile.jsx';
import ValueFilters from '../../components/value/ValueFilters.jsx';
import ValueHeader from '../../components/value/ValueHeader.jsx';
import ValueChartDialog from '../../components/value/ValueChartDialog.jsx';
import useReliquary from '../../components/collection/useReliquary.jsx';
import StatsView from '../../components/collection/StatsView.jsx';
import { rarityIcon } from '../../lib/symbols.js';
import { rarityLabel } from '../../data/sampleCards.js';
import { tx, locale } from '../../lib/i18n.js';

const WINDOW = 30; // rows each side of the opened one kept for the carousel
const STEP = 120; // tiles drawn per step while scrolling

/**
 * PC « Valeur » — « Vitrine des cotes » (maquette maquettes/parties/valeur.html,
 * design 2) : the Atelier grid applied to the collection with its prices — filter
 * panel on the left, KPI band + 3-month curve on top, results bar, tile grid,
 * footer with the value of the selection. « Statistiques » stays the second tab.
 */
export default function ValuePage({ scannedCards, wishlist, org, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage }) {
  const [tab, setTab] = useState('value');
  const zoom = useReliquary({ stacks: scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage });
  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <header className="flex-shrink-0 px-8 pt-7 pb-4 flex items-end gap-6 border-b border-gold-500/15">
        <h1 className="h-title text-[28px] leading-none">{tx('Valeur')}</h1>
        <div className="seg w-[320px]" role="tablist" aria-label={tx('Vues')}>
          <button role="tab" aria-selected={tab === 'value'} onClick={() => setTab('value')}>{tx('Valeur')}</button>
          <button role="tab" aria-selected={tab === 'stats'} onClick={() => setTab('stats')}>{tx('Statistiques')}</button>
        </div>
      </header>
      {tab === 'value'
        ? <Vitrine scannedCards={scannedCards} wishItems={wishlist.items} zoom={zoom} />
        : <StatsView scannedCards={scannedCards} />}
      {zoom.element}
    </div>
  );
}

function Vitrine({ scannedCards, wishItems, zoom }) {
  const { prices, history, data } = useValueData(scannedCards);
  const [busy, setBusy] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const [mvOpen, setMvOpen] = useState(false);
  const [limit, setLimit] = useState(STEP);
  const scrollRef = useRef(null);
  const sentinel = useRef(null);
  const [prefs] = usePrefs();

  const refresh = async () => { setBusy(true); try { await refreshPrices(true); } finally { setBusy(false); } };

  const nameOf = useCallback((r) => displayName(r.cardData), []);
  const vv = useValueView(data?.all || [], nameOf);

  const sets = useMemo(() => valueSetsOf(data?.all || []), [data]);
  const setName = useMemo(() => Object.fromEntries(sets.map(s => [s.set, s.name])), [sets]);

  const mv = useMemo(
    () => (prices ? movements(prices, scannedCards, wishItems, prefs, priceRef()) : null),
    [prices, scannedCards, wishItems, prefs],
  );

  // Progressive rendering: more tiles as the end of the grid comes into view
  useEffect(() => { setLimit(STEP); scrollRef.current?.scrollTo?.(0, 0); }, [vv.rows]);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((es) => { if (es.some(e => e.isIntersecting)) setLimit(n => n + STEP); }, { root: scrollRef.current, rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [vv.rows, limit]);

  const open = useCallback((id) => {
    const i = vv.rows.findIndex(r => r.cardData.id === id);
    if (i < 0) return;
    const list = vv.rows.slice(Math.max(0, i - WINDOW), i + WINDOW + 1).map(r => r.cardData.id);
    zoom.open(id, { list });
  }, [vv.rows, zoom]);

  if (!prices || !data) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center">
        <p className="text-rift-300">{tx('Les prix Cardmarket ne sont pas encore téléchargés (connexion Internet nécessaire).')}</p>
        <button onClick={refresh} disabled={busy} className="btn-primary h-11 px-6"><RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> {tx('Télécharger les prix')}</button>
      </div>
    );
  }

  const sel = selectionSummary(vv.rows, data.total.value);
  const shown = vv.rows.slice(0, limit);
  return (
    <div className="valp">
      <ValueFilters view={vv.view} setView={vv.setView} setQuery={vv.setQuery} counts={vv.counts} sets={sets} />
      <div className="m3">
        <ValueHeader data={data} prices={prices} history={history} mv={mv} mvOpen={mvOpen}
          onToggleMv={() => setMvOpen(o => !o)} onChart={() => setChartOpen(true)}
          scannedCards={scannedCards} wishItems={wishItems} onOpen={open} />
        <div className="rb">
          <span className="cnt">{vv.rows.length}<small>{tx('cartes · {n} exemplaires', { n: sel.copies.toLocaleString(locale()) })}</small></span>
          {vv.view.sets.map(s => (
            <span key={s} className="fchip">{setName[s] || s}<button type="button" onClick={() => vv.setView({ sets: vv.view.sets.filter(x => x !== s) })} aria-label={tx('Retirer le filtre {name}', { name: setName[s] || s })}>×</button></span>
          ))}
          {vv.view.rarities.map(r => (
            <span key={r} className="fchip">{rarityIcon(r) && <img src={rarityIcon(r)} alt="" />}{rarityLabel(r)}<button type="button" onClick={() => vv.setView({ rarities: vv.view.rarities.filter(x => x !== r) })} aria-label={tx('Retirer le filtre {name}', { name: rarityLabel(r) })}>×</button></span>
          ))}
          <span className="grow" />
          <select className="sel" value={vv.view.sort} onChange={(e) => vv.setView({ sort: e.target.value })} aria-label={tx('Trier')}>
            {VALUE_SORTS.map(s => <option key={s.id} value={s.id}>{tx('Tri :')} {s.label}</option>)}
          </select>
          <button type="button" className="btn" onClick={refresh} disabled={busy}
            title={`${prices.matched}/${prices.total} ${tx('cartes reconnues sur Cardmarket')}`}>
            <RefreshCw className={busy ? 'animate-spin' : ''} /> {tx('Mettre à jour')}
          </button>
        </div>
        <div className="vscroll" ref={scrollRef}>
          <div className="vgrid" data-help="value.tile">
            {shown.map(r => <ValueTile key={r.key} row={r} name={nameOf(r)} onOpen={open} />)}
            {limit < vv.rows.length && <div ref={sentinel} className="h-10 col-span-full" aria-hidden="true" />}
            {vv.rows.length === 0 && <div className="empty">{tx('Aucune carte ne correspond')}</div>}
          </div>
        </div>
        <div className="foot" data-help="value.selection">
          <span className="hexn">{sel.copies.toLocaleString(locale())}</span>
          <p>{tx('Valeur de la sélection')}<b>{euro(sel.value)}</b></p>
          <p>{tx('Part de la collection')}<b>{Math.round(sel.share * 100)} %</b></p>
          <span className="note">{tx('Prix tendance Cardmarket · foils au prix foil · ≈ = estimé')}</span>
        </div>
      </div>
      <ValueChartDialog open={chartOpen} onClose={() => setChartOpen(false)} history={history} />
    </div>
  );
}
