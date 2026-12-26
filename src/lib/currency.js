// @ts-check
import { t, locale } from './i18n.js';
import { getPrefs } from './uiPrefs.js';

/**
 * Display currency (Réglages › Devise d'affichage). Prices stay in euros
 * everywhere in the data (Cardmarket, purchase prices, history); only the
 * display is converted, with the ECB daily rate that the PC downloads
 * (electron/prices.cjs, `fx` of prices.json, sent to the phone with the prices).
 * Pure parts: parseEcbXml, convert, formatMoney (tests/currency.test.mjs).
 */
export const CURRENCIES = ['EUR', 'USD', 'GBP', 'CAD'];
export const ECB_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';

/** « <Cube time="2026-12-19"><Cube currency="USD" rate="1.05"/>… » → { date, rates: { USD, GBP, CAD } } or null. */
export function parseEcbXml(xml) {
  const text = String(xml || '');
  const date = /<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(text)?.[1] || null;
  const rates = {};
  for (const m of text.matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) {
    const code = m[1]; const rate = Number(m[2]);
    if (CURRENCIES.includes(code) && code !== 'EUR' && rate > 0) rates[code] = rate;
  }
  return date && Object.keys(rates).length ? { date, rates } : null;
}

/** The currency really used: the chosen one when its rate is known, else EUR. */
export function effectiveCurrency(cur, fx) {
  return cur && cur !== 'EUR' && fx?.rates?.[cur] > 0 ? cur : 'EUR';
}

/** Euros → the currency (unchanged for EUR or an unknown rate). */
export function convert(eur, cur, fx) {
  if (eur == null || !Number.isFinite(eur)) return eur;
  const c = effectiveCurrency(cur, fx);
  return c === 'EUR' ? eur : eur * fx.rates[c];
}

const formats = new Map();
function formatter(cur, digits) {
  const key = `${locale()}|${cur}|${digits ?? ''}`;
  if (!formats.has(key)) {
    formats.set(key, new Intl.NumberFormat(locale(), { style: 'currency', currency: cur, ...(digits != null ? { maximumFractionDigits: digits, minimumFractionDigits: digits } : {}) }));
  }
  return formats.get(key);
}

/** « 12,50 € » / « $13.10 » from an amount in euros. `digits`: fixed decimals (default: the currency's). */
export function formatMoney(eur, { cur = 'EUR', fx = null, digits } = /** @type {any} */ ({})) {
  if (eur == null || !Number.isFinite(eur)) return '—';
  const c = effectiveCurrency(cur, fx);
  return formatter(c, digits).format(convert(eur, c, fx));
}

let rates = null;
/** Called by prices.js when a price table arrives (its `fx`). */
export function setRates(fx) { rates = fx?.rates ? fx : null; }
export function displayCurrency() { return effectiveCurrency(getPrefs().currency, rates); }

/** Amount in euros → text in the display currency (what euro() of prices.js uses). */
export function money(eur, digits) { return formatMoney(eur, { cur: getPrefs().currency, fx: rates, digits }); }

/** Sentence under the prices: always says they are Cardmarket's, converted when the currency is not the euro. */
export function currencyNote() {
  const cur = displayCurrency();
  if (cur === 'EUR') return t('valeur.prix_cardmarket_en_euros');
  return `${t('valeur.prix_cardmarket_converti')} (${cur}, ${t('valeur.taux_bce_du')} ${rates.date})`;
}

/** An amount typed in the display currency → euros (what is stored). */
export function toEuro(amount, cur, fx) {
  const c = effectiveCurrency(cur, fx);
  return c === 'EUR' ? amount : amount / fx.rates[c];
}

/** Symbol of the display currency (« € », « $ »…) for the price fields. */
export function currencySymbol() {
  const cur = displayCurrency();
  const part = new Intl.NumberFormat(locale(), { style: 'currency', currency: cur }).formatToParts(0).find(p => p.type === 'currency');
  return part?.value || cur;
}

/** Euros → the display currency, as a plain number rounded to cents (for a price field). */
export function toDisplay(eur) {
  const v = convert(eur, getPrefs().currency, rates);
  return v == null ? v : Math.round(v * 100) / 100;
}

/** A price field's text (display currency) → euros, or null. */
export function fromDisplay(amount) {
  return toEuro(amount, getPrefs().currency, rates);
}
