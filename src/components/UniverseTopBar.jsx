import React from 'react';

import { tx } from '../lib/i18n.js';

/**
 * Barre du haut du téléphone (PLAN-mobile-univers.md § 1, maquette mobile-univers.html) :
 * - Collection : R doré, « RiftMancer · Collection », recherche, pilule JEUX (cyan) ;
 * - Jeux (Arène) : RIFT//ARÈNE, « ● J-5 » si une soirée est prévue, pilule COLLECTION (dorée),
 *   puis le bandeau « EN DIRECT » (sources locales, masqué s'il est vide).
 * La pilule lance le passage « Volet » (onSwitch → playVolet).
 */
export default function UniverseTopBar({ universe = 'collection', onSwitch, onSearch, live = null, ticker = [] }) {
  if (universe === 'jeux') {
    return (
      <header className="utop utop-j">
        <div className="utop-row">
          <span className="a-logo" aria-label="RiftMancer Arène">RIFT<i>{"//"}</i><b>ARÈNE</b></span>
          {live && <span className="utop-live"><i aria-hidden="true" />{live}</span>}
          <button type="button" className="utop-col" data-help="universe.switch" onClick={() => onSwitch?.('collection')}>{tx('COLLECTION')}</button>
        </div>
        {ticker.length > 0 && (
          <div className="a-ticker utop-tick">
            <b>{tx('EN DIRECT')}</b>
            <div className="mq"><div>
              {[...ticker, ...ticker].map((n, i) => <span key={i}><em>{n.tag}</em>{n.text}</span>)}
            </div></div>
          </div>
        )}
      </header>
    );
  }
  return (
    <header className="utop utop-c">
      <div className="utop-row">
        <span className="utop-emb" aria-hidden="true"><span>R</span></span>
        <span className="utop-t"><span className="utop-foil">RiftMancer</span><small>{tx('Collection')}</small></span>
        <button type="button" className="utop-ic" onClick={onSearch} aria-label={tx('Rechercher')}>⌕</button>
        <button type="button" className="utop-jeux" data-help="universe.switch" onClick={() => onSwitch?.('jeux')}>{tx('JEUX')}</button>
      </div>
    </header>
  );
}
