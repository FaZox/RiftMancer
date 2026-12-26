// @ts-check
/**
 * Alertes de la liste de souhaits : prix cible atteint (`maxPrice` du record
 * `wish:`) ou baisse d'au moins 15 % sur 7 jours (historique de la carte).
 * Une alerte n'est signalée qu'une fois ; elle pourra l'être à nouveau si elle
 * disparaît puis revient, ou si le prix cible change.
 */
import { priceAlerts, priceChange, priceInfo, priceRef } from './prices.js';

export const WISH_DROP_PCT = 15;
export const WISH_SEEN_KEY = 'rb.wish.alerts';

/**
 * Souhaits en alerte : [{ cardId, hit, drop, ch, unit, maxPrice }].
 * `owned(cardId)` → copies possédées : un souhait comblé ne déclenche rien.
 */
export function wishAlerts(prices, items, { owned = (...args) => 0, ref = priceRef(), today = Date.now() } = {}) {
  if (!prices) return [];
  const open = (items || []).filter(i => !i.deleted && owned(i.cardId) < i.quantity);
  const under = new Set(priceAlerts(prices, open).map(i => i.cardId));
  const out = [];
  for (const { cardId, maxPrice } of open) {
    const ch = priceChange(prices, cardId, 7, ref, false, today);
    const drop = ch != null && ch <= -WISH_DROP_PCT;
    const hit = under.has(cardId);
    if (!hit && !drop) continue;
    out.push({ cardId, hit, drop, ch, unit: priceInfo(prices, cardId, false, ref).value, maxPrice: maxPrice > 0 ? maxPrice : null });
  }
  return out;
}

/** Pastilles d'une ligne du Grand livre (ligne de `wishRows`). */
export function rowAlert(row) {
  return { hit: !!row.hit, drop: !row.done && row.ch7 != null && row.ch7 <= -WISH_DROP_PCT };
}

export const hasRowAlert = (row) => { const a = rowAlert(row); return a.hit || a.drop; };

const keysOf = (a) => [
  ...(a.hit ? [`${a.cardId}:hit:${a.maxPrice}`] : []),
  ...(a.drop ? [`${a.cardId}:drop`] : []),
];

/** Les alertes pas encore signalées ; mémorise celles en cours. */
export function takeNewWishAlerts(alerts, storage = globalThis.localStorage) {
  let seen = [];
  try { const v = JSON.parse(storage?.getItem(WISH_SEEN_KEY) || '[]'); if (Array.isArray(v)) seen = v; } catch { /* illisible */ }
  const fresh = alerts.filter(a => keysOf(a).some(k => !seen.includes(k)));
  try { storage?.setItem(WISH_SEEN_KEY, JSON.stringify(alerts.flatMap(keysOf))); } catch { /* ignore */ }
  return fresh;
}
