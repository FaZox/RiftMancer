import React from 'react';
import { domainIcon, rarityIcon } from '../../lib/symbols.js';
import { setImage } from '../../lib/setImages.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { euro, cardHistory, priceRef } from '../../lib/prices.js';
import { displayName, displayLanguage } from '../../lib/cardLocale.js';
import { DOMAIN_COLORS } from '../../data/sampleCards.js';
import WishGauge from './WishGauge.jsx';
import WishPips from './WishPips.jsx';
import { tx } from '../../lib/i18n.js';

/** 30-day sparkline, 120 × 26: green when the price fell, red when it rose. */
export function WishSpark({ points, width = 120, height = 26 }) {
  if (!points || points.length < 2) return null;
  const vs = points.map(p => p.v);
  const mn = Math.min(...vs); const mx = Math.max(...vs);
  const r = mx - mn || 1;
  const pts = vs.map((v, k) => `${(k / (vs.length - 1) * width).toFixed(1)},${(height - 2 - ((v - mn) / r) * (height - 4)).toFixed(1)}`).join(' ');
  const col = vs[vs.length - 1] <= vs[0] ? '#7fd6a4' : '#ff9a90';
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={col} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const Stars = ({ p }) => (
  <span className="stars" title={tx('Priorité')}>{'★'.repeat(p)}<s aria-hidden="true">{'★'.repeat(3 - p)}</s></span>
);

/**
 * One line of the PC « Grand livre » (maquette .lrow): art, full name + set ·
 * number + rarity + priority, stepper + pips, price · 30 j sparkline · 7-day
 * change, editable alert gauge, and the ＋ / ♥ hexagon buttons.
 * React.memo: re-rendered only when its wish, its ownership or its price change.
 */
const WishRow = React.memo(function WishRow({ row, index, prices, first, onOpen, onForge, onRemove, onWanted, onMaxPrice }) {
  const d = row.cardData;
  const name = displayName(d, displayLanguage());
  const domains = (d.domains?.length ? d.domains : (d.domain ? [d.domain] : [])).filter(Boolean);
  const dc = (DOMAIN_COLORS[domains[0] || 'colorless'] || DOMAIN_COLORS.colorless).hex;
  const hist = prices ? cardHistory(prices, row.cardId, priceRef(), false, 30) : [];
  const pk = setImage(d.set);
  const rar = rarityIcon(d.rarity);
  const landscape = d.type === 'battlefield';
  return (
    <div className={`lrow${row.done ? ' done' : ''}${row.hit ? ' hit' : ''}`} style={{ '--dc': dc }} data-idx={index} tabIndex={-1}>
      <button type="button" className="art" onClick={() => onOpen(row.cardId)} aria-label={tx('Voir {nom} en grand', { nom: name })}>
        <img loading="lazy" src={thumbSrc(row.cardId)} onError={e => handleImageError(e, row.cardId)} alt="" className={landscape ? 'full' : ''} />
      </button>
      <div className="mid">
        <h4>
          <button type="button" onClick={() => onOpen(row.cardId)}>{name}</button>
          {domains.map(dm => domainIcon(dm) ? <img key={dm} className="ico" src={domainIcon(dm)} alt="" title={dm} /> : null)}
        </h4>
        <div className="tl">
          {pk ? <img className="pk" src={pk} alt="" loading="lazy" /> : null}
          <span>{d.setName || d.set} · {String(d.collectorNumber ?? d.code ?? '').split('/')[0]}</span>
          {rar ? <img className="ico" src={rar} alt="" title={d.rarity} /> : null}
          <Stars p={row.priority} />
        </div>
      </div>
      <div className="own" data-help={first ? 'wish.wanted' : undefined}>
        <div className="stp">
          <button type="button" onClick={() => onWanted(row.cardId, Math.max(1, row.want - 1))} aria-label={tx('Un de moins')}>−</button>
          <span>{row.want}</span>
          <button type="button" onClick={() => onWanted(row.cardId, row.want + 1)} aria-label={tx('Un de plus')}>＋</button>
        </div>
        <small className={row.done ? 'ok' : ''}>
          {row.done ? `✓ ${tx('obtenue')}` : <><WishPips owned={row.owned} want={row.want} /> {row.owned}/{row.want}</>}
        </small>
      </div>
      <div className="pricec">
        <b>{row.unit != null ? euro(row.unit) : '—'}</b>
        <WishSpark points={hist} />
        {row.ch7 != null
          ? <span className={`chg ${row.ch7 > 0 ? 'up' : 'dn'}`}>{row.ch7 > 0 ? '▲' : '▼'} {Math.abs(row.ch7).toFixed(1).replace('.', ',')} % · 7 j</span>
          : <span className="chg">—</span>}
      </div>
      <div data-help={first && !row.done ? 'wish.alert' : undefined}>
        {row.done
          ? <small style={{ color: 'var(--r5)' }}>—</small>
          : <WishGauge unit={row.unit} maxPrice={row.maxPrice} onChange={v => onMaxPrice(row.cardId, v)} name={name} />}
      </div>
      <div className="ac" data-help={first ? 'wish.row' : undefined}>
        <button type="button" onClick={() => onForge(row.cardId)} title={tx('J’en ai obtenu une')} aria-label={tx('J’en ai obtenu une : {nom}', { nom: name })}>＋</button>
        <button type="button" className="w" onClick={() => onRemove(row)} title={tx('Retirer des souhaits')} aria-label={tx('Retirer {nom} des souhaits', { nom: name })}>♥</button>
      </div>
    </div>
  );
});

export default WishRow;
