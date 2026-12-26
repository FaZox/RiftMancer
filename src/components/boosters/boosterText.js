import { t } from '../../lib/i18n.js';

export const TIER_LABEL = {
  token: () => t('boosters.t_token'), rune: () => t('boosters.t_rune'), common: () => t('boosters.t_common'), uncommon: () => t('boosters.t_uncommon'),
  altRune: () => t('boosters.t_altRune'), rare: () => t('boosters.t_rare'), epic: () => t('boosters.t_epic'), alt: () => t('boosters.t_alt'),
  over: () => t('boosters.t_over'), signed: () => t('boosters.t_signed'), ultimate: () => t('boosters.t_ultimate'),
};

/** Rareté d'une carte tirée ; « Commune brillante » pour l'emplacement brillant. */
export const pullLabel = (p) => (p.slot === 'foil' ? t('boosters.brillante', { tier: TIER_LABEL[p.tier]() }) : TIER_LABEL[p.tier]());

/** « 27 % », « 0,42 % », « 0,025 % » selon la taille du nombre. */
export const percent = (p) => t('boosters.pct', { n: (p * 100).toLocaleString(t('boosters.locale'), { maximumSignificantDigits: 2 }) });
