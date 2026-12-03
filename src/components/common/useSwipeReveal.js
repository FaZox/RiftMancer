import { useCallback, useRef } from 'react';
import { motionOk } from '../../lib/motion.js';

/**
 * Swipe-to-reveal of a list row (phone): dragging the row left past 60 px opens
 * it at −124 px, where the action buttons sit behind; one row open at a time.
 * The vertical scroll stays priority (touch-action: pan-y on the row, the
 * gesture is captured only when the movement is first horizontal, > 10 px).
 *
 *   const [openId, setOpenId] = useState(null);
 *   const swipe = useSwipeReveal(openId, setOpenId);
 *   <div className="swl">
 *     <div className="acts">…</div>
 *     <button {...swipe.rowProps(id)} style={{ transform: open ? 'translateX(-124px)' : undefined }}
 *       onClick={() => { if (!swipe.suppressClick()) open(id); }}>…</button>
 *   </div>
 */
export default function useSwipeReveal(openId, setOpenId) {
  const drag = useRef(null);
  const suppress = useRef(false);

  const onDown = useCallback((e, id) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (openId && openId !== id) setOpenId(null);
    drag.current = { id, x: e.clientX, y: e.clientY, base: openId === id ? -124 : 0, el: e.currentTarget, h: false };
    e.currentTarget.classList.add('dragging');
  }, [openId, setOpenId]);

  const onMove = useCallback((e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.h && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) d.h = true; // horizontal first
    if (d.h) d.el.style.transform = `translateX(${Math.min(0, Math.max(-150, d.base + dx))}px)`;
  }, []);

  const onUp = useCallback((e) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    d.el.classList.remove('dragging');
    if (!d.h) return;
    const open = d.base + (e.clientX - d.x) < -60;
    if (motionOk()) {
      d.el.style.transform = open ? 'translateX(-124px)' : '';
    } else {
      d.el.classList.add('dragging'); // no animation: final position at once
      d.el.style.transform = open ? 'translateX(-124px)' : '';
      requestAnimationFrame(() => requestAnimationFrame(() => d.el.classList.remove('dragging')));
    }
    setOpenId(open ? d.id : null);
    suppress.current = true;
    setTimeout(() => { suppress.current = false; }, 60);
  }, [setOpenId]);

  const rowProps = useCallback((id) => ({
    onPointerDown: (e) => onDown(e, id),
    onPointerMove: onMove,
    onPointerUp: onUp,
    onPointerCancel: onUp,
  }), [onDown, onMove, onUp]);

  const close = useCallback(() => setOpenId(null), [setOpenId]);
  const suppressClick = useCallback(() => suppress.current, []);

  return { rowProps, close, suppressClick };
}
