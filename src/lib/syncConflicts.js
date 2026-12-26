// @ts-check
import { t } from './i18n.js';
/**
 * Records modified on both sides between two syncs (lot 3.4, B.6.10): the
 * most recent version was kept; the sync history says so, with the cards' names.
 */
const KIND = { copies: 'carte', wishlist: 'souhait', boxes: t('reglages.boite'), decks: 'deck', people: 'personne', loans: t('reglages.pret'), trades: t('reglages.echange'), matches: 'match', learned: 'exemple appris' };

/** « 2 fiches modifiées des deux côtés : la plus récente a été gardée » */
export function conflictSummary(n) {
  return n > 1
    ? t('reglages.fiches_modifiees_des_deux_cotes_la', { n })
    : t('reglages.1_fiche_modifiee_des_deux_cotes');
}

/**
 * One line per conflict: « Jinx, Rebelle (carte) — version du téléphone gardée ».
 * `cardName(cardId)` gives a card's name (catalog), null when unknown.
 */
export function conflictLine(c, cardName = (...args) => null) {
  const name = (c.cardId && cardName(c.cardId)) || c.name || c.cardId || c.id;
  const kind = KIND[c.collection] || c.collection;
  const kept = c.kept === 'phone' ? t('reglages.version_du_telephone_gardee') : t('reglages.version_du_pc_gardee');
  return `${name} (${kind}${c.deleted ? t('reglages.supprime') : ''}) — ${kept}`;
}
