// @ts-check
import { t } from './i18n.js';
import { readPlayStyle } from './playStyle.js';

/**
 * Libellés de navigation. Les onglets de la barre Jeux (Accueil, Cercle, Méta, Règles) portent
 * le même nom dans les deux modes. Les autres écrans gardent un nom simple en « Entre amis »
 * (`amis`) et un nom thématique en « Compétition » (`compet`). Pur, testé dans navLabels.test.mjs.
 */
const NAMES = {
  sceau: [() => t('nav.sceau'), () => t('nav.liste_partagee')],
  planche: [() => t('nav.planche'), () => t('nav.plateau')],
  chronique: [() => t('nav.chronique'), () => t('nav.historique_des_soirees')],
  reliquaire: [() => t('nav.reliquaire'), () => t('nav.fiche_carte')],
  tresor: [() => t('nav.tresor'), () => t('nav.statistiques')],
  bourse: [() => t('nav.bourse_du_cercle'), () => t('nav.prets_entre_amis')],
};

/** Onglets de la barre : un seul nom, quel que soit le mode. */
const TABS = { qg: () => t('nav.accueil'), cercle: () => t('nav.cercle'), meta: () => t('nav.meta'), codex: () => t('nav.regles') };

/** Clés ayant un nom thématique. */
export const THEMED_TABS = Object.keys(NAMES);

const isCompet = (style) => style === 'compet';

/** Nom court d'un onglet (inchangé pour une clé inconnue : `undefined`). */
export function navLabel(tab, style) {
  if (TABS[tab]) return TABS[tab]();
  const n = NAMES[tab];
  if (!n) return undefined;
  return isCompet(style) ? n[0]() : n[1]();
}

/** Sous-titre clair d'un nom thématique (mode compet seulement, sinon ''). */
export function navSub(tab, style) {
  const n = NAMES[tab];
  return n && isCompet(style) ? n[1]() : '';
}

/** Titre de page / infobulle : « Trésor — Statistiques » en compet, « Statistiques » en amis. */
export function pageTitle(tab, style) {
  if (TABS[tab]) return TABS[tab]();
  const n = NAMES[tab];
  if (!n) return undefined;
  return isCompet(style) ? `${n[0]()} — ${n[1]()}` : n[1]();
}

/** Libellé selon le style de jeu enregistré (pour les composants sans prop `playStyle`). */
export const navLabelNow = (tab) => navLabel(tab, readPlayStyle());
