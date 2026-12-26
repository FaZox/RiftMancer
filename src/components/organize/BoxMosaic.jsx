import React, { useState } from 'react';
import { Check } from 'lucide-react';

import { slotsLabel } from '../../lib/binder.js';
import { displayName } from '../../lib/cardLocale.js';
import { fullImageSrc, thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { euro } from '../../lib/prices.js';
import { t } from '../../lib/i18n.js';

const STEP = 120;

/**
 * La mosaïque d'un rangement : les cartes entières, la plus chère en grand, avec leur
 * nombre, leur prix et leur vraie place quand la page a été scannée.
 * `picked` (Set d'identifiants ou null) : mode sélection, un appui coche la carte.
 */
export default function BoxMosaic({ tiles, onOpen, picked = null, onPick }) {
  const [max, setMax] = useState(STEP);
  const big = tiles.length >= 8 && tiles[0].v > 0;
  return (
    <>
      <div className="bm">
        {tiles.slice(0, max).map((g, i) => {
          const name = displayName(g.cardData);
          const id = g.cardData.id;
          const place = slotsLabel(g.slots);
          const on = !!picked?.has(id);
          const first = big && i === 0;
          return (
            <button key={id} type="button" className={`bm-card ${first ? 'big' : ''} ${on ? 'on' : ''}`} aria-pressed={picked ? on : undefined}
              title={place ? `${name} · ${place}` : name} onClick={() => (picked ? onPick(id) : onOpen(id))}>
              <span className="bm-img">
                <img src={first ? fullImageSrc(id) : thumbSrc(id)} alt="" loading="lazy" onError={e => handleImageError(e, id)} />
                {g.n > 1 && <em>{g.n}</em>}
                {picked && <i>{on && <Check size={14} strokeWidth={3} />}</i>}
              </span>
              <b>{name}</b>
              <span className="bm-sub">{place ? <small>{place}</small> : <small />}{g.v > 0 && <strong>{euro(g.v)}</strong>}</span>
            </button>
          );
        })}
      </div>
      {tiles.length > max && <button type="button" className="btn-secondary bl-more" onClick={() => setMax(m => m + STEP)}>{t('boites.voir_les_autres', { n: tiles.length - max })}</button>}
    </>
  );
}
