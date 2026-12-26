import { Medallion } from '../collection/CollectionParts.jsx';
import PriceProvenance from './PriceProvenance.jsx';
import React from 'react';
import { Maximize2 } from 'lucide-react';

import { euro, pct, valueHistory } from '../../lib/prices.js';
import { t } from '../../lib/i18n.js';
import { money } from '../../lib/currency.js';
import MovementsPanel from '../common/MovementsPanel.jsx';

const eur0 = (v) => (v == null ? '—' : money(v, 0));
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
  return (
    <>
      <div className="kst">
        <Medallion green value={euro(data.total.priced === 0 && data.total.unpriced > 0 ? null : data.total.value)} label={t('nav.valeur')}
          title={`${t('valeur.exemplaire_s_avec_un_prix', { n: data.total.priced })}${data.total.unpriced ? ` · ${data.total.unpriced} ${t('collection.sans_prix')}` : ''}${data.total.estimated ? ` · ${t('valeur.dont_au_prix_estime', { estimated: data.total.estimated })}` : ''}`} />
        <Medallion value={week ? sgn0(week.diff) : '—'} label={t('collection.7_jours')} green={week?.diff > 0} bad={week?.diff < 0} />
        <Medallion value={gain == null ? '—' : sgn0(gain)} label={t('valeur.plus_value')} green={gain > 0} bad={gain < 0} />
        {data.sealed?.lines > 0 && (
          <Medallion value={eur0(data.sealed.value)} label={t('collection.scelles')} title={`${t('collection.total_avec_les_scelles')} : ${eur0(data.totalWithSealed)}`} />
        )}
        <button type="button" className="minichart" onClick={onChart}
          title={t('collection.voir_la_grande_courbe')} aria-label={t('collection.evolution_de_la_valeur_grande_courbe')}>
          <MiniArea points={valueHistory(history)} height={52} />
          <span className="mc-hint"><Maximize2 className="w-3.5 h-3.5" aria-hidden="true" /> {t('collection.voir_la_grande_courbe')}</span>
        </button>
      </div>
      <PriceProvenance prices={prices}/>
      {mvCount > 0 && (
        <>
          <button type="button" className="mvband" onClick={onToggleMv} aria-expanded={mvOpen}>
            {mvOpen ? '▾' : '▸'}
            {mv.up.length > 0 && <span className="up">▲ {mv.up.length}</span>}
            {mv.down.length > 0 && <span className="dn">▼ {mv.down.length}</span>}
            {mv.wish.length > 0 && <span className="wish">◆ {mv.wish.length}</span>}
            <span>{t('valeur.mouvements_cette_semaine')}</span>
          </button>
          {mvOpen && <div className="mvexp"><MovementsPanel scannedCards={scannedCards} wishItems={wishItems} onOpen={onOpen} /></div>}
        </>
      )}
    </>
  );
}

export { sgn0, eur0, pct };
