import { WishDeckNames } from './DeckWishFilter.jsx';
import React from 'react';
import { domainIcon, rarityIcon } from '../../lib/symbols.js';
import { setImage } from '../../lib/setImages.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { euro, cardHistory, priceRef } from '../../lib/prices.js';
import { displayName, displayLanguage } from '../../lib/cardLocale.js';
import { DOMAIN_COLORS } from '../../data/sampleCards.js';
import WishGauge from './WishGauge.jsx';
import WishPips from './WishPips.jsx';
import { rowAlert } from '../../lib/wishAlerts.js';
import { t } from '../../lib/i18n.js';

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

const pill = (color) => ({ border: `1px solid ${color}`, color, borderRadius: 999, padding: '0 7px', fontSize: 12, fontWeight: 700, lineHeight: '15px', whiteSpace: 'nowrap' });

/** « Prix atteint » / « En baisse » on a wish line. */
export function WishAlertPill({ row }) {
  const { hit, drop } = rowAlert(row);
  if (hit) return <span style={pill('var(--ok)')}>{t('collection.prix_atteint')}</span>;
  return drop ? <span style={pill('var(--g4)')}>{t('collection.en_baisse')}</span> : null;
}

const Stars = ({ p }) => (
  <span className="stars" title={t('souhaits.priorite')}>{'★'.repeat(p)}<s aria-hidden="true">{'★'.repeat(3 - p)}</s></span>
);

/**
 * One line of the PC « Grand livre » (maquette .lrow): art, full name + set ·
 * number + rarity + priority, stepper + pips, price · 30 j sparkline · 7-day
 * change, editable alert gauge, and the ＋ / ♥ hexagon buttons.
 * React.memo: re-rendered only when its wish, its ownership or its price change.
 */
const WishRow = React.memo(function WishRow({ row, deckNames, index, prices, first, onOpen, onForge, onRemove, onWanted, onMaxPrice, onReceived }) {
  const d = row.cardData;
  // L'illustration vient de la carte réellement affichée (d.id), pas de la clé du souhait
  const artId = d.id || row.cardId;
  const name = displayName(d, displayLanguage());
  const domains = (d.domains?.length ? d.domains : (d.domain ? [d.domain] : [])).filter(Boolean);
  const dc = (DOMAIN_COLORS[domains[0] || 'colorless'] || DOMAIN_COLORS.colorless).hex;
  const hist = prices ? cardHistory(prices, row.cardId, priceRef(), false, 30) : [];
  const pk = setImage(d.set);
  const rar = rarityIcon(d.rarity);
  return (
    <div className={`lrow${row.done ? ' done' : ''}${row.hit ? ' hit' : ''}`} style={{ '--dc': dc }} data-idx={index} tabIndex={-1}>
      <button type="button" className="art" onClick={() => onOpen(row.cardId)} aria-label={t('collection.voir_en_grand', { nom: name })}>
        <img loading="lazy" src={thumbSrc(artId)} onError={e => handleImageError(e, artId)} alt="" />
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
          <WishAlertPill row={row} />
        </div>
        <WishDeckNames names={deckNames} />
          {row.savings != null && <span className="rm-saving">{t('collection.sous_ton_prix_cible', { prix: euro(row.savings) })}</span>}
      </div>
      <div className="own">
        <div className="stp">
          <button type="button" onClick={() => onWanted(row.cardId, Math.max(1, row.want - 1))} aria-label={t('collection.un_de_moins')}>−</button>
          <span>{row.want}</span>
          <button type="button" onClick={() => onWanted(row.cardId, row.want + 1)} aria-label={t('collection.un_de_plus')}>＋</button>
        </div>
        <small className={row.done ? 'ok' : ''}>
          {row.done ? `✓ ${t('collection.obtenue')}` : <><WishPips owned={row.owned} want={row.want} /> {row.owned}/{row.want}</>}
        </small>
      </div>
      <div className="pricec">
        <b>{row.unit != null ? euro(row.unit) : '—'}</b>
        <WishSpark points={hist} />
        {row.ch7 != null
          ? <span className={`chg ${row.ch7 > 0 ? 'up' : 'dn'}`}>{row.ch7 > 0 ? '▲' : '▼'} {Math.abs(row.ch7).toFixed(1).replace('.', ',')} % · 7 j</span>
          : <span className="chg">—</span>}
      </div>
      <div>
        {row.done
          ? <small style={{ color: 'var(--r5)' }}>—</small>
          : <WishGauge unit={row.unit} maxPrice={row.maxPrice} onChange={v => onMaxPrice(row.cardId, v)} name={name} />}
      </div>
      <div className="ac">
        <button type="button" onClick={() => onForge(row.cardId)} title={t('collection.j_en_ai_obtenu_une')} aria-label={t('collection.j_en_ai_obtenu_une_2', { nom: name })}>＋</button>
        {onReceived && row.missing > 0 && (
          <button type="button" className="wrecv" onClick={() => onReceived(row)} title={t('collection.recue_ajouter_a_ma_collection_2')} aria-label={t('collection.recue_ajouter_a_ma_collection', { nom: name })}>✓</button>
        )}
        <button type="button" className="w" onClick={() => onRemove(row)} title={t('collection.retirer_des_souhaits')} aria-label={t('collection.retirer_des_souhaits_2', { nom: name })}>♥</button>
      </div>
    </div>
  );
});

export default WishRow;
