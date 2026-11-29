import React from 'react';

import useTilt from '../common/useTilt.js';

import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';

import { euro } from '../../lib/prices.js';

import { tx } from '../../lib/i18n.js';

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
  const landscape = c.type === 'battlefield';
  const arrow = row.ch != null && Math.abs(row.ch) >= 2;
  const line = compact ? 'row' : 'pr';
  return (
    <div className="vt">
      <div {...tilt} className={holo ? 'rf-holo rf-holo-on' : 'rf-holo'}>
        <button type="button" onClick={() => onOpen?.(c.id)} aria-label={name} title={name} className="block w-full text-left">
          {landscape ? (
            <span className="relative block w-full overflow-hidden bg-rift-800 rounded-[7px]" style={{ aspectRatio: '7 / 5' }}>
              <img src={thumbSrc(c.id)} alt="" loading="lazy" onError={(e) => handleImageError(e, c.id)} draggable={false}
                className="absolute top-1/2 left-1/2 max-w-none object-cover" style={{ width: '71.43%', height: '140%', transform: 'translate(-50%,-50%) rotate(90deg)' }} />
            </span>
          ) : (
            <img src={thumbSrc(c.id)} alt="" loading="lazy" onError={(e) => handleImageError(e, c.id)} draggable={false}
              className="block w-full h-auto bg-rift-800 rounded-[7px]" />
          )}
        </button>
        <span className="hexq" aria-label={tx('{n} exemplaire(s)', { n: row.n })}>×{row.n}</span>
        {arrow && <span className={`arrow ${row.ch > 0 ? 'up' : 'dn'}`}>{row.ch > 0 ? '▲' : '▼'} {pct1(row.ch)}</span>}
        {row.foil && <span className="foilt">{tx('foil')}</span>}
        <span className={`ptag ${row.unit == null ? 'none' : ''}`}>{row.unit == null ? tx('sans prix') : `${row.estimated ? '≈ ' : ''}${euro(row.unit)}`}</span>
      </div>
      <div className={line}><span>{tx('Total')}</span><b>{row.unit != null ? euro(row.v) : '—'}</b></div>
      <div className={line}>
        <span className="nm" title={name}>{name}</span>
        {row.gain != null && <span className={`gain ${row.gain >= 0 ? 'up' : 'dn'}`}>{sgnE(row.gain)}</span>}
      </div>
    </div>
  );
}
