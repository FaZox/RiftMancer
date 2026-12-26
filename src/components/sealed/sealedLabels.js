import { t, locale } from '../../lib/i18n.js';
import { sealedSetColor } from '../../lib/sealedCatalog.js';
import { outGroup } from '../../lib/sealedVault.js';

/** « 29 janvier 2027 » à partir de « 2027-01-29 ». */
export const longDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });

const SET_NAME = () => ({
  OGN: t('collection.ch_set_ogn'), OGS: t('collection.ch_set_ogs'), SFD: t('collection.ch_set_sfd'), UNL: t('collection.ch_set_unl'),
  VEN: t('collection.ch_set_ven'), RAD: t('collection.ch_set_rad'), ARC: t('collection.ch_set_arc'),
});
/** Nom d'une extension (ou « Autres » sans code). */
export const setName = (code) => SET_NAME()[code] || code || t('collection.ch_autres');
/** Nom d'un groupe « hors extension » / ancienne collection. */
export const groupName = (key) => ({
  collector: t('collection.ch_g_collector'), worlds: t('collection.ch_g_worlds'), events: t('collection.ch_g_events'),
  vaults: t('collection.ch_g_vaults'), legacy: t('collection.ch_g_legacy'), reckoning: t('collection.ch_g_reckoning'),
}[key] || key);
/** Nom de la famille d'un produit : son extension, sinon son groupe (Legacy, Worlds…). */
export const familyName = (product) => (product.set ? setName(product.set) : groupName(outGroup(product)));
/** Nom (pluriel) d'un type de produit. */
export const typeName = (kind) => ({
  display: t('collection.ch_t_display'), booster: t('collection.ch_t_booster'), deck: t('collection.ch_t_deck'), coffret: t('collection.ch_t_coffret'),
  bundle: t('collection.ch_t_bundle'), kit: t('collection.ch_t_kit'), vault: t('collection.ch_t_vault'),
}[kind] || kind);
/** Titre d'une sous-section d'un chapitre d'extension. */
export const sectionName = (key) => ({
  boosters: t('collection.ch_sec_boosters'), decks: t('collection.ch_sec_decks'), coffrets: t('collection.ch_sec_coffrets'),
}[key] || key);

const GROUP_COLOR = {
  collector: 'rgb(var(--p-gold-400))', worlds: 'rgb(var(--p-cyan-400))', events: 'rgb(var(--p-red-400))', vaults: 'rgb(var(--p-amber-400))',
  legacy: 'rgb(var(--p-slate-300))', reckoning: 'rgb(var(--p-slate-500))',
};
const TYPE_COLOR = {
  display: 'rgb(var(--p-red-400))', booster: 'rgb(var(--p-green-400))', deck: 'rgb(var(--p-cyan-400))', coffret: 'rgb(var(--p-gold-400))',
  bundle: 'rgb(var(--p-cyan-300))', kit: 'rgb(var(--p-pink-500))', vault: 'rgb(var(--p-amber-400))',
};
export const groupColor = (key) => GROUP_COLOR[key] || 'rgb(var(--p-gold-400))';
export const typeColor = (kind) => TYPE_COLOR[kind] || 'rgb(var(--p-gold-400))';
export const setTint = (code) => sealedSetColor(code);
