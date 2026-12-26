/**
 * Wish list: cards you want, with the number of copies wanted.
 * One record per card (id "wish:<cardId>"), synced with the PC like the
 * collection. Removing a card keeps a deleted tombstone for the sync.
 */
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Capacitor } from '@capacitor/core';
import { loadWishlist, loadCopies, putWishlist, onExternalChange } from '../lib/collectionDB.js';
import { usePrices, euro } from '../lib/prices.js';
import { wishAlerts, takeNewWishAlerts } from '../lib/wishAlerts.js';
import { getPrefs } from '../lib/uiPrefs.js';
import { getMatcher } from '../lib/cardMatcher.js';
import { displayName, displayLanguage } from '../lib/cardLocale.js';
import { requestOpen } from '../lib/navRequest.js';
import { t } from '../lib/i18n.js';

/**
 * PC notification of the new wish alerts, once per price update. Silent when the
 * price alerts are off (Réglages → Prix, priceAlertPct = 0).
 */
async function notifyWishAlerts(prices, items) {
  if (Capacitor.isNativePlatform() || !(getPrefs().priceAlertPct > 0)) return;
  const owned = new Map();
  for (const c of await loadCopies()) owned.set(c.cardId, (owned.get(c.cardId) || 0) + 1);
  const fresh = takeNewWishAlerts(wishAlerts(prices, items, { owned: id => owned.get(id) || 0 }));
  if (!fresh.length) return;
  const lines = fresh.slice(0, 3).map((a) => {
    const card = getMatcher().getCardData(a.cardId);
    const name = card ? displayName(card, displayLanguage()) : a.cardId;
    return `${name} · ${a.hit ? t('collection.prix_atteint') : t('collection.en_baisse')}${a.unit != null ? ` (${euro(a.unit)})` : ''}`;
  });
  if (fresh.length > 3) lines.push(`+ ${fresh.length - 3}`);
  try {
    const n = new window.Notification(t('souhaits.alertes_de_souhaits'), { body: lines.join('\n') });
    n.onclick = () => { window.focus?.(); requestOpen({ kind: 'page', id: 'wishlist' }); };
  } catch { /* Notification indisponible */ }
}

export default function useWishlist() {
  const [items, setItems] = useState([]);
  const itemsRef = useRef(items);

  const reload = useCallback(async () => {
    try {
      const loaded = await loadWishlist();
      loaded.sort((a, b) => a.createdAt - b.createdAt);
      itemsRef.current = loaded;
      setItems(loaded);
    } catch (err) {
      console.error('[Wishlist] Load failed:', err);
    }
  }, []);

  useEffect(() => { reload(); return onExternalChange(reload); }, [reload]);

  const { prices } = usePrices();
  const notifiedAt = useRef(null);
  useEffect(() => {
    if (!prices?.updatedAt || !items.length || notifiedAt.current === prices.updatedAt) return;
    notifiedAt.current = prices.updatedAt;
    notifyWishAlerts(prices, items).catch(err => console.error('[Wishlist] Alerts failed:', err));
  }, [prices, items]);

  const byCard = useMemo(() => new Map(items.map(i => [i.cardId, i])), [items]);

  /** Set how many copies of a card you want (0 removes it from the list). */
  const setWanted = useCallback((cardId, quantity) => {
    const now = Date.now();
    const id = `wish:${cardId}`;
    const cur = itemsRef.current.find(i => i.id === id);
    const q = Math.max(0, quantity | 0);
    const rec = q === 0
      ? { ...(cur || { id, cardId, createdAt: now, quantity: 0 }), deleted: true, updatedAt: now }
      : { ...(cur || { id, cardId, createdAt: now }), quantity: q, deleted: false, updatedAt: now };
    const next = itemsRef.current.filter(i => i.id !== id);
    if (q > 0) next.push(rec);
    itemsRef.current = next;
    setItems(next);
    putWishlist([rec]).catch(err => console.error('[Wishlist] Save failed:', err));
  }, []);

  /** Price alert: notify when the Cardmarket price is at or below `maxPrice` (0/null = off). */
  const setMaxPrice = useCallback((cardId, maxPrice) => {
    const id = `wish:${cardId}`;
    const cur = itemsRef.current.find(i => i.id === id);
    if (!cur) return;
    const rec = { ...cur, maxPrice: maxPrice > 0 ? Math.round(maxPrice * 100) / 100 : null, updatedAt: Date.now() };
    const next = itemsRef.current.map(i => (i.id === id ? rec : i));
    itemsRef.current = next;
    setItems(next);
    putWishlist([rec]).catch(err => console.error('[Wishlist] Save failed:', err));
  }, []);

  /** Priority of a wish: 1 (« Un jour ») | 2 (« Bientôt », default) | 3 (« Urgent »). */
  const setPriority = useCallback((cardId, priority) => {
    const id = `wish:${cardId}`;
    const cur = itemsRef.current.find(i => i.id === id);
    if (!cur) return;
    const p = priority === 1 || priority === 3 ? priority : 2;
    const rec = { ...cur, priority: p, updatedAt: Date.now() };
    const next = itemsRef.current.map(i => (i.id === id ? rec : i));
    itemsRef.current = next;
    setItems(next);
    putWishlist([rec]).catch(err => console.error('[Wishlist] Save failed:', err));
  }, []);

  /** Restores a wish record exactly as it was (Undo after « Retirer des souhaits »). */
  const restoreWish = useCallback((record) => {
    if (!record?.id) return;
    const rec = { ...record, deleted: false, updatedAt: Date.now() };
    const next = itemsRef.current.filter(i => i.id !== rec.id);
    next.push(rec);
    itemsRef.current = next;
    setItems(next);
    putWishlist([rec]).catch(err => console.error('[Wishlist] Save failed:', err));
  }, []);

  return { items, byCard, setWanted, setMaxPrice, setPriority, restoreWish };
}
