import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import PriceText from '../common/PriceText.jsx';
import { cardHistory, priceChange, priceRef, hasFinishPrice, euro, pct, cardmarketUrl, priceVolatile, PRICE_REF_LABEL, ESTIMATE_LABEL, priceInfo, unitPrice } from '../../lib/prices.js';
import { t } from '../../lib/i18n.js';

const Fact = ({ k, children, ok }) => (
  <div className="border border-rift-600 bg-[#0a1220aa] px-3 py-2.5">
    <small className="block text-[12px] tracking-[.14em] uppercase text-rift-500 mb-1">{k}</small>
    <b className={`text-[14px] flex items-center gap-1.5 ${ok ? 'text-state-ok' : 'text-rift-100'}`}>{children}</b>
  </div>
);

/** 30-day curve of the mock-up (.chart): gold area, last point, max / min / « aujourd'hui » labels. */
function Chart({ points, threshold = null }) {
  if (points.length < 2) {
    return <div className="h-[150px] border border-rift-600 bg-[#0a1220aa] my-2.5 mb-3.5 grid place-items-center text-[12px] text-rift-500">{t('collection.l_historique_se_remplit_jour_apres')}</div>;
  }
  const vs = points.map(p => p.v);
  const mx = Math.max(...vs, threshold ?? 0) * 1.05; const mn = Math.min(...vs, threshold ?? Infinity) * 0.95; // the alert line is inside the scale
  const y = (v) => (130 - ((v - mn) / (mx - mn || 1)) * 110).toFixed(1);
  const path = points.map((p, k) => `${((k / (points.length - 1)) * 400).toFixed(1)},${y(p.v)}`).join(' L');
  return (
    <div className="relative h-[150px] border border-rift-600 bg-[#0a1220aa] my-2.5 mb-3.5" role="img" aria-label={t('collection.courbe_de_prix_sur_30_jours')}>
      <svg viewBox="0 0 400 150" preserveAspectRatio="none" className="w-full h-full">
        <defs><linearGradient id="rfZg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#e8c973" stopOpacity=".35" /><stop offset="1" stopColor="#e8c973" stopOpacity="0" /></linearGradient></defs>
        <path d={`M${path} L400,150 L0,150Z`} fill="url(#rfZg)" />
        <path d={`M${path}`} fill="none" stroke="#e8c973" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <circle cx="400" cy={y(vs.at(-1))} r="4" fill="#e8c973" />
        {threshold != null && (
          <>
            <rect x="0" y={y(threshold)} width="400" height={150 - Number(y(threshold))} fill="#7fd6a414" />
            <line x1="0" x2="400" y1={y(threshold)} y2={y(threshold)} stroke="#7fd6a4" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
            <text x="8" y={Number(y(threshold)) - 6} fill="#7fd6a4" fontSize="11">{t('collection.ton_alerte', { montant: euro(threshold) })}</text>
          </>
        )}
      </svg>
      <span className="absolute left-2 top-1.5 text-[12px] text-rift-500">{euro(mx)}</span>
      <span className="absolute left-2 bottom-1.5 text-[12px] text-rift-500">{euro(mn)}</span>
      <span className="absolute right-2 bottom-1.5 text-[12px] text-rift-500">{t('meta.aujourd_hui')}</span>
    </div>
  );
}

