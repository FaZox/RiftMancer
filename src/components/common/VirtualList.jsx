// Liste virtualisée simple (@tanstack/react-virtual) : défile dans l'ancêtre scrollable le plus proche.
// En dessous de `threshold` éléments, rendu direct (pas de surcoût, comportement inchangé).
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';

import { VIRTUAL_THRESHOLD, shouldVirtualize, scrollMarginOf } from '../../lib/virtualList.js';

export { VIRTUAL_THRESHOLD };

/** @param {Element | null} el */
export function scrollParent(el) {
  for (let p = el && el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === 'auto' || o === 'scroll') return p;
  }
  return document.scrollingElement || document.documentElement;
}

function Virtualized({ items, renderItem, itemKey, estimate, gap }) {
  const box = useRef(null);
  const [scroller, setScroller] = useState(null);
  const [margin, setMargin] = useState(0);
  useLayoutEffect(() => {
    const s = scrollParent(box.current);
    const isDoc = s === document.scrollingElement || s === document.documentElement;
    const sTop = isDoc ? 0 : s.getBoundingClientRect().top;
    setMargin(scrollMarginOf(box.current.getBoundingClientRect().top, sTop, s.scrollTop));
    setScroller(s);
  }, []);
  const v = useVirtualizer({
    count: items.length,
    getScrollElement: () => scroller,
    estimateSize: () => estimate + gap,
    overscan: 8,
    scrollMargin: margin,
    getItemKey: (i) => (itemKey ? itemKey(items[i], i) : i),
  });
  return (
    <div ref={box} className="relative w-full" style={{ height: v.getTotalSize() }}>
      {v.getVirtualItems().map(r => (
        <div key={r.key} data-index={r.index} ref={v.measureElement} className="absolute left-0 right-0" style={{ transform: `translateY(${r.start - margin}px)`, paddingBottom: gap }}>
          {renderItem(items[r.index], r.index)}
        </div>
      ))}
    </div>
  );
}

export default function VirtualList({ items, renderItem, itemKey, estimate = 56, gap = 0, threshold = VIRTUAL_THRESHOLD }) {
  if (!shouldVirtualize(items.length, threshold)) return <>{items.map((it, i) => <React.Fragment key={itemKey ? itemKey(it, i) : i}>{renderItem(it, i)}</React.Fragment>)}</>;
  return <Virtualized items={items} renderItem={renderItem} itemKey={itemKey} estimate={estimate} gap={gap} />;
}
