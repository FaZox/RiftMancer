import PlusValueTable from '../value/PlusValueTable.jsx';
import PriceProvenance from '../value/PriceProvenance.jsx';
// « Valeur · Vitrine des cotes » (téléphone) — maquette maquettes/parties/mobile.html (V1 / V2) :
// carte de valeur + courbe 3 mois, chiffres et puces qui défilent, grille de 2 avec les prix,
// sélection collée au-dessus de la barre d'onglets, feuille de filtres du bas.
import React, { useCallback, useMemo, useState } from 'react';
import { RefreshCw, SearchX } from 'lucide-react';
import { estimateText, priceEstimate, pct, refreshPrices, valueHistory, priceRef } from '../../lib/prices.js';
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
import { valueChange } from '../../lib/collectionStats.js';
import { t, locale } from '../../lib/i18n.js';
import EmptyState from '../common/EmptyState.jsx';

const WINDOW = 30; // rows each side of the opened one kept for the carousel
const STEP = 96; // tiles drawn first, then more

// ─── Value (Cardmarket trend prices) ─────────────────────────────────────
/** Collection value over 1, 3, 6 months or all of it (PriceChart). */
export function ValueChart({ history, height = 'h-28' }) {
  return (
    <PriceChart points={valueHistory(history)} height={height} label={t('collection.valeur_de_la_collection')} showChange={false}
      empty={t('collection.l_historique_se_remplit_jour_apres_2')} />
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
      if (!ok && !isDesktop) await inform({ title: t('collection.prix_non_mis_a_jour'), message: t('collection.impossible_de_telecharger_les_prix') });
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
            ? t('collection.telechargement_des_prix_cardmarket')
            : t('collection.les_prix_viennent_de_l_app')}
          {isNative && (
            <button onClick={refresh} disabled={busy} className="btn-ghost text-xs py-1.5 px-3 mt-3 mx-auto">
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> {t('collection.telecharger_les_prix')}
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
  const m30 = valueChange(pts, 30);
  const pricedCards = new Set(data.all.filter(r => r.unit != null).map(r => r.cardData.id)).size;
  const mvCount = mv ? mv.up.length + mv.down.length + mv.wish.length : 0;
  const nf = vv.view.sets.length + vv.view.rarities.length;
  const shown = vv.rows.slice(0, limit);

  return (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="vtop">
          <small>{t('collection.valeur_de_ta_collection')}</small>
          <b>{eur0(data.total.priced === 0 && data.total.unpriced > 0 ? null : data.total.value)}</b>
          <span className={`ch ${week ? (week.diff >= 0 ? 'up' : 'dn') : ''}`}>
            {week ? `${sgn0(week.diff)} · ${pct(week.pct)} ${t('collection.sur_7_j')}` : '—'}
          </span>
          <button type="button" className="minichart" onClick={() => setChartOpen(true)}
            aria-label={t('collection.evolution_de_la_valeur_grande_courbe')} title={t('collection.voir_la_grande_courbe')}>
            <MiniArea points={pts} height={56} />
          </button>
        </div>
        {/* mêmes médaillons que l'accueil de la Collection ; la date des prix est écrite juste dessous */}
        <div className={`medals4${data.sealed?.lines > 0 ? '' : ' three'}`}>
          <div className={`medal4 ${gain == null ? '' : gain >= 0 ? 'ok' : 'bad'}`}><div><b>{gain == null ? '—' : sgn0(gain)}</b><small>{t('valeur.plus_value')}</small></div></div>
          <div className={`medal4 ${m30 == null ? '' : m30 >= 0 ? 'ok' : 'bad'}`}><div><b>{m30 == null ? '—' : sgn0(m30)}</b><small>{t('collection.30_jours')}</small></div></div>
          {data.sealed?.lines > 0 && <div className="medal4" title={`${t('collection.total_avec_les_scelles')} : ${eur0(data.totalWithSealed)}`}><div><b>{eur0(data.sealed.value)}</b><small>{t('collection.scelles')}</small></div></div>}
          <div className="medal4"><div><b>{pricedCards.toLocaleString(locale())}</b><small>{t('collection.cartes_cotees')}</small></div></div>
        </div>
        <PriceProvenance prices={prices}/>
        <PlusValueTable data={data} />
        <div className="crow">
          {mvCount > 0 && (
            <button type="button" className="pill" onClick={() => setMvOpen(true)}>
              ▲▼ {t('collection.mouvements')} <small>{mvCount}</small>
            </button>
          )}
          <button type="button" className="fbt" onClick={() => setSheetOpen(true)}
            aria-label={nf ? `${t('collection.filtres')}, ${nf}` : t('collection.filtres')}>
            <svg viewBox="0 0 24 24" style={{ width: 14, height: 14, stroke: 'currentColor', fill: 'none', strokeWidth: 2 }} aria-hidden="true"><path d="M4 5h16l-6 8v6l-4-2v-4z" /></svg>
            {t('collection.filtres')}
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
          <span>{t('collection.cartes_ex', { n: vv.rows.length.toLocaleString(locale()), m: sel.copies.toLocaleString(locale()) })}</span>
          <select value={vv.view.sort} onChange={(e) => vv.setView({ sort: e.target.value })} aria-label={t('collection.trier')}>
            {VALUE_SORTS.map(s => <option key={s.id} value={s.id}>{t('collection.tri')} {s.label}</option>)}
          </select>
        </div>
        <div className="g2">
          {shown.map(r => <ValueTile key={r.key} row={r} compact name={nameOf(r)} onOpen={openList} />)}
          {vv.rows.length === 0 && <EmptyState icon={SearchX} title={t('collection.aucune_carte_ne_correspond')} />}
        </div>
        {limit < vv.rows.length && (
          <button type="button" onClick={() => setLimit(n => n + STEP)} className="btn-secondary mx-4 mb-4 w-auto text-sm">
            {t('collection.afficher_plus_2')}{vv.rows.length - limit} {t('collection.restantes')}
          </button>
        )}
      </div>
      <div className="selbar">
        <span className="hexn">{sel.copies.toLocaleString(locale())}</span>
        <p>{t('collection.valeur_de_la_selection')}<b>{estimateText(priceEstimate(vv.rows, r => r.unit, r => r.n))}</b></p>
        <span className="grow" />
        <p style={{ textAlign: 'right' }}>{t('collection.part')}<b>{Math.round(sel.share * 100)} %</b></p>
      </div>
      <ValueFilterSheet open={sheetOpen} onClose={() => setSheetOpen(false)} view={vv.view} setView={vv.setView}
        counts={vv.counts} sets={sets} resultCount={vv.rows.length} />
      <Sheet open={chartOpen} onClose={() => setChartOpen(false)} title={t('collection.evolution_de_la_valeur')}>
        <ValueChart history={history} height="h-56" />
        <p className="text-[12px] text-rift-500 mt-2">{t('collection.prix_tendance_cardmarket_sans')}</p>
      </Sheet>
      <Sheet open={mvOpen} onClose={() => setMvOpen(false)} title={t('collection.mouvements')}>
        <MovementsPanel scannedCards={scannedCards} wishItems={wishItems} onOpen={(id) => onOpen(id)} />
      </Sheet>
    </>
  );
}