/** « Prix » tab, like the mock-up: big price + 30-day trend, curve, Foil / Mon achat / Plus-value, actions. */
export default function ReliquaryPrice({ prices, cardId, cardData, paidAvg, hasOwned, onEditPaid, threshold = null }) {
  const hasNormal = hasFinishPrice(prices, cardId, false);
  const hasFoil = hasFinishPrice(prices, cardId, true);
  const [foilPick, setFoil] = useState(false);
  if (!prices) return <p className="text-sm text-rift-400">{t('collection.prix_disponibles_dans_l_app_pc')}</p>;
  const foil = hasNormal ? (hasFoil && foilPick) : hasFoil;
  const ref = priceRef();
  const info = priceInfo(prices, cardId, foil);
  const price = info.value;
  const foilPrice = hasFoil ? unitPrice(prices, cardId, true) : null;
  const ch = priceChange(prices, cardId, 30, ref, foil);
  const pts = cardHistory(prices, cardId, ref, foil, 30);
  const gain = paidAvg != null && price != null ? price - paidAvg : null;
  const promoInfo = prices?.promo?.[cardId] ? priceInfo(prices, cardId, false, ref, true) : null;
  return (
    <div>
      <div className="flex items-end gap-[18px] mb-2 flex-wrap">
        <PriceText value={price} estimated={info.estimated} className="font-display text-[40px] font-bold text-rift-100 leading-none" />
        {ch != null && <span className={`font-bold ${ch >= 0 ? 'text-state-ok' : 'text-state-bad'}`}>{ch >= 0 ? '▲' : '▼'} {pct(ch)} · 30 {t('collection.j')}</span>}
        <small className="text-[12px] text-rift-500">Cardmarket · {PRICE_REF_LABEL[ref]}{foil ? ', foil' : `, ${t('collection.non_foil')}`}</small>
        {hasNormal && hasFoil && (
          <div className="ml-auto flex border border-rift-600" role="group" aria-label={t('collection.finition_de_la_courbe')}>
            {[[false, t('collection.normal')], [true, t('cartes.foil')]].map(([f, l]) => (
              <button key={l} type="button" aria-pressed={foil === f} onClick={() => setFoil(f)} className={`px-2.5 py-[3px] text-[12px] font-bold ${foil === f ? 'bg-gold-500/20 text-gold-400' : 'text-rift-400'}`}>{l}</button>
            ))}
          </div>
        )}
      </div>
      {info.estimated && <p className="text-[13px] text-state-warn mb-1">{ESTIMATE_LABEL[info.estimated]} {t('collection.pas_de_prix_non_foil_sur')}</p>}
      {promoInfo?.value != null && <p className="text-[13px] text-rift-300">{t('collection.promo')} <PriceText value={promoInfo.value} estimated={promoInfo.estimated} className="font-semibold text-gold-400" /></p>}
      {priceVolatile(prices, cardId) && <p className="text-xs text-state-warn">{t('collection.prix_instable_la_tendance')}{euro(prices.cards[cardId][0])}{t('collection.s_ecarte_de_plus_de_30')}{euro(prices.cards[cardId][3])}{t('collection.carte_peu_echangee')}</p>}
      <Chart points={pts} threshold={threshold} />
      <div className="grid grid-cols-3 gap-2.5">
        <Fact k={t('cartes.foil')}>{foilPrice != null ? euro(foilPrice) : '—'}</Fact>
        <Fact k={t('collection.mon_achat')}>{paidAvg != null ? euro(paidAvg) : '—'}</Fact>
        <Fact k={t('valeur.plus_value')} ok={gain != null}>{gain != null ? `${gain >= 0 ? '+' : '−'}${euro(Math.abs(gain))}` : '—'}</Fact>
      </div>
      <div className="flex gap-2 mt-3 flex-wrap">
        <a href={cardmarketUrl(cardData)} target="_blank" rel="noreferrer" className="h-[38px] px-4 inline-flex items-center gap-1.5 border border-rift-600 text-rift-300 font-bold text-[12.5px] hex-cut-sm hover:border-gold-500/60">{t('collection.voir_sur_cardmarket')} <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" /></a>
        {prices.links?.[cardId]?.[1] && <a href={cardmarketUrl(cardData, { promo: true })} target="_blank" rel="noreferrer" className="h-[38px] px-4 inline-flex items-center gap-1.5 border border-rift-600 text-rift-300 font-bold text-[12.5px] hex-cut-sm hover:border-gold-500/60">{t('collection.voir_la_promo_sur_cardmarket')} <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" /></a>}
        {hasOwned && <button type="button" onClick={onEditPaid} className="h-[38px] px-4 border border-rift-600 text-rift-300 font-bold text-[12.5px] hex-cut-sm hover:border-gold-500/60">{t('collection.modifier_mon_prix_paye')}</button>}
      </div>
    </div>
  );
}
