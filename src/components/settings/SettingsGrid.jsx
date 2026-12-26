import React from 'react';

import SettingsHex from './SettingsHex.jsx';
import { SECTION_KEYWORDS } from './sectionList.js';
import { normText } from '../../lib/valueView.js';
import { t } from '../../lib/i18n.js';

/**
 * La grille d'hexagones des sections + la recherche : le texte cherché porte sur
 * le nom de la section, sa ligne d'état et ses mots-clés (SECTION_KEYWORDS) —
 * pas sur tout le contenu. `query` est porté par la page (champ de recherche).
 */
/** Les sections qui correspondent à la recherche (nom, ligne d'état, mots-clés). */
export function filterSections(sections, status, query = '') {
  const q = normText(query.trim());
  return sections.filter(s =>
    !q || normText(`${s.label} ${status[s.id] || ''} ${SECTION_KEYWORDS[s.id] || ''}`).includes(q));
}

export default function SettingsGrid({ sections, status, tone, open, onOpen, query = '' }) {
  const keep = filterSections(sections, status, query);
  if (keep.length === 0) {
    return <p className="col-span-full py-10 text-center text-rift-500">{t('reglages.aucun_reglage_ne_correspond')}</p>;
  }
  return keep.map(s => (
    <SettingsHex key={s.id} s={s} status={status[s.id]} tone={tone[s.id]} open={open === s.id} onClick={() => onOpen(s.id)} />
  ));
}
