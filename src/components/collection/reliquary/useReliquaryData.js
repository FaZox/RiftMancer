import { useMemo } from 'react';
import { getMatcher } from '../../../lib/cardMatcher.js';
import { priceEstimate, unitPrice, priceRef } from '../../../lib/prices.js';
import { getLocalizedText, displayName } from '../../../lib/cardLocale.js';
import { printsOf } from '../../../lib/prints.js';
import { rulingsFor } from '../../../lib/rulings.js';
import { DOMAIN_COLORS } from '../../../data/sampleCards.js';

/** Derived data of the Reliquary (owned copies, prices, printings, rulings, domain colours). `cardData` null → `{ cardData: null }`. */
export default function useReliquaryData({ cardId, cardData, stacks, language, prices }) {
  const owned = useMemo(() => stacks.filter(s => s.cardData.id === cardId), [stacks, cardId]);
  if (!cardData) return { owned, cardData: null };
  const name = displayName(cardData, language);
  const text = getLocalizedText(cardData, language);
  const ownedTotal = owned.reduce((n, s) => n + s.quantity, 0);
  const domains =(cardData.domains?.length ? cardData.domains : (cardData.domain ? [cardData.domain] : [])).filter(Boolean);
  const colors = (domains.length ? domains : ['colorless']).map(d => (DOMAIN_COLORS[d] || DOMAIN_COLORS.colorless).hex);
  const ownedValue = prices ? priceEstimate(owned, s => unitPrice(prices, cardId, s.foil, priceRef(), s.promo)) : null;
  const paidStacks = owned.filter(s => s.paid > 0);
  const paidCount = paidStacks.reduce((n, s) => n + s.quantity, 0);
  const paidAvg = paidCount ? paidStacks.reduce((v, s) => v + s.paid * s.quantity, 0) / paidCount : null;
  const paidDate = owned.map(s => s.paidAt).filter(Boolean).sort().at(-1) || null;
  const m = getMatcher();
  const prints = printsOf(cardData, m.cards || []);
  const rulings = rulingsFor(cardData, m.rulings, m.cards || []);
  const rulingsN = rulings?.rulings?.length || 0;
  const mainDomain = domains[0] || 'colorless';
  const dc = colors[0];
  return { cardData, owned, name, text, ownedTotal, domains, colors, ownedValue, paidAvg, paidDate, prints, rulingsN, mainDomain, dc };
}
