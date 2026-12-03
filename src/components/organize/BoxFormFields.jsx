import React from 'react';

import { BINDER_COLORS } from '../../lib/boxes.js';
import { tx } from '../../lib/i18n.js';

export const COLOR_HEX = {
  red: 'linear-gradient(160deg,#8e2c2c,#5a1f1f)',
  blue: 'linear-gradient(160deg,#2c4a8e,#1f2f5a)',
  green: 'linear-gradient(160deg,#2c8e4a,#1f4a2c)',
  violet: 'linear-gradient(160deg,#6e2c8e,#3a1f5a)',
  gold: 'linear-gradient(160deg,#c8a84e,#6e5a1f)',
  black: 'linear-gradient(160deg,#2f3542,#1a1d24)',
};

/**
 * Champs du formulaire d'une boîte / d'un classeur (création et modification,
 * PC et téléphone) : nom, type Boîte / Classeur, couleur du classeur (6 teintes).
 */
export default function BoxFormFields({ name, setName, kind, setKind, color, setColor }) {
  return (
    <div className="space-y-3">
      <label className="block">
        <span className="text-[11px] font-bold uppercase tracking-[0.15em] text-rift-500">{tx('Nom')}</span>
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus
          placeholder={tx('ex. Classeur rouge')}
          className="input-field mt-1 h-10" aria-label={tx('Nom de la boîte')} />
      </label>
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.15em] text-rift-500">{tx('Type')}</span>
        <div className="seg mt-1 w-full max-w-[260px]" role="group" aria-label={tx('Type')}>
          <button type="button" aria-pressed={kind === 'box'} onClick={() => setKind('box')}>{tx('Boîte')}</button>
          <button type="button" aria-pressed={kind === 'binder'} onClick={() => setKind('binder')}>{tx('Classeur')}</button>
        </div>
      </div>
      {kind === 'binder' && (
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.15em] text-rift-500">{tx('Couleur')}</span>
          <div className="swatches mt-2" role="group" aria-label={tx('Couleur du classeur')}>
            {BINDER_COLORS.map(c => (
              <button key={c} type="button" className={color === c ? 'on' : ''} style={{ background: COLOR_HEX[c] }}
                aria-pressed={color === c} aria-label={tx('Couleur {color}', { color: c })} title={c}
                onClick={() => setColor(c)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
