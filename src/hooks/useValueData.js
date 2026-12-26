import { useMemo } from 'react';
import { usePrices } from '../lib/prices.js';
import { valueData } from '../lib/valueData.js';
import useRecords from './useRecords.js';

/** Value of the collection (see lib/valueData.js); data is null until prices exist. */
export default function useValueData(scannedCards) {
  const { prices, history } = usePrices();
  const { items: sealedItems } = useRecords('sealed');
  const data = useMemo(() => (prices ? valueData(prices, scannedCards, undefined, sealedItems) : null), [prices, scannedCards, sealedItems]);
  return { prices, history, data };
}
