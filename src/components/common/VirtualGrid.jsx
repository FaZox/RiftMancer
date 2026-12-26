// Grille virtualisée par lignes (@tanstack/react-virtual). Colonnes fixes (`cols`) ou calculées
// par ResizeObserver depuis `minWidth`. En dessous du seuil, rendu direct dans la même grille CSS.
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { shouldVirtualize, gridCols, chunkRows, scrollMarginOf } from '../../lib/virtualList.js';
import { scrollParent } from './VirtualList.jsx';

export default function VirtualGrid({ items, renderItem, itemKey, cols: fixed = 0, minWidth = 90, gap = 8, rowGap, estimateRow = 140, style, threshold }) {
  const box = useRef(null);
  const [width, setWidth] = useState(0);
  const [scroller, setScroller] = useState(null);
  const [margin, setMargin] = useState(0);
  const virtual = shouldVirtualize(items.length, threshold);
  const rg = rowGap ?? gap;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    if (virtual) {
      const s = scrollParent(el);
      const isDoc = s === document.scrollingElement || s === document.documentElement;
      setMargin(scrollMarginOf(el.getBoundingClientRect().top, isDoc ? 0 : s.getBoundingClientRect().top, s.scrollTop));
      setScroller(s);
    }
    return () => ro.disconnect();
  }, [virtual]);
  const cols = gridCols(width, minWidth, gap, fixed);
  const rows = useMemo(() => (virtual ? chunkRows(items, cols) : []), [virtual, items, cols]);
  const v = useVirtualizer({
    count: rows.length,
    enabled: virtual,
    getScrollElement: () => scroller,
    estimateSize: () => estimateRow + rg,
    overscan: 3,
    scrollMargin: margin,
    getItemKey: (i) => `r${i}`,
  });
  const template = { display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap };
  if (!virtual) {
    return <div ref={box} style={{ ...template, rowGap: rg, ...style }}>{items.map((it, i) => <React.Fragment key={itemKey ? itemKey(it, i) : i}>{renderItem(it, i)}</React.Fragment>)}</div>;
  }
  return (
    <div ref={box} className="relative w-full" style={{ height: v.getTotalSize(), ...style }}>
      {v.getVirtualItems().map(r => (
        <div key={r.key} data-index={r.index} ref={v.measureElement} className="absolute left-0 right-0"
          style={{ ...template, transform: `translateY(${r.start - margin}px)`, paddingBottom: rg }}>
          {rows[r.index].map((it, j) => <React.Fragment key={itemKey ? itemKey(it, r.index * cols + j) : j}>{renderItem(it, r.index * cols + j)}</React.Fragment>)}
        </div>
      ))}
    </div>
  );
}
