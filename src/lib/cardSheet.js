// @ts-check
/**
 * Quantité souhaitée de l'impression affichée dans une fiche carte (CardReliquary).
 * `byCard` (souhaits indexés par impression) prime sur `wanted` (carte d'origine), sinon le cœur
 * d'une variante reflète la carte d'origine.
 */
export function wantedFor(byCard, wanted, cardId) {
  return byCard ? (byCard.get(cardId)?.quantity || 0) : wanted;
}
