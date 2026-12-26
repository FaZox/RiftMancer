// @ts-check
import { t } from './i18n.js';
import { tabsFor } from './universe.js';
import { navLabel } from './navLabels.js';

/**
 * Mêmes onglets, mêmes noms et aucune page verrouillée en Compétition et Entre amis :
 * le mode ne change que le niveau de détail des pages (et l'onglet « Compétition » de Jouer).
 * PC : Accueil · Jouer · Decks · Cercle · Méta (+ Plus = Légendes, Actus, Règles).
 * Téléphone : Accueil · Decks · Table (central) · Jouer · Méta · Plus (Cercle, Règles, Réglages).
 * « jouer » et « meta » sont des hubs : les anciens identifiants de page restent des alias.
 */
export const GAME_GROUPS = {
  jouer: ['matches', 'tournois', 'compet'],
  meta: ['meta', 'legendes', 'actus'],
};
export const HUB_PAGES = [...GAME_GROUPS.jouer, ...GAME_GROUPS.meta];

/** Onglet de barre qui contient cette page (« matches » → « jouer »). */
export function gameTabOf(pageId) {
  for (const [tab, pages] of Object.entries(GAME_GROUPS)) if (pages.includes(pageId)) return tab;
  return pageId;
}

const lastSub = {};
/** Page à ouvrir quand on touche un onglet de la barre (le dernier sous-onglet vu pour un hub). */
export function gameTabTarget(tabId, activePage) {
  const pages = GAME_GROUPS[tabId];
  if (!pages) return tabId;
  if (pages.includes(activePage)) lastSub[tabId] = activePage;
  return lastSub[tabId] || pages[0];
}
export function rememberGamePage(pageId) {
  const tab = gameTabOf(pageId);
  if (GAME_GROUPS[tab]) lastSub[tab] = pageId;
}

const MORE_PC = ['legendes', 'actus', 'codex'];
const MORE_MOBILE = ['cercle', 'codex']; // seulement des pages que la liste « Plus » sait afficher

/** Barre principale (5 entrées, voir `tabsFor`) + contenu de « Plus », identiques dans les deux modes. */
export function gameNavigation(style, activeId, capacity = 6, { mobile = false } = {}) {
  const more = (mobile ? MORE_MOBILE : MORE_PC).slice();
  return { primary: tabsFor('jeux', style, mobile), more, moreActive: more.includes(activeId) || activeId === 'more' };
}

/** Libellé d'une entrée de la barre Jeux. */
export function gameRouteLabel(id, style = 'compet') {
  const themed = navLabel(id, style);
  if (themed) return themed;
  if (id === 'decks') return t('nav.decks');
  if (id === 'jouer') return t('nav.jouer');
  if (id === 'table') return t('nav.table');
  if (id === 'matches') return t('nav.matchs');
  if (id === 'tournois') return t('nav.tournois');
  if (id === 'compet') return t('nav.competition');
  if (id === 'legendes') return t('nav.legendes');
  if (id === 'actus') return t('commun.actus');
}
