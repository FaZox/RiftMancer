import React from 'react';

import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { euro } from '../../lib/prices.js';
import { tx, tp } from '../../lib/i18n.js';

/**
 * Un rangement de l'« Étagère » (PC et téléphone) : boîte (caisse bleu nuit,
 * couvercle, 3 cartes qui dépassent en éventail) ou classeur (couverture
 * colorée, une carte glissée), étiquette au nom ; dessous, le nombre de cartes
 * et la valeur. `unplaced` : la tuile rose « ? Sans emplacement ».
 * `item` : une entrée de boxSummary (boxes.js) ; `open` : rangement ouvert (étiquette or plein).
 */
export default function ShelfItem({ item, unplaced = false, open = false, onOpen }) {
  const name = unplaced ? tx('Sans emplacement') : item.box.name;
  const kind = unplaced ? null : item.kind;
  const color = item.box?.color || 'red';
  return (
    <div className={`bx ${open ? 'on' : ''} ${unplaced ? 'un' : ''}`} role="button" tabIndex={0}
      onClick={onOpen} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen?.(); } }}
      aria-label={`${name} · ${item.n} ${tx('cartes')}`}>
      <div className="obj">
        {unplaced ? (
          <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}>
            <div className="qhex" aria-hidden="true">?</div>
            <span className="label">{name}</span>
          </div>
        ) : kind === 'binder' ? (
          <>
            <div className={`binder ${color}`}>
              {item.preview[0] && (
                <span className="c"><img src={thumbSrc(item.preview[0].id)} alt="" loading="lazy"
                  onError={(e) => handleImageError(e, item.preview[0].id)} draggable={false} /></span>
              )}
            </div>
            <span className="label">{name}</span>
          </>
        ) : (
          <>
            <div className="box3" aria-hidden="true" />
            <div className="peek" aria-hidden="true">
              {item.preview.map(c => (
                <span key={c.id} className="c"><img src={thumbSrc(c.id)} alt="" loading="lazy"
                  onError={(e) => handleImageError(e, c.id)} draggable={false} /></span>
              ))}
            </div>
            <span className="label">{name}</span>
          </>
        )}
      </div>
      <div className="info"><b>{item.n} {tx('cartes')}</b><span>{euro(item.value)}</span></div>
      <small>{unplaced ? tx('à ranger') : `${kind === 'binder' ? tx('Classeur') : tx('Boîte')} · ${tp(item.sets, '{n} extension', '{n} extensions', { n: item.sets })}`}</small>
    </div>
  );
}
