// @ts-check
/**
 * Ouvrir la fiche « Conseils » d'une Légende depuis n'importe quelle page :
 * un seul hôte par interface (LegendTipsHost) s'abonne ici.
 */
let host = null;

/** openLegendTips(legendId, { deckId, mine, tab }) — legendId = carte Légende du catalogue. */
export function openLegendTips(legendId, opts = {}) {
  if (legendId) host?.({ legendId, ...opts });
}

export function onLegendTips(fn) {
  host = fn;
  return () => { if (host === fn) host = null; };
}
