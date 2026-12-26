import React, { useEffect, useState } from 'react';
import { euro } from '../../lib/prices.js';
import { gaugeGeometry } from '../../lib/wishlistView.js';
import AlertSigil from './AlertSigil.jsx';
import { t } from '../../lib/i18n.js';

const fmt = (v) => (v != null && v > 0 ? v.toFixed(2).replace('.', ',') : '');

/**
 * Price-alert gauge of a wish (PC « Grand livre » row, zoom « ♥ Souhait » pane,
 * phone row): `unit` (current price, may be null), `maxPrice` (alert, null =
 * none), `onChange(null | eur)`, `name` for the aria-labels.
 *
 *   compact=false, showInput=true   PC row: field « ≤ [44,00] € » + state + track
 *   compact=false, showInput=false  zoom pane (the field lives in .alrow): state + track
 *   compact=true,  showInput=true   phone row: pill « ≤ 44,00 € » / « Fixer une alerte » + track + state
 *   compact=true,  showInput=false  zoom pane phone: track + state
 *
 * The field commits on blur / Enter (comma or point), Escape cancels.
 */
export default function WishGauge({ unit, maxPrice, onChange, compact = false, showInput = true, name = '' }) {
  const g = gaugeGeometry(unit, maxPrice);
  const hit = !!g?.hit;
  const [text, setText] = useState(() => fmt(maxPrice));
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setText(fmt(maxPrice)); }, [maxPrice, editing]);

  const commit = () => {
    setEditing(false);
    const v = parseFloat(String(text).replace(',', '.'));
    const next = Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
    if ((next || null) !== (maxPrice || null)) onChange?.(next);
    else setText(fmt(maxPrice));
  };

  const state = g
    ? (hit ? t('collection.sous_ton_prix_2') : t('collection.encore', { montant: euro(g.gap) }))
    : t('collection.pas_d_alerte');

  return (
    <div className={compact ? 'gm' : `gauge${hit ? ' hit' : ''}`}>
      {showInput && !compact && (
        <>
          <span className={`ainput${hit ? ' hit' : ''}`}>
            ≤&nbsp;<input
              type="text" inputMode="decimal" value={text} placeholder="—"
              aria-label={t('collection.prix_d_alerte_pour', { nom: name })}
              onFocus={() => setEditing(true)}
              onChange={e => setText(e.target.value)}
              onBlur={commit}
              onKeyDown={e => {
                if (e.key === 'Enter') e.currentTarget.blur();
                else if (e.key === 'Escape') { setText(fmt(maxPrice)); setEditing(false); e.currentTarget.blur(); }
              }}
            />&nbsp;€
          </span>
          <small className={hit ? 'ok' : ''}>{state}</small>
        </>
      )}
      {showInput && compact && (
        <span className={`pill${g ? (hit ? ' hit' : '') : ' none'}`}>
          {g ? `≤ ${euro(maxPrice)}` : <><AlertSigil size={13} className="inline align-[-2px]" /> {t('collection.fixer_une_alerte')}</>}
        </span>
      )}
      {g && (
        <div className="gt" role="img" aria-label={t('collection.cote_alerte', { cote: euro(unit), alerte: euro(maxPrice) })}>
          <span className="z" style={{ width: `${g.targetPct}%` }} aria-hidden="true" />
          <span className="tg" style={{ left: `${g.targetPct}%` }} aria-hidden="true" />
          <span className="cur" style={{ left: `${g.curPct}%` }} aria-hidden="true" />
        </div>
      )}
      {compact && <small className={hit ? 'ok' : ''}>{state}</small>}
    </div>
  );
}
