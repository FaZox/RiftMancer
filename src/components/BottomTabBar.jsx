import React from 'react';

import { LayoutGrid, Swords, ScanLine, GalleryVerticalEnd, BarChart3, MoreHorizontal, Shield, Timer, Trophy } from 'lucide-react';

import { useNeedsAttention } from '../lib/attention.js';

import { t } from '../lib/i18n.js';
import { gameNavigation, gameRouteLabel, gameTabOf, gameTabTarget } from '../lib/gameNavigation.js';

// Design Hextech mobile (maquette mobile-reference.html .tabbar) côté Collection : onglets en
// hexagones, actif doré, Scanner = gros hexagone doré qui dépasse. Côté Jeux (identité Arène,
// PLAN-jeux-arene.md § 4) : fond noir, libellés en capitales, actif = parallélogramme cyan,
// Table = bouton central. La bascule d'univers est dans la barre du haut (UniverseTopBar),
// « Plus » est dans les deux barres (PLAN-mobile-univers.md § 1).

export const TABS = {
  collection: [
    { id: 'collection', label: t('nav.collection'), icon: LayoutGrid },
    { id: 'cards', label: t('nav.cartes'), icon: GalleryVerticalEnd },
    { id: 'scan', label: t('nav.scanner'), icon: ScanLine, center: true },
    { id: 'value', label: t('nav.valeur'), icon: BarChart3 },
    { id: 'more', label: t('commun.plus'), icon: MoreHorizontal },
  ],
  jeux: [
    { id: 'qg', label: t('nav.accueil'), icon: Shield },
    { id: 'decks', label: t('nav.decks'), icon: Swords },
    { id: 'table', label: t('nav.table'), icon: Timer, center: true },
    { id: 'jouer', label: t('nav.jouer'), icon: Trophy },
    { id: 'meta', label: t('nav.meta'), icon: BarChart3 },
    { id: 'more', label: t('commun.plus'), icon: MoreHorizontal },
  ],
};

export default function BottomTabBar({ activeTab, onTabChange, scannedCount, universe = 'collection', playStyle = 'amis' }) {
  const attention = useNeedsAttention();
  const { primary } = gameNavigation(playStyle, activeTab, 5, { mobile: true });
  const tabs = universe === 'jeux' ? [...primary, 'more'].map(id => {
    const tab = TABS.jeux.find(t => t.id === id);
    const label = gameRouteLabel(id, playStyle);
    return label ? { ...tab, label, sub: undefined } : tab;
  }) : TABS.collection;
  return (
    <nav aria-label={t('collection.navigation_principale')} className="tabbar">
      {tabs.map(({ id, label, sub, icon: Icon, center }) => {
        const isActive = (universe === 'jeux' ? gameTabOf(activeTab) : activeTab) === id;
        const go = () => {
          const to = universe === 'jeux' ? gameTabTarget(id, activeTab) : id;
          onTabChange(to === 'compet' && playStyle !== 'compet' ? 'matches' : to); // onglet du mode Compétition
        };
        if (center) {
          return (
            <button key={id} type="button" onClick={go} aria-current={isActive ? 'page' : undefined} aria-label={label}>
              <span className="scanb"><Icon /></span>
            </button>
          );
        }
        return (
          <button key={id} type="button" onClick={go} aria-current={isActive ? 'page' : undefined} className={isActive ? 'on' : undefined}>
            <span className="hx"><Icon /></span>
            <span className="truncate max-w-full">{label}</span>
            {sub && <small>{sub}</small>}
            {id === 'more' && attention && <i className="dot" aria-label={t('nav.a_voir_dans_reglages')} />}
            {id === 'collection' && scannedCount > 0 && (
              <i className="cnt">{scannedCount > 999 ? '999+' : scannedCount}</i>
            )}
          </button>
        );
      })}
    </nav>
  );
}
