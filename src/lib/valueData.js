// @ts-check
import { priceInfo, priceRef, stacksValue, priceChange } from './prices.js';
import { sealedTotals } from './sealed.js';
import { gradedValue, gradeLabel, gradeKey } from './grading.js';

/**
 * Value of the collection from the Cardmarket prices — shared by the phone
 * (ValueView) and the PC (desktop/pages/ValuePage), through useValueData.
 *
 * total   { value, priced, unpriced, estimated }
 * week    { diff (€), pct } change over 7 days of the cards owned (own price history only)
 * up/down biggest 7-day moves (cards worth ≥ 0.50 €), 8 each
 * all     one entry per card and finish { key, cardData, foil, promo, v (€ total), n (copies),
 *         unit, estimated (key of ESTIMATE_LABEL or null), ch (% 7 d or null),
 *         paid (€ paid for this line, null when no copy has one), paidN (copies concerned),
 *         gain (€ unit × paidN − paid, null when unit or paid is unknown) }, most valuable first;
 *         cards without any price are kept too (unit: null, v: 0), at the end
 * sealed / totalWithSealed: sealed products (sealed.js, manual value), a line apart from `total`
 * sets    value per set
 * graded copies (grading.js): a manual price (grade.value) replaces the Cardmarket one, in `total` and in
 *         the lines (one line per grade, `grade` = « PSA 10 » badge text, never « ≈ » nor a 7-day change)
 * plusValueSets  per set { set, name, investi, valeur, plusValue, nbCopiesAvecPrix } (copies with a purchase
 *         price), most plus-value first; plusValueTotal: the same for the whole collection
 * paid / paidValue / paidCopies: purchase prices entered, for the copies that have a price;
 * paidUnpriced: copies with a purchase price but no Cardmarket price (left out of the comparison)
 */
export function valueData(prices, scannedCards, ref = priceRef(), sealedItems = []) {
  // graded copies with a manual price are valued apart: their price replaces Cardmarket's
  const manual = scannedCards.filter(s => gradedValue(s.grade) != null);
  const total = stacksValue(prices, manual.length ? scannedCards.filter(s => gradedValue(s.grade) == null) : scannedCards, ref);
  for (const s of manual) { total.value += gradedValue(s.grade) * s.quantity; total.priced += s.quantity; }
  total.value = Math.round(total.value * 100) / 100;
  const pv = new Map();
  const pvAdd = (map, k, name, invested, value, n) => {
    const e = map.get(k) || { set: k, name, investi: 0, valeur: 0, plusValue: 0, nbCopiesAvecPrix: 0 };
    e.investi += invested; e.valeur += value; e.nbCopiesAvecPrix += n; e.plusValue = e.valeur - e.investi;
    map.set(k, e);
  };
  const pvTotal = { investi: 0, valeur: 0, plusValue: 0, nbCopiesAvecPrix: 0 };
  const byKey = new Map();
  const bySet = new Map();
  let before = 0; let now = 0;
  let paid = 0; let paidValue = 0; let paidCopies = 0; let paidUnpriced = 0;
  for (const s of scannedCards) {
    const gv = gradedValue(s.grade);
    const info = gv != null ? { value: gv, estimated: null } : priceInfo(prices, s.cardData.id, s.foil, ref, s.promo);
    const gk = gradeKey(s.grade);
    const key = `${s.cardData.id}|${s.foil ? 1 : 0}|${s.promo ? 1 : 0}${gk ? `|g:${gk}` : ''}`;
    const ch = s.promo || gv != null ? null : priceChange(prices, s.cardData.id, 7, ref, !!s.foil);
    const cur = byKey.get(key) || { key, cardData: s.cardData, foil: !!s.foil, promo: !!s.promo, v: 0, n: 0, unit: info.value, estimated: info.estimated, ch, paid: null, paidN: 0, grade: gk ? gradeLabel(s.grade) : null };
    const v = (info.value ?? 0) * s.quantity;
    cur.v += v; cur.n += s.quantity;
    if (s.paid) {
      if (info.value == null) paidUnpriced += s.quantity;
      else {
        paid += s.paid * s.quantity; paidValue += info.value * s.quantity; paidCopies += s.quantity;
        cur.paid = (cur.paid ?? 0) + s.paid * s.quantity; cur.paidN += s.quantity;
        pvAdd(pv, s.cardData.set, s.cardData.setName, s.paid * s.quantity, info.value * s.quantity, s.quantity);
        pvTotal.investi += s.paid * s.quantity; pvTotal.valeur += info.value * s.quantity; pvTotal.nbCopiesAvecPrix += s.quantity;
      }
    }
    byKey.set(key, cur);
    if (info.value == null) continue;
    const st = bySet.get(s.cardData.set) || { set: s.cardData.set, name: s.cardData.setName, v: 0, n: 0 };
    st.v += v; st.n += s.quantity;
    bySet.set(s.cardData.set, st);
    if (ch != null) { now += v; before += v / (1 + ch / 100); }
  }
  const all = [...byKey.values()];
  for (const r of all) r.gain = r.unit != null && r.paid != null ? r.unit * r.paidN - r.paid : null;
  all.sort((a, b) => b.v - a.v);
  const moves = all.filter(c => c.ch != null && (c.unit || 0) >= 0.5);
  return {
    total,
    sealed: sealedTotals(sealedItems, prices),
    totalWithSealed: Math.round((total.value + sealedTotals(sealedItems, prices).value) * 100) / 100,
    week: before > 0 ? { diff: now - before, pct: ((now - before) / before) * 100 } : null,
    up: moves.filter(c => c.ch > 0).sort((a, b) => b.ch - a.ch).slice(0, 8),
    down: moves.filter(c => c.ch < 0).sort((a, b) => a.ch - b.ch).slice(0, 8),
    paid, paidValue, paidCopies, paidUnpriced,
    plusValueSets: [...pv.values()].sort((a, b) => b.plusValue - a.plusValue),
    plusValueTotal: { ...pvTotal, plusValue: pvTotal.valeur - pvTotal.investi },
    all,
    sets: [...bySet.values()].sort((a, b) => b.v - a.v),
  };
}
