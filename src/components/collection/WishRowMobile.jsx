import { WishDeckNames } from './DeckWishFilter.jsx';
import React from 'react';
import { domainIcon, rarityIcon } from '../../lib/symbols.js';
import { setImage } from '../../lib/setImages.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { euro, cardHistory, priceRef } from '../../lib/prices.js';
import { displayName, displayLanguage } from '../../lib/cardLocale.js';
import WishGauge from './WishGauge.jsx';
import WishPips from './WishPips.jsx';
import { WishSpark, WishAlertPill } from './WishRow.jsx';
import { t } from '../../lib/i18n.js';

const Stars = ({ p }) => (
  <span className="stars" title={t('souhaits.priorite')}>{'★'.repeat(p)}<s aria-hidden="true">{'★'.repeat(3 - p)}</s></span>
);

/**
 * One wish line of the phone « Grand livre » (maquette .swl > .lrm): thumbnail
 * with the owned/wanted hex badge, full name, set · number + rarity + priority,
 * price · 30 j sparkline · 7-day change · pips, and the alert gauge (compact).
 * Swiping the row left reveals ＋ Obtenue / ♥ Retirer (useSwipeReveal);
 * tapping the row opens the zoom on the ♥ Souhait tab.
 */
const WishRowMobile = React.memo(function WishRowMobile({ row, deckNames, prices, open, swipe, onOpen, onGot, onRemove, onMaxPrice, first }) {
  const d = row.cardData;
  const name = displayName(d, displayLanguage());
  const domains = (d.domains?.length ? d.domains : (d.domain ? [d.domain] : [])).filter(Boolean);
  const pk = setImage(d.set);
  const rar = rarityIcon(d.rarity);
  const hist = prices ? cardHistory(prices, row.cardId, priceRef(), false, 30) : [];
  return (
    <div className="swl">
      <div className="acts">
        <button type="button" className="g" tabIndex={open ? 0 : -1} onClick={() => onGot(row)}
          aria-label={t('collection.recue_ajouter_a_ma_collection', { nom: name })}>✓<small>{t('collection.recue')}</small></button>
        <button type="button" className="w" tabIndex={open ? 0 : -1} onClick={() => onRemove(row)}
          aria-label={t('collection.retirer_des_souhaits_2', { nom: name })}>♥<small>{t('collection.retirer')}</small></button>
      </div>
      <button type="button" className={`lrm${row.done ? ' done' : ''}${row.hit ? ' hit' : ''}`} {...swipe.rowProps(row.cardId)}
        style={{ transform: open ? 'translateX(-124px)' : undefined }}
        onClick={() => { if (open) { swipe.close(); return; } if (!swipe.suppressClick()) onOpen(row.cardId); }}
        aria-label={[t('collection.regler_le_souhait', { nom: name }), ...(deckNames || [])].join(' · ')}>
        <span className="c">
          <img loading="lazy" src={thumbSrc(row.cardId)} onError={e => handleImageError(e, row.cardId)} alt="" />
          <span className={`q${row.done ? ' ok' : ''}`} aria-hidden="true">{row.owned}/{row.want}</span>
        </span>
        <span style={{ minWidth: 0 }}>
          <h4>{name} {domains.map(dm => domainIcon(dm) ? <img key={dm} src={domainIcon(dm)} alt="" /> : null)}</h4>
          <span className="sub">
            {pk ? <img className="pk" src={pk} alt="" loading="lazy" /> : null}
            {d.set} · {String(d.collectorNumber ?? d.code ?? '').split('/')[0]}
            {rar ? <img className="ico" src={rar} alt="" title={d.rarity} /> : null}
            <Stars p={row.priority} />
          {row.savings != null && <span className="rm-saving">{t('collection.sous_ton_prix_cible', { prix: euro(row.savings) })}</span>}
            <WishAlertPill row={row} />
          </span>
          <span className="pr">
            <b>{row.unit != null ? euro(row.unit) : '—'}</b>
            <WishSpark points={hist} width={64} height={20} />
            {row.ch7 != null
              ? <span className={`chg ${row.ch7 > 0 ? 'up' : 'dn'}`}>{row.ch7 > 0 ? '▲' : '▼'} {Math.abs(row.ch7).toFixed(1).replace('.', ',')} %</span>
              : null}
            <span className={`own${row.done ? ' ok' : ''}`}>
              {row.done ? `✓ ${t('collection.obtenue')}` : <WishPips owned={row.owned} want={row.want} />}
            </span>
          </span>
          {!row.done && (
            <span style={{ display: 'block' }}>
              <WishGauge unit={row.unit} maxPrice={row.maxPrice} compact showInput name={name} onChange={v => onMaxPrice?.(row.cardId, v)} />
            </span>
          )}
        </span>
      </button>
      {!open && <WishDeckNames names={deckNames} />}
    </div>
  );
});

export default WishRowMobile;
