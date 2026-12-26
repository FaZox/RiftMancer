// @ts-check
/**
 * Language of the app (interface): English by default, French to choose
 * (Réglages → Affichage). First launch: French when the phone / PC is set in
 * French, English otherwise.
 *
 * Every visible text is a stable key: t('domaine.cle', { n }), French in src/i18n/fr/<domaine>.js
 * and English in src/i18n/en/<domaine>.js (tests/i18n.test.mjs: same keys, same shapes).
 * Changing the language reloads the app: every text, constants included, is
 * read again in the new language. Card names and texts follow the language
 * (cardLocale, same stored key), the « Affichage » option still changes them.
 * Leaf module (imports only the dictionaries and uiLang.js): any file may import it.
 */
import FR_KEYS from '../i18n/fr/index.js';
import EN_KEYS from '../i18n/en/index.js';
import { detectLang, LANG_KEY, DISPLAY_FRENCH_KEY } from './uiLang.js';

export const LANGUAGES = [['en', 'English'], ['fr', 'Français']];

let lang = detectLang();
if (typeof document !== 'undefined') document.documentElement.lang = lang;
// PC app: its own dialogs and messages follow the language too (electron/i18n.cjs)
try { globalThis.window?.riftboundDesktop?.setLang?.(lang); } catch { /* not the PC app */ }

/** 'en' or 'fr'. */
export const getLang = () => lang;
/** Locale for dates and numbers. */
export const locale = () => (lang === 'fr' ? 'fr-FR' : 'en-GB');

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : s);

const rules = {};
const pluralRules = () => (rules[lang] ||= new Intl.PluralRules(locale()));

/**
 * The text of a stable key ('domain.key') in the app's language, `{name}` values filled from `vars`.
 * A plural text is { one, other }: the form comes from `vars.n` (Intl.PluralRules: French 0 and 1 are singular).
 * Missing English → the French source; unknown key → the key itself (visible, caught by tests).
 */
export function t(key, vars) {
  const v = lang === 'fr' ? FR_KEYS[key] : (EN_KEYS[key] ?? FR_KEYS[key]);
  if (v === undefined) return key;
  if (typeof v === 'string') return fill(v, vars);
  const raw = vars?.n ?? vars?.count ?? 0; // a formatted number (« 1 234 ») still picks the right form
  const num = typeof raw === 'number' ? raw : Number(String(raw).replace(/[\s.,\u00a0\u202f]/g, ''));
  return fill(v[pluralRules().select(num)] ?? v.other, vars);
}

/** Date in the language of the app (Intl). */
/** @param {Date|number|string} d @param {Intl.DateTimeFormatOptions} [opts] */
export const fmtDate = (d, opts = { dateStyle: 'medium' }) => new Intl.DateTimeFormat(locale(), opts).format(d instanceof Date ? d : new Date(d));
/** Amount in the language of the app (Intl), euros by default. */
export const fmtPrice = (n, currency = 'EUR', opts) => new Intl.NumberFormat(locale(), { style: 'currency', currency, ...opts }).format(n);

/** Changes the language (and the card language with it), then reloads the app. */
export function setLang(next, { reload = true } = {}) {
  if (next !== 'en' && next !== 'fr') return;
  try { localStorage.setItem(LANG_KEY, next); } catch { /* storage unavailable */ }
  try { localStorage.setItem(DISPLAY_FRENCH_KEY, next === 'fr' ? '1' : '0'); } catch { /* storage unavailable */ }
  lang = next;
  if (reload && typeof window !== 'undefined') window.location.reload();
}
