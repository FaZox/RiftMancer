import React from 'react';
import { fullImageSrc, downloadedImageSrc } from '../../../lib/nativeAssets.js';

export const maskStyle = (src) => ({ backgroundColor: 'currentColor', WebkitMask: `url(${src}) center / contain no-repeat`, mask: `url(${src}) center / contain no-repeat` });
export const preload = (src) => new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(true); i.onerror = () => resolve(false); i.src = src; });
export const hdSources = (id) => [...new Set([fullImageSrc(id), downloadedImageSrc(id)].filter(Boolean))].filter(s => !s.includes('/thumbs/'));

/** Hexagon next to the card (70 × 80, gold edge, night fill). */
export const Hex = React.forwardRef(function Hex({ label, aria, className = '', style, children }, ref) {
  return (
    <div ref={ref} role="img" aria-label={aria} title={aria} className={`absolute ${className}`} style={{ width: 70, height: 80, ...style }}>
      <span className="hexagon absolute inset-0 bg-gold-500/80" aria-hidden="true" />
      <span className="hexagon absolute inset-[2px] bg-[#0a1220]" aria-hidden="true" />
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-px text-center leading-none">{children}<small className="uppercase text-gold-400" style={{ fontSize: 8.5, letterSpacing: '.06em' }}>{label}</small></span>
    </div>
  );
});

export const zbtn = 'h-[38px] px-4 border border-rift-600 text-rift-300 font-bold text-[12.5px] hex-cut-sm hover:border-gold-500/60';
export const zbtnP = 'h-[38px] px-4 bg-gold-500 text-rift-900 font-bold text-[12.5px] hex-cut-sm hover:brightness-110 inline-flex items-center gap-1.5';
export const idSpan = 'h-[30px] inline-flex items-center gap-[7px] px-[11px] border border-rift-600 bg-[#0a1220aa] text-[12.5px] font-semibold text-rift-300';
  export const Fact = ({ k, children }) => (
    <div className="border border-rift-600 bg-[#0a1220aa] px-3 py-2.5">
      <small className="block text-[12px] tracking-[.14em] uppercase text-rift-500 mb-1">{k}</small>
      <b className="text-[14px] text-rift-100 flex items-center gap-1.5">{children}</b>
    </div>
  );
