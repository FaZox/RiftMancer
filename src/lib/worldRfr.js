// @ts-check
/** Décodage des codes de deck riftboundfrance (split out of worldParsers.js, qui le ré-exporte). */

// ─── Code deck riftboundfrance → deck de l'app (SPEC § 2.4, mapping prouvé sur fixture) ──

/**
 * Parse le code décodé d'une decklist rfr : « L:ven-155-166|C:ven-113-166|M:….2,…|R:…|B:…|S:… »
 * → { legend: [{id,qty}], champion, main, rune, battlefield, side }. `id` = id catalogue
 * en minuscules (« ven-155-166 »), quantité après un point (absente = 1).
 */
export function rfrCodeToEntries(code) {
  const out = { legend: [], champion: [], main: [], rune: [], battlefield: [], side: [] };
  const secMap = { L: 'legend', C: 'champion', M: 'main', R: 'rune', B: 'battlefield', S: 'side' };
  for (const part of String(code || '').split('|')) {
    const sec = secMap[part[0]];
    if (!sec || part.length < 2) continue;
    for (const item of part.slice(2).split(',')) {
      const m = /^([a-z]+)-(\d+)([a-z*])?-(\d+)(?:\.(\d+))?$/.exec(item.trim());
      if (!m) continue;
      out[sec].push({ id: `${m[1]}-${m[2]}${m[3] || ''}-${m[4]}`, qty: Number(m[5] || 1) });
    }
  }
  return out;
}

/**
 * id rfr → id catalogue de l'app. L'id minuscule correspond directement (« ven-155-166 »).
 * Repli des promos « opp-042b-298 » (absentes du catalogue) : set ogn, puis sans variante,
 * puis variante « a ». null si rien ne correspond. `has` = (cardId) => bool.
 */
export function rfrIdToCardId(id, has) {
  if (has(id)) return id;
  let m = /^opp-(\d+)([a-z*])?-(\d+)$/.exec(id);
  if (m) {
    for (const cand of [`ogn-${m[1]}${m[2] || ''}-${m[3]}`, `ogn-${m[1]}-${m[3]}`, `ogn-${m[1]}a-${m[3]}`]) {
      if (has(cand)) return cand;
    }
    return null;
  }
  m = /^([a-z]+)-(\d+)([a-z])-(\d+)$/.exec(id);
  if (m) {
    for (const cand of [`${m[1]}-${m[2]}-${m[4]}`, `${m[1]}-${m[2]}a-${m[4]}`]) {
      if (has(cand)) return cand;
    }
  }
  return null;
}

/**
 * Code rfr décodé → deck de l'app { legendId, championId, cards: [{ cardId, quantity, zone }] }.
 * `getCard` = (cardId) => card | null (getMatcher().getCardData). Les cartes inconnues sont ignorées.
 */
export function rfrCodeToDeck(code, getCard) {
  const has = (id) => !!getCard(id);
  const e = rfrCodeToEntries(code);
  const pick = (list, zone) => list
    .map(x => ({ cardId: rfrIdToCardId(x.id, has), qty: x.qty }))
    .filter(x => x.cardId)
    .map(x => ({ cardId: x.cardId, quantity: x.qty, ...(zone ? { zone } : {}) }));
  const legend = pick(e.legend)[0] || null;
  const champion = pick(e.champion)[0] || null;
  const main = pick(e.main, 'main');
  // The RFR code lists the chosen champion separately from the other main cards.
  if (champion) {
    const same = main.find(slot => slot.cardId === champion.cardId);
    if (same) same.quantity++;
    else main.unshift({ cardId: champion.cardId, quantity: 1, zone: 'main' });
  }
  return {
    legendId: legend?.cardId || null,
    championId: champion?.cardId || null,
    cards: [...main, ...pick(e.rune, 'rune'), ...pick(e.battlefield, 'battlefield'), ...pick(e.side, 'side')],
  };
}

