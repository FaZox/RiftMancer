import React from 'react';

/** Emblème d'alerte de prix : une gemme passe sous la ligne du prix fixé, dans un éclat. */
export default function AlertSigil({ size = 16, className = '' }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M2 7.5h5M17 7.5h5" />
      <path d="M12 1.5v5M9.6 4.4 12 6.8l2.4-2.4" />
      <path d="M8.5 10.5h7l2.5 3.6-6 8-6-8z" fill="currentColor" fillOpacity=".25" />
      <path d="M6 14.1h12M9.8 14.1l2.2 8 2.2-8" strokeWidth="1.3" />
    </svg>
  );
}
