import React from 'react';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';

/**
 * Card picture that fills its box without cropping. Every card file is
 * portrait (5:7) — battlefields included — and is shown upright, whole:
 * the box takes the card's shape (5:7), never cropped.
 *
 * `fit` = 'box': same picture centred in a fixed portrait box (collection grid).
 */
export default function CardImage({ cardData, src, className = '', imgClassName = '', fit = 'box', dim = false }) {
  const url = src || thumbSrc(cardData.id);
  const img = (extra, style) => (
    <img
      src={url}
      onError={(e) => handleImageError(e, cardData.id)}
      alt=""
      loading="lazy"
      decoding="async"
      className={`${extra} ${dim ? 'opacity-30 grayscale' : ''} ${imgClassName}`}
      style={style}
    />
  );

  return <span className={`block overflow-hidden aspect-[5/7] ${className}`}>{img('w-full h-full object-cover')}</span>;
}
