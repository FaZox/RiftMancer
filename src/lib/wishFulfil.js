// @ts-check
/**
 * Souhaits comblés par un ajout de cartes : renvoie les cardId dont la quantité
 * possédée après l'ajout atteint la quantité voulue (le souhait peut être retiré).
 * entries : [{ cardId, quantity }] ; owned : Map cardId → exemplaires avant l'ajout ;
 * wishes : [{ cardId, quantity, deleted }].
 */
export function fulfilledWishes(entries, owned, wishes) {
  const added = new Map();
  for (const e of entries || []) if (e?.cardId) added.set(e.cardId, (added.get(e.cardId) || 0) + Math.max(1, e.quantity | 0));
  const out = [];
  for (const w of wishes || []) {
    if (w.deleted || !(w.quantity > 0) || !added.has(w.cardId)) continue;
    if ((owned.get(w.cardId) || 0) + added.get(w.cardId) >= w.quantity) out.push(w.cardId);
  }
  return out;
}
