import { useEffect } from 'react';
import { trapFocus } from '../../lib/focusTrap.js';

/** Piège le focus dans `ref.current` tant que `open` (voir lib/focusTrap.js). `deps` : ré-attache si le conteneur change. */
export function useFocusTrap(open, ref, deps = []) {
  useEffect(() => {
    if (!open || !ref.current) return undefined;
    return trapFocus(ref.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ...deps]);
}
