import React, { useRef } from 'react';
import { useFocusTrap } from './useFocusTrap.js';

/** Panneau `role="dialog"` à focus piégé (L14), pour les fenêtres posées dans une page. */
export default function TrapBox({ label, children, ...rest }) {
  const ref = useRef(null);
  useFocusTrap(true, ref);
  return <div ref={ref} role="dialog" aria-modal="true" aria-label={label} {...rest}>{children}</div>;
}
