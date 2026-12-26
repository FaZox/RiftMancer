import React, { useState } from 'react';
import { t } from '../../lib/i18n.js';
import { qgBlocks, toggleQgBlock, moveQgBlock, resetQgLayout } from '../../lib/qgLayout.js';

/** « Personnaliser » : masquer et réordonner les blocs secondaires du QG, rétablir les valeurs par défaut. */
export default function QgCustomize({ style, layout, onChange, labels }) {
  const [open, setOpen] = useState(false);
  const { order, hidden } = qgBlocks(style, layout);
  return <section className="a-card qg-customize">
    <button type="button" className="a-btn ghost" aria-expanded={open} onClick={() => setOpen(o => !o)}>{t('commun.personnaliser_le_qg')}</button>
    {open && <>
      <ul>{order.map((id, i) => <li key={id} className="flex items-center gap-2">
        <label className="flex-1 flex items-center gap-2 min-h-[44px]"><input type="checkbox" checked={!hidden.has(id)} onChange={() => onChange(toggleQgBlock(layout, style, id))} /> {labels[id]}</label>
        <button type="button" className="btn-ghost min-h-[44px] min-w-[44px]" disabled={i === 0} aria-label={`${t('commun.monter')} ${labels[id]}`} onClick={() => onChange(moveQgBlock(layout, style, id, -1))}>↑</button>
        <button type="button" className="btn-ghost min-h-[44px] min-w-[44px]" disabled={i === order.length - 1} aria-label={`${t('commun.descendre')} ${labels[id]}`} onClick={() => onChange(moveQgBlock(layout, style, id, 1))}>↓</button>
      </li>)}</ul>
      <button type="button" className="a-btn ghost" onClick={() => onChange(resetQgLayout(layout, style))}>{t('commun.retablir_par_defaut')}</button>
    </>}
  </section>;
}
