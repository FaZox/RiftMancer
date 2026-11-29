import React, { useMemo } from 'react';

import { euro, pct, valueHistory } from '../../lib/prices.js';
import { locale, tx } from '../../lib/i18n.js';
import MovementsPanel from '../common/MovementsPanel.jsx';

const euro0 = new Intl.NumberFormat(locale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const eur0 = (v) => (v == null ? '—' : euro0.format(v));
const sgn0 = (v) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;

/**
 * Mini courbe en aire dorée (3 mois), comme areaSvg des maquettes : grille en
 * pointillés, aire dégradée or, ligne #e8c973. `height` en px.
 */
export function MiniArea({ points, height = 52, className = '' }) {
  const vs = (points || []).filter(p => p?.v != null).slice(-92).map(p => p.v);
  if (vs.length < 2) return <div className={className} style={{ height }} aria-hidden="true" />;
  const h = height, W = 1000;
  const mn = Math.min(...vs) * 0.97; const mx = Math.max(...vs) * 1.02;
  const xy = vs.map((v, k) => [(k / (vs.length - 1) * W).toFixed(1), (h - (v - mn) / (mx - mn || 1) * (h - 10)).toFixed(1)]);
  const line = xy.map(p => p.join(',')).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${h}`} preserveAspectRatio="none" className={className} style={{ width: '100%', height, display: 'block' }} aria-hidden="true">
      <defs>
        <linearGradient id="vla" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e8c973" stopOpacity=".35" />
          <stop offset="1" stopColor="#e8c973" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[.25, .5, .75].map(f => <line key={f} x1="0" x2={W} y1={h * f} y2={h * f} stroke="#2a3a5577" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />)}
      <polygon points={`0,${h} ${line} ${W},${h}`} fill="url(#vla)" />
      <polyline points={line} fill="none" stroke="#e8c973" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/**
 * Bandeau du haut de la « Vitrine des cotes » (PC) : 4 KPI (Valeur, 7 jours,
 * Plus-value, Prix du) + mini-courbe 3 mois cliquable, puis le bandeau fin
 * « Mouvements » repliable quand il y a des lignes.
 */
export default function ValueHeader({ data, prices, history, mv, mvOpen, onToggleMv, onChart, scannedCards, wishItems, onOpen }) {
  const week = data.week;
  const gain = data.paidCopies ? data.paidValue - data.paid : null;
  const mvCount = mv ? mv.up.length + mv.down.length + mv.wish.length : 0;
  const priceDate = useMemo(() => new Date(prices.priceDate || prices.updatedAt).toLocaleDateString(locale()), [prices]);
  return (
    <>
      <div className="kst">
        <div className="kpi" data-help="value.total"
          title={`${data.total.priced} ${tx('exemplaire(s) avec un prix')}${data.total.unpriced ? ` · ${data.total.unpriced} ${tx('sans prix')}` : ''}${data.total.estimated ? ` · ${tx('dont {estimated} au prix estimé (≈)', { estimated: data.total.estimated })}` : ''}`}>
          <small>{tx('Valeur')}</small><b>{euro(data.total.value)}</b>
        </div>
        <div className="kpi">
          <small>{tx('7 jours')}</small>
          <b className={week ? (week.diff >= 0 ? 'up' : 'dn') : ''}>{week ? sgn0(week.diff) : '—'}</b>
        </div>
        <div className="kpi">
          <small>{tx('Plus-value')}</small>
          <b className={gain == null ? '' : gain >= 0 ? 'up' : 'dn'}>{gain == null ? '—' : sgn0(gain)}</b>
        </div>
        <div className="kpi"><small>{tx('Prix du')}</small><b className="date">{priceDate}</b></div>
        <button type="button" className="minichart" onClick={onChart} data-help="value.chart"
          title={tx('Voir la grande courbe')} aria-label={tx('Évolution de la valeur — grande courbe')}>
          <MiniArea points={valueHistory(history)} height={52} />
        </button>
      </div>
      {mvCount > 0 && (
        <>
          <button type="button" className="mvband" onClick={onToggleMv} aria-expanded={mvOpen}>
            {mvOpen ? '▾' : '▸'}
            <span className="up">▲ {mv.up.length}</span>
            <span className="dn">▼ {mv.down.length}</span>
            {mv.wish.length > 0 && <span className="wish">◆ {mv.wish.length}</span>}
            <span>{tx('mouvements cette semaine')}</span>
          </button>
          {mvOpen && <div className="mvexp"><MovementsPanel scannedCards={scannedCards} wishItems={wishItems} onOpen={onOpen} /></div>}
        </>
      )}
    </>
  );
}

export { sgn0, eur0, pct };
