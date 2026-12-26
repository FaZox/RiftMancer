// @ts-check
import { t } from './i18n.js';

/** Checklist de l'onglet « Préparer » : des paires [texte, fait]. */
export function prepChecklist(deck, legal) {
  return [
    [deck ? t('decks.deck_enregistre_et_legal', { name: deck.name }) : t('decks.creer_un_deck_d_abord'), Boolean(deck && legal)],
    [t('decks.feuille_de_deck_pdf_imprimee'), false],
    [t('decks.sleeves_60_10'), false],
    [t('decks.des_et_compteurs'), false],
  ];
}
