import { useMemo } from 'react';

import { collectionSummary, valueOnDay, lastDays } from '../lib/collectionStats.js';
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
  const pts = useMemo(() => lastDays(valueHistory(history), 30), [history]);
  const coverage = useMemo(() => (prices ? stacksValue(prices, scannedCards) : null), [prices, scannedCards]);
  const value = coverage?.priced ? coverage.value : null;
  return useMemo(() => ({
    ...collectionSummary(scannedCards, {
      catalogSize,
      value,
      copies,
      valueAt: pts.length
        ? (t) => valueOnDay(pts, t)
        : null,
    }),
    hasPrices: !!prices, coverage,
  }), [scannedCards, catalogSize, value, copies, pts, prices, coverage]);
}
