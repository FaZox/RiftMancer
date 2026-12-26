import React from 'react';

import useTilt from '../common/useTilt.js';

import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';

import { euro } from '../../lib/prices.js';

import { t } from '../../lib/i18n.js';

const SPECIAL = new Set(['showcase', 'epic']);

/** « +4,3 % » with one decimal, as on the mockup. */
const pct1 = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')} %`;
/** « +1,20 € » / « −0,80 € » of the plus-value. */
const sgnE = (v) => `${v >= 0 ? '+' : '−'}${euro(Math.abs(v))}`;

/**
 * One tile of the « Vitrine des cotes » (PC and phone): the card in colour with
 * the quantity hexagon (×n), the 7-day arrow when |ch| ≥ 2 %, the price tag on
 * the bottom edge (« ≈ » when estimated, « sans prix » when unknown), the foil
 * mark; below, the total value and the plus-value when a purchase price exists.
 * `compact` = phone variant (class « row » instead of « pr »).
 */
export default function ValueTile({ row, name, onOpen, compact = false }) {
  const tilt = useTilt(7);
  const c = row.cardData;
  const holo = row.foil || SPECIAL.has(c.rarity);
  const arrow = row.ch != null && Math.abs(row.ch) >= 2;
  const line = compact ? 'row' : 'pr';
  return (
    <div className="vt">
      <div {...tilt} className={holo ? 'rf-holo rf-holo-on' : 'rf-holo'}>
        <button type="button" onClick={() => onOpen?.(c.id)} aria-label={name} title={name} className="block w-full text-left">
          <img src={thumbSrc(c.id)} alt="" loading="lazy" onError={(e) => handleImageError(e, c.id)} draggable={false}
            className="block w-full h-auto bg-rift-800 rounded-[7px]" />
        </button>
        <span className="hexq" aria-label={t('valeur.exemplaire_s', { n: row.n })}>×{row.n}</span>
        {arrow && <span className={`arrow ${row.ch > 0 ? 'up' : 'dn'}`}>{row.ch > 0 ? '▲' : '▼'} {pct1(row.ch)}</span>}
        {row.foil && <span className="foilt">{t('collection.foil')}</span>}
        <span className={`ptag ${row.unit == null ? 'none' : ''}`}>{row.unit == null ? t('collection.sans_prix') : `${row.estimated ? '≈ ' : ''}${euro(row.unit)}`}</span>
      </div>
      <div className={line}><span>{t('valeur.total')}{row.grade && <small className="ml-1 px-1 border border-gold-500/50 text-gold-300 text-[12px]" title={t('valeur.carte_gradee_prix_manuel')}>{row.grade}</small>}</span><b>{row.unit != null ? euro(row.v) : '—'}</b></div>
      <div className={line}>
        <span className="nm" title={name}>{name}</span>
        {row.gain != null && <span className={`gain ${row.gain >= 0 ? 'up' : 'dn'}`}>{sgnE(row.gain)}</span>}
      </div>
    </div>
  );
}
