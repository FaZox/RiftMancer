import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { boxColor } from '../../lib/boxes.js';
import { displayName } from '../../lib/cardLocale.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { fullImageSrc, thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { t } from '../../lib/i18n.js';

/** Une page : ses pochettes dans l'ordre réel, les vides comprises. */
function Page({ page, side, found, onOpen, large }) {
  const m = getMatcher();
  return (
    <div className={`ob-page ${side}`} style={{ '--c': page.cols, '--r': page.rows }} role="group" aria-label={t('boites.page_n', { n: page.page })}>
      {page.cells.map(cell => {
        const d = cell.copies[0] && m.getCardData(cell.copies[0].cardId);
        if (!d) return <span key={cell.slot} className="ob-slot empty" title={t('boites.case_vide', { slot: cell.slot })} />;
        const name = displayName(d);
        return (
          <button key={cell.slot} type="button" className={`ob-slot ${found ? (found(d) ? 'hit' : 'miss') : ''}`} onClick={() => onOpen(d.id)}
            aria-label={`${name} · ${t('boites.case_n', { n: cell.slot })}`} title={name}>
            <img src={large ? fullImageSrc(d.id) : thumbSrc(d.id)} alt="" className={d.type === 'battlefield' ? 'land' : ''} onError={e => handleImageError(e, d.id)} />
            {cell.copies.length > 1 && <em>{cell.copies.length}</em>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Le classeur ouvert, en grand : deux pages côte à côte sur PC, une seule sur téléphone
 * (`single`, on glisse pour tourner). `found(card)` éclaire la pochette cherchée et ouvre sa page.
 */
export default function OpenBinder({ box, pages, single = false, found = null, onOpen }) {
  const per = single ? 1 : 2;
  const [at, setAt] = useState(() => {
    const i = pages.findIndex(p => p.cells.some(c => c.copies.length));
    return Math.max(0, i - (i % per));
  });
  const last = Math.max(0, pages.length - 1 - ((pages.length - 1) % per));
  const index = Math.min(at, last);
  const turn = (d) => setAt(Math.max(0, Math.min(last, index + d * per)));
  const touch = useRef(null);

  const hit = useMemo(() => {
    if (!found) return -1;
    const m = getMatcher();
    return pages.findIndex(p => p.cells.some(c => { const d = c.copies[0] && m.getCardData(c.copies[0].cardId); return d && found(d); }));
  }, [found, pages]);
  useEffect(() => { if (hit >= 0) setAt(hit - (hit % per)); }, [hit, per]);

  useEffect(() => {
    if (single) return undefined;
    const onKey = (e) => {
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (e.key === 'ArrowLeft') setAt(v => Math.max(0, v - per));
      if (e.key === 'ArrowRight') setAt(v => Math.min(last, v + per));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [single, last, per]);

  const shown = pages.slice(index, index + per);
  const label = shown.length > 1
    ? t('boites.pages_n_et', { a: shown[0].page, b: shown[1].page, total: pages.length })
    : t('boites.page_n_sur', { n: shown[0].page, total: pages.length });
  const swipe = (e) => {
    const from = touch.current;
    touch.current = null;
    if (!from) return;
    const dx = e.changedTouches[0].clientX - from.x;
    const dy = e.changedTouches[0].clientY - from.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1);
  };

  return (
    <div className={`ob ${single ? 'single' : ''}`}>
      <button type="button" className="ob-turn prev" disabled={index === 0} onClick={() => turn(-1)} aria-label={t('boites.page_precedente')}><ChevronLeft /></button>
      <div className={`ob-book ${boxColor(box)}`} onTouchStart={e => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }} onTouchEnd={swipe}>
        {shown.map((p, i) => <Page key={p.page} page={p} side={single ? '' : i ? 'right' : 'left'} found={found} onOpen={onOpen} large={!single} />)}
      </div>
      <button type="button" className="ob-turn next" disabled={index >= last} onClick={() => turn(1)} aria-label={t('boites.page_suivante')}><ChevronRight /></button>
      <div className="ob-foot">
        <span role="status">{label}</span>
        {last > 0 && <input type="range" min="0" max={last / per} value={index / per} aria-label={t('boites.aller_a_la_page')} aria-valuetext={label} onChange={e => setAt(Number(e.target.value) * per)} />}
      </div>
    </div>
  );
}
