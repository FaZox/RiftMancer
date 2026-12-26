import React from 'react';

/**
 * Just the card and its own animation (no scene): appears, sways once, then stands still (sharp); legends
 * get the electric frame. Used for the legend and champion of a deck.
 */
export function RiftCard({ colors, legend = false, plaque, children }) {
  const accent = colors[0];
  const bolt = colors[1] || accent;
  return (
    <div className="rf-on">
      <div className="rf-appear">
        <div className="rf-card relative" style={{ animationDelay: '0.9s' }}>
          {legend ? (
            <LegendFrame accent={accent} bolt={bolt} plaque={plaque}>{children}</LegendFrame>
          ) : (
            <div className="rounded-[10px] overflow-hidden" style={{ boxShadow: `0 0 18px ${accent}aa, 0 0 40px ${accent}44` }}>
              {children}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Design C: gold frame, electric border running round, gem and plaque. */
function LegendFrame({ accent, bolt, plaque, children }) {
  return (
    <>
      <div className="rounded-[14px] p-[3%]"
        style={{ background: `linear-gradient(150deg, #ffffff, ${accent} 22%, #0b0816 45%, ${bolt} 68%, #0b0816)`, boxShadow: `0 0 26px ${accent}bb, 0 0 70px ${bolt}66` }}>
        <div className="rounded-[9px] overflow-hidden border-2 border-[#0b0816]">{children}</div>
      </div>
      <svg aria-hidden="true" viewBox="0 0 216 306" preserveAspectRatio="none" className="absolute pointer-events-none"
        style={{ left: -8, top: -8, width: 'calc(100% + 16px)', height: 'calc(100% + 16px)', overflow: 'visible' }}>
        <rect className="rf-run" x="3" y="3" width="210" height="300" rx="16" pathLength="100" fill="none" stroke={bolt}
          strokeWidth="6" strokeDasharray="6 19" vectorEffect="non-scaling-stroke" style={{ filter: 'blur(3px)' }} />
        <rect className="rf-run" x="3" y="3" width="210" height="300" rx="16" pathLength="100" fill="none" stroke="#fff"
          strokeWidth="1.6" strokeDasharray="6 19" vectorEffect="non-scaling-stroke" />
        <rect className="rf-run2" x="3" y="3" width="210" height="300" rx="16" pathLength="100" fill="none" stroke={bolt}
          strokeWidth="1.4" strokeDasharray="3 30" vectorEffect="non-scaling-stroke" />
      </svg>
      {/* gem: sized on the card (stays small on small cards) */}
      <span aria-hidden="true" className="absolute left-1/2 top-0 border-2 border-white"
        style={{ width: '9%', aspectRatio: '1', transform: 'translate(-50%, -50%) rotate(45deg)', background: `radial-gradient(circle at 35% 30%, #fff, ${bolt} 40%, #0b2a3a)`, boxShadow: `0 0 10px ${bolt}` }} />
      {plaque && (
        <span className="absolute left-1/2 -translate-x-1/2 -bottom-2.5 px-3 h-[18px] flex items-center rounded-[9px] border bg-[#0b0816] font-display font-bold text-[12px] tracking-[0.2em] text-white whitespace-nowrap"
          style={{ borderColor: accent, boxShadow: `0 0 10px ${bolt}88` }}>
          {plaque}
        </span>
      )}
    </>
  );
}
