import React from 'react';

import { motionOk } from '../lib/motion.js';

/**
 * Fond de l'univers Collection (PLAN-collection-ecrin.md § 2.3) : aurore (3 taches
 * floues qui dérivent), motif d'hexagones dorés qui s'efface vers les bords, et
 * poussière d'or qui monte (PC uniquement, absente si les animations sont coupées).
 * Calque fixe, sans interaction ; les pages au-dessus ont un fond transparent.
 */
const MOTES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 41) % 100,
  size: 2 + ((i * 37) % 30) / 12,
  dx: ((i * 53) % 80) - 40,
  dur: 11 + ((i * 7) % 10),
  delay: (i * 13) % 17,
}));

export default function CollectionBackdrop({ dust = true }) {
  const moving = motionOk();
  return (
    <div className="cbg" aria-hidden="true">
      <div className="cbg-aur"><i /><i /><i /></div>
      <div className="cbg-hex" />
      {dust && moving && (
        <div className="cbg-dust">
          {MOTES.map((m, i) => (
            <i key={i} style={{ left: `${m.left}%`, width: m.size, height: m.size, '--dx': `${m.dx}px`, animationDuration: `${m.dur}s`, animationDelay: `-${m.delay}s` }} />
          ))}
        </div>
      )}
    </div>
  );
}
