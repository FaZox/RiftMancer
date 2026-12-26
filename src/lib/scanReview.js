// @ts-check
/**
 * Scan en rafale (lot L8) : répartition des cartes scannées en trois groupes
 * et file « à revoir », en logique pure (sans React).
 *   - sure  : acceptée automatiquement (le moteur a dépassé ses seuils : result.accepted) ;
 *   - doubt : file à revoir (reconnue mais sous les seuils de scanRules / du catalogue) ;
 *   - fail  : non reconnue.
 */

/** Groupe d'un résultat de scan : 'sure' | 'doubt' | 'fail'. */
export function classifyScan(result) {
  if (!result || !result.matched || !result.cardData) return 'fail';
  return result.accepted === false || result.level === 'uncertain' ? 'doubt' : 'sure';
}

/** Les n meilleurs candidats d'un résultat douteux (meilleur d'abord, sans doublon). */
export function topCandidates(result, n = 3) {
  const list = result?.candidates?.length ? result.candidates : (result?.cardData ? [{ cardData: result.cardData, similarity: result.similarity }] : []);
  const seen = new Set();
  return list.filter(c => c?.cardData && !seen.has(c.cardData.id) && seen.add(c.cardData.id)).slice(0, n);
}

/** Nouvelle entrée de la file à revoir. `thumb` : photo (data URL) ou null. */
export function makeReviewItem(group, result, thumb = null, at = Date.now()) {
  return { id: `${at}-${Math.random().toString(36).slice(2, 7)}`, group, at, thumb, candidates: group === 'doubt' ? topCandidates(result, 3) : [], result: null };
}

/** Retire une entrée de la file (choisie ou écartée). */
export function removeItem(queue, id) { return queue.filter(i => i.id !== id); }

/** Position à sélectionner après le retrait de l'entrée `index` (reste dans les bornes). */
export function nextIndex(length, index) { return length <= 1 ? 0 : Math.min(index, length - 2); }

/** « Tout accepter » : le premier candidat de chaque carte douteuse ; les non reconnues n'ont pas de candidat. */
export function acceptAllPlan(queue) {
  const accept = queue.filter(i => i.candidates.length).map(i => ({ id: i.id, cardData: i.candidates[0].cardData }));
  return { accept, skipped: queue.length - accept.length };
}

/** Taux reconnu sans intervention (0..1) : sûres / (sûres + doutes + échecs). */
export function recognitionRate({ sure = 0, doubt = 0, fail = 0 } = {}) {
  const total = sure + doubt + fail;
  return total ? sure / total : 0;
}

/** Résumé du lot : ajoutées (sûres + corrigées), corrigées à la main, écartées, taux sans intervention. */
export function reviewSummary({ sure = 0, doubt = 0, fail = 0, corrected = 0, discarded = 0 } = {}) {
  return { added: sure + corrected, corrected, discarded, rate: recognitionRate({ sure, doubt, fail }), total: sure + doubt + fail };
}
