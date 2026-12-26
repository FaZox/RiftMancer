// @ts-check
/** Style d'affichage de l'univers Jeux (PLAN-jeux-casu.md). */
export const PLAY_STYLE_KEY = 'rf_play_style';
export const PLAY_STYLES = ['amis', 'compet'];
const STYLE_KEY = 'rf_play_style_choice_seen';
const subs = new Set();
if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === PLAY_STYLE_KEY) for (const fn of subs) fn(readPlayStyle()); });
if (typeof window !== 'undefined') window.addEventListener('rf:play-style', e => { for (const fn of subs) fn(/** @type {CustomEvent} */ (e).detail); });
export function subscribePlayStyle(fn) { subs.add(fn); return () => subs.delete(fn); }
export function readPlayStyle(storage = globalThis.localStorage) {
  try { const value = storage?.getItem(PLAY_STYLE_KEY); return PLAY_STYLES.includes(value) ? value : null; } catch { return null; }
}
export function writePlayStyle(style, storage = globalThis.localStorage) {
  if (!PLAY_STYLES.includes(style)) return;
  try { storage?.setItem(PLAY_STYLE_KEY, style); } catch { /* stockage indisponible */ }
  for (const fn of subs) fn(style);
  try { globalThis.dispatchEvent?.(new CustomEvent('rf:play-style', { detail: style })); } catch { /* tests / anciennes webviews */ }
}
export const needsStyleChoice = (style) => !PLAY_STYLES.includes(style);
const DECISIONS = {
  elo: { amis: false, compet: true }, ticker: { amis: false, compet: true }, blink: { amis: false, compet: true },
  metaFull: { amis: false, compet: true }, expectedScore: { amis: false, compet: true }, tournamentCard: { amis: false, compet: true },
};
export function styleShows(style, what) { return DECISIONS[what]?.[style === 'compet' ? 'compet' : 'amis'] ?? false; }
export function tournamentCardVisible(style, nextEvent, now = Date.now()) {
  if (style === 'compet') return true;
  const date = typeof nextEvent === 'string' ? nextEvent : nextEvent?.dateIso || nextEvent?.date;
  const t = Date.parse(date || '');
  return Number.isFinite(t) && t >= now && t - now <= 7 * 864e5;
}

export function readStyleChoiceSeen(storage = globalThis.localStorage) { try { return storage?.getItem(STYLE_KEY) === '1'; } catch { return false; } }
export function writeStyleChoiceSeen(storage = globalThis.localStorage) { try { storage?.setItem(STYLE_KEY, '1'); } catch { /* ignore */ } }
export function markStyleChoiceSeen(storage = globalThis.localStorage) { writeStyleChoiceSeen(storage); }
