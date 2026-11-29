// « Valeur · Vitrine des cotes » (téléphone) — maquette maquettes/parties/mobile.html (V1 / V2) :
// carte de valeur + courbe 3 mois, chiffres et puces qui défilent, grille de 2 avec les prix,
// sélection collée au-dessus de la barre d'onglets, feuille de filtres du bas.
import React, { useCallback, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { pct, refreshPrices, valueHistory, priceRef } from '../../lib/prices.js';
import { isNative } from '../../lib/nativeAssets.js';
import { isDesktop } from '../../lib/collectionDB.js';
import { displayName } from '../../lib/cardLocale.js';
import { movements } from '../../lib/priceMoves.js';
import { usePrefs } from '../../lib/uiPrefs.js';
import { VALUE_FILTERS, VALUE_SORTS, selectionSummary } from '../../lib/valueView.js';
import useValueView, { valueSetsOf } from '../value/useValueView.js';
import { MiniArea, sgn0, eur0 } from '../value/ValueHeader.jsx';
import ValueTile from '../value/ValueTile.jsx';
import ValueFilterSheet from '../value/ValueFilterSheet.jsx';
import PriceChart from '../common/PriceChart.jsx';
import MovementsPanel from '../common/MovementsPanel.jsx';
import Sheet from '../common/Sheet.jsx';
import { useDialog } from '../common/Dialog.jsx';
import useValueData from '../../hooks/useValueData.js';
import { tx, locale } from '../../lib/i18n.js';

const WINDOW = 30; // rows each side of the opened one kept for the carousel
const STEP = 96; // tiles drawn first, then more

// ─── Value (Cardmarket trend prices) ─────────────────────────────────────
/** Collection value over 1, 3, 6 months or all of it (PriceChart). */
export function ValueChart({ history, height = 'h-28' }) {
  return (
    <PriceChart points={valueHistory(history)} height={height} label={tx('Valeur de la collection')} showChange={false}
      empty={tx('L’historique se remplit jour après jour (un point par jour où les prix sont mis à jour).')} />
  );
}

/** « Mettre à jour » des prix (en-tête « ⟳ »), with the phone's error dialog. */
export function usePriceRefresh() {
  const [busy, setBusy] = useState(false);
  const { inform } = useDialog();
  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const ok = await refreshPrices(true);
      if (!ok && !isDesktop) await inform({ title: tx('Prix non mis à jour'), message: tx('Impossible de télécharger les prix Cardmarket. Vérifiez la connexion Internet.') });
    } finally { setBusy(false); }
  }, [inform]);
  return { busy, refresh };
}

