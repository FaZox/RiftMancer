// Logique pure de VirtualList (testée sans DOM).
export const VIRTUAL_THRESHOLD = 100;

/** Une liste est virtualisée au-delà du seuil (100 éléments). */
export function shouldVirtualize(count, threshold = VIRTUAL_THRESHOLD) {
  return count > threshold;
}

/** Décalage de la liste dans le contenu défilant : position du conteneur − haut du scroller + défilement. */
export function scrollMarginOf(boxTop, scrollerTop, scrollTop) {
  return Math.max(0, boxTop - scrollerTop + scrollTop);
}

/** Nombre de colonnes d'une grille : fixe, ou calculé depuis la largeur disponible. */
export function gridCols(width, minWidth, gap, fixed = 0) {
  if (fixed) return fixed;
  return Math.max(1, Math.floor((width + gap) / (minWidth + gap)));
}

/** Découpe une liste en lignes de `cols` éléments. */
export function chunkRows(items, cols) {
  const rows = [];
  for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
  return rows;
}
