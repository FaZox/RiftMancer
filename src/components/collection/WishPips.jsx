import React from 'react';
import { tx } from '../../lib/i18n.js';

/**
 * Hexagonal pips of a wish line: one per wanted copy, gold = owned
 * (shared by the PC « Grand livre » row and the phone row).
 */
export default function WishPips({ owned, want }) {
  return (
    <span className="pips" role="img" aria-label={tx('{owned} possédées sur {want} voulues', { owned, want })}>
      {Array.from({ length: Math.max(0, want) }, (_, k) => <i key={k} className={k < owned ? 'on' : ''} aria-hidden="true" />)}
    </span>
  );
}
