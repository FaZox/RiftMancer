// @ts-check
// Piège à focus (L14) : modales, feuilles, palettes.
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Éléments focalisables et visibles d'un conteneur. */
export function focusables(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter((el) => !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true');
}

/** Prochain index lors d'un Tab (boucle) ; -1 si rien à faire (laisser le navigateur). */
export function nextIndex(current, count, shift) {
  if (count === 0) return -1;
  if (shift) return current <= 0 ? count - 1 : -1;
  return current === count - 1 ? 0 : -1;
}

/**
 * Active le piège dans `root` : focus sur le premier élément, Tab boucle,
 * à la fermeture le focus revient à l'élément qui avait ouvert la modale.
 * @param {HTMLElement} root
 * @returns {() => void} désactivation
 */
export function trapFocus(root) {
  const opener = document.activeElement;
  const items = focusables(root);
  (root.querySelector('[data-dialog-main]') || items[0] || root).focus?.();
  if (!root.hasAttribute('tabindex') && !items.length) root.setAttribute('tabindex', '-1');
  const onKey = (e) => {
    if (e.key !== 'Tab') return;
    const list = focusables(root);
    const idx = list.indexOf(document.activeElement);
    const n = nextIndex(idx, list.length, e.shiftKey);
    if (list.length === 0) { e.preventDefault(); return; }
    if (n >= 0) { e.preventDefault(); list[n].focus(); }
    else if (idx === -1) { e.preventDefault(); list[e.shiftKey ? list.length - 1 : 0].focus(); }
  };
  root.addEventListener('keydown', onKey);
  return () => {
    root.removeEventListener('keydown', onKey);
    if (opener && typeof /** @type {any} */ (opener).focus === 'function' && document.contains(opener)) /** @type {any} */ (opener).focus();
  };
}
