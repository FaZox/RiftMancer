// @ts-check
/**
 * Messages courts (toasts) : une seule API pour toute l'appli.
 * `notify.success / error / info(message)` et `notify.undo(label, fn)` (barre « Annuler »).
 * Le composant ToastNotification s'abonne (onNotify) : une position, 4 s, role="status".
 */
import { offerUndo } from './undo.js';

export const TOAST_MS = 4000;

/** @typedef {{ message: string, type: 'success' | 'error' | 'info', id: number }} Toast */

/** @type {Set<(t: Toast) => void>} */
const subs = new Set();
let seq = 0;

/** @param {string} message @param {'success'|'error'|'info'} type */
function emit(message, type) {
  /** @type {Toast} */
  const t = { message: String(message), type, id: ++seq };
  for (const fn of subs) fn(t);
  return t;
}

/** Le type d'un ancien appel `showNotification(msg, type)` : ok/success, bad/error/warn, le reste = info. */
export function normalizeType(type) {
  if (type === 'success' || type === 'ok') return 'success';
  if (type === 'error' || type === 'bad' || type === 'warn') return 'error';
  return 'info';
}

export const notify = {
  success: (/** @type {string} */ message) => emit(message, 'success'),
  error: (/** @type {string} */ message) => emit(message, 'error'),
  info: (/** @type {string} */ message) => emit(message, 'info'),
  /** « message — Annuler » : `fn` défait l'action. */
  undo: (/** @type {string} */ label, /** @type {() => void} */ fn) => offerUndo({ message: label, run: fn }),
  /** Pour les anciens appels `(message, type)`. */
  legacy: (/** @type {string} */ message, type = 'info') => emit(message, normalizeType(type)),
};

/** @param {(t: Toast) => void} fn */
export function onNotify(fn) { subs.add(fn); return () => { subs.delete(fn); }; }
export default notify;

/** Remplace les anciens `setMsg(...)` locaux : une chaîne (info) ou `{ ok, text }`; null/'' ne fait rien. */
export function toastMsg(m) {
  if (!m) return;
  if (typeof m === 'string') notify.info(m);
  else if (m.text) (m.ok ? notify.success : notify.error)(m.text);
}