export function ValueView({ scannedCards, onOpen, wishItems = [] }) {
  // Value computation shared with the PC page
  const { prices, history, data } = useValueData(scannedCards);
  const { busy, refresh } = usePriceRefresh();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const [mvOpen, setMvOpen] = useState(false);
  const [limit, setLimit] = useState(STEP);
  const [prefs] = usePrefs();

  const nameOf = useCallback((r) => displayName(r.cardData), []);
  const vv = useValueView(data?.all || [], nameOf);
  const sets = useMemo(() => valueSetsOf(data?.all || []), [data]);
  const mv = useMemo(
    () => (prices ? movements(prices, scannedCards, wishItems, prefs, priceRef()) : null),
    [prices, scannedCards, wishItems, prefs],
  );

  const openList = useCallback((id) => {
    const i = vv.rows.findIndex(r => r.cardData.id === id);
    const list = i < 0 ? null : vv.rows.slice(Math.max(0, i - WINDOW), i + WINDOW + 1).map(r => r.cardData.id);
    onOpen(id, list);
  }, [vv.rows, onOpen]);

  if (!prices || !data) {
    return (
      <div className="flex-1 overflow-y-auto pb-20">
        <p className="text-xs text-rift-400 py-8 text-center">
          {isDesktop || isNative
            ? tx('Téléchargement des prix Cardmarket… (connexion Internet nécessaire)')
            : tx('Les prix viennent de l’app PC ou du téléphone.')}
          {isNative && (
            <button onClick={refresh} disabled={busy} className="btn-ghost text-xs py-1.5 px-3 mt-3 mx-auto">
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> {tx('Télécharger les prix')}
            </button>
          )}
        </p>
      </div>
    );
  }

  const sel = selectionSummary(vv.rows, data.total.value);
  const week = data.week;
  const gain = data.paidCopies ? data.paidValue - data.paid : null;
  const pts = valueHistory(history);
  const m30 = pts.length > 1 && pts[Math.max(0, pts.length - 31)]?.v != null ? pts[pts.length - 1].v - pts[Math.max(0, pts.length - 31)].v : null;
  const pricedCards = new Set(data.all.filter(r => r.unit != null).map(r => r.cardData.id)).size;
  const priceDate = new Date(prices.priceDate || prices.updatedAt).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  const mvCount = mv ? mv.up.length + mv.down.length + mv.wish.length : 0;
  const nf = vv.view.sets.length + vv.view.rarities.length;
  const shown = vv.rows.slice(0, limit);

  return (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="vtop">
          <small>{tx('Valeur de ta collection')}</small>
          <b>{eur0(data.total.value)}</b>
          <span className={`ch ${week ? (week.diff >= 0 ? 'up' : 'dn') : ''}`}>
            {week ? `${sgn0(week.diff)} · ${pct(week.pct)} ${tx('sur 7 j')}` : '—'}
          </span>
          <button type="button" className="minichart" onClick={() => setChartOpen(true)} data-help="value.chart"
            aria-label={tx('Évolution de la valeur — grande courbe')} title={tx('Voir la grande courbe')}>
            <MiniArea points={pts} height={56} />
          </button>
        </div>
        <div className="kr">
          <div className="kpi"><small>{tx('Plus-value')}</small><b className={gain == null ? '' : gain >= 0 ? 'up' : 'dn'}>{gain == null ? '—' : sgn0(gain)}</b></div>
          <div className="kpi"><small>{tx('30 jours')}</small><b className={m30 == null ? '' : m30 >= 0 ? 'up' : 'dn'}>{m30 == null ? '—' : sgn0(m30)}</b></div>
          <div className="kpi"><small>{tx('Cartes cotées')}</small><b>{pricedCards.toLocaleString(locale())}</b></div>
          <div className="kpi"><small>{tx('Prix du')}</small><b className="date">{priceDate}</b></div>
        </div>
        <div className="crow">
          {mvCount > 0 && (
            <button type="button" className="pill" onClick={() => setMvOpen(true)}>
              ▲▼ {tx('Mouvements')} <small>{mvCount}</small>
            </button>
          )}
          <button type="button" className="fbt" onClick={() => setSheetOpen(true)} data-help="value.filters"
            aria-label={nf ? `${tx('Filtres')}, ${nf}` : tx('Filtres')}>
            <svg viewBox="0 0 24 24" style={{ width: 14, height: 14, stroke: 'currentColor', fill: 'none', strokeWidth: 2 }} aria-hidden="true"><path d="M4 5h16l-6 8v6l-4-2v-4z" /></svg>
            {tx('Filtres')}
            {nf > 0 && <i>{nf}</i>}
          </button>
          {VALUE_FILTERS.map(f => (
            <button key={f.id} type="button" className={`pill ${vv.view.show === f.id ? 'on' : ''}`} aria-pressed={vv.view.show === f.id}
              onClick={() => vv.setView({ show: f.id })}>
              {f.label} <small>{vv.counts[f.id] ?? 0}</small>
            </button>
          ))}
        </div>
        <div className="sline">
          <span>{tx('{n} cartes · {m} ex.', { n: vv.rows.length.toLocaleString(locale()), m: sel.copies.toLocaleString(locale()) })}</span>
          <select value={vv.view.sort} onChange={(e) => vv.setView({ sort: e.target.value })} aria-label={tx('Trier')}>
            {VALUE_SORTS.map(s => <option key={s.id} value={s.id}>{tx('Tri :')} {s.label}</option>)}
          </select>
        </div>
        <div className="g2" data-help="value.tile">
          {shown.map(r => <ValueTile key={r.key} row={r} compact name={nameOf(r)} onOpen={openList} />)}
          {vv.rows.length === 0 && <p className="col-span-full py-10 text-center text-rift-500">{tx('Aucune carte ne correspond')}</p>}
        </div>
        {limit < vv.rows.length && (
          <button type="button" onClick={() => setLimit(n => n + STEP)} className="btn-secondary mx-4 mb-4 w-auto text-sm">
            {tx('Afficher plus (')}{vv.rows.length - limit} {tx('restantes)')}
          </button>
        )}
      </div>
      <div className="selbar" data-help="value.selection">
        <span className="hexn">{sel.copies.toLocaleString(locale())}</span>
        <p>{tx('Valeur de la sélection')}<b>{eur0(sel.value)}</b></p>
        <span className="grow" />
        <p style={{ textAlign: 'right' }}>{tx('Part')}<b>{Math.round(sel.share * 100)} %</b></p>
      </div>
      <ValueFilterSheet open={sheetOpen} onClose={() => setSheetOpen(false)} view={vv.view} setView={vv.setView}
        counts={vv.counts} sets={sets} resultCount={vv.rows.length} />
      <Sheet open={chartOpen} onClose={() => setChartOpen(false)} title={tx('Évolution de la valeur')}>
        <ValueChart history={history} height="h-56" />
        <p className="text-[11px] text-rift-500 mt-2">{tx('Prix tendance Cardmarket, sans distinction FR/EN ; les foils utilisent le prix foil. Un point par jour de mise à jour.')}</p>
      </Sheet>
      <Sheet open={mvOpen} onClose={() => setMvOpen(false)} title={tx('Mouvements')}>
        <MovementsPanel scannedCards={scannedCards} wishItems={wishItems} onOpen={(id) => onOpen(id)} />
      </Sheet>
    </>
  );
}
