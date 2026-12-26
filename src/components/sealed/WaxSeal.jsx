import React from 'react';

const POINTS = (() => {
  const pts = [];
  for (let i = 0; i < 48; i++) { const r = i % 2 ? 44 : 48; const a = (i / 48) * Math.PI * 2; pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`); }
  return pts.join(' ');
})();
const C = 2 * Math.PI * 28;

/** Sceau de cire : 48 pointes, anneau de progression (pct), code du set et pourcentage. Décoratif sauf `label`. */
export default function WaxSeal({ code, pct = 0, color, size = 96, label, text, cracked = false }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <polygon points={POINTS} fill={color} />
      <circle cx="50" cy="50" r="34" fill="none" stroke="rgb(var(--p-night-900))" strokeOpacity=".35" strokeWidth="2" />
      <circle cx="50" cy="50" r="28" fill="none" stroke="rgb(var(--p-night-900))" strokeOpacity=".5" strokeWidth="5"
        strokeDasharray={`${(C * Math.max(0, Math.min(100, pct)) / 100).toFixed(0)} ${C.toFixed(0)}`} transform="rotate(-90 50 50)" />
      <text x="50" y="47" textAnchor="middle" fontFamily="Cinzel" fontWeight="700" fontSize="15" fill="rgb(var(--p-night-900))">{code}</text>
      <text x="50" y="64" textAnchor="middle" fontFamily="JetBrains Mono" fontSize="12" fill="rgb(var(--p-night-900))">{text ?? `${Math.round(pct)} %`}</text>
      {cracked && <polyline points="38,4 46,24 40,38 54,52 48,66 60,96" fill="none" stroke="rgb(var(--p-night-900))" strokeWidth="3" strokeLinejoin="round" />}
    </svg>
  );
}
