import { useMemo } from 'react';

import { collectionSummary, localDay } from '../lib/collectionStats.js';
import { allCards } from '../lib/catalog.js';
import { usePrices, stacksValue, valueHistory } from '../lib/prices.js';

/**
 * Résumé de la collection (nombre de cartes, différentes, valeur, % complète,
 * ajouts de la semaine, variation depuis lundi) — mêmes calculs que la Salle du
 * trésor (collectionStats.js). Utilisé par la barre d'état PC (PLAN-collection-ecrin.md § 2.2).
 */
export default function useCollectionSummary({ scannedCards, copies, ready = true }) {
  const { prices, history } = usePrices();
  const catalogSize = useMemo(() => (ready ? allCards().length : 0), [ready]);
  const pts = useMemo(() => valueHistory(history).slice(-30), [history]);
  const value = useMemo(() => (prices ? stacksValue(prices, scannedCards).value : 0), [prices, scannedCards]);
  return useMemo(() => ({
    ...collectionSummary(scannedCards, {
      catalogSize,
      value,
      copies,
      valueAt: pts.length
        ? (t) => { const day = localDay(t); let v = null; for (const p of pts) if (p.d <= day) v = p.v; return v; }
        : null,
    }),
    hasPrices: !!prices,
  }), [scannedCards, catalogSize, value, copies, pts, prices]);
}
