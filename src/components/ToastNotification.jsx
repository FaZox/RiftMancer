import React, { useEffect, useState } from 'react';
import { onNotify, TOAST_MS } from '../lib/notify.js';

// Toast unique (lib/notify.js) : bas centre sur téléphone, bas droite sur PC, 4 s, role="status".
const MARK = { success: 'bg-state-ok', error: 'bg-state-bad', info: 'bg-state-info' };

export default function ToastNotification() {
  const [toast, setToast] = useState(null);
  useEffect(() => onNotify(setToast), []);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[calc(7rem+env(safe-area-inset-bottom,0px))] lg:bottom-24 left-1/2 -translate-x-1/2 lg:left-auto lg:right-6 lg:translate-x-0 w-[calc(100%-2rem)] max-w-sm z-[85] flex items-center gap-2.5 px-3.5 py-2.5 bg-rift-800 border border-gold-500/40 text-[13px] font-semibold text-rift-100 shadow-xl fade-in"
    >
      <span className={`hexagon w-3 h-3 flex-shrink-0 ${MARK[toast.type] || MARK.info}`} aria-hidden="true" />
      {toast.message}
    </div>
  );
}
