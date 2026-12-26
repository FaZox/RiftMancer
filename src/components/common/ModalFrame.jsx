import React, { useRef } from 'react';
import { useFocusTrap } from './useFocusTrap.js';

/**
 * Cadre de modale accessible (L14) : le fond est un div `aria-hidden` (clic = fermer),
 * le panneau porte `role="dialog"`, Échap ferme, le focus est piégé puis rendu à l'ouvreur.
 * `className` : classes du calque plein écran ; `panelClassName` : classes du panneau.
 */
export default function ModalFrame({ onClose, label, className = '', panelClassName = '', backdropClassName = '', children }) {
  const ref = useRef(null);
  useFocusTrap(true, ref);
  return (
    <div className={`fixed inset-0 ${className}`}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <div className={`absolute inset-0 ${backdropClassName}`} aria-hidden="true" onClick={(e) => { e.stopPropagation(); onClose(); }} />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={label} className={`relative ${panelClassName}`}>
        {children}
      </div>
    </div>
  );
}
