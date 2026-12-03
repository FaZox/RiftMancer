import React from 'react';

import { LayoutGrid, Swords, ScanLine, GalleryVerticalEnd, BarChart3, MoreHorizontal, Shield, Timer, Trophy } from 'lucide-react';

import { useNeedsAttention } from '../lib/attention.js';

import { tx } from '../lib/i18n.js';

// Design Hextech mobile (maquette mobile-reference.html .tabbar) côté Collection : onglets en
// hexagones, actif doré, Scanner = gros hexagone doré qui dépasse. Côté Jeux (identité Arène,
// PLAN-jeux-arene.md § 4) : fond noir, libellés en capitales, actif = parallélogramme cyan,
// Table = bouton central. La bascule d'univers est dans la barre du haut (UniverseTopBar),
// « Plus » est dans les deux barres (PLAN-mobile-univers.md § 1).

export const TABS = {
  collection: [
    { id: 'collection', label: tx('Collection'), icon: LayoutGrid },
    { id: 'cards', label: tx('Cartes'), icon: GalleryVerticalEnd },
    { id: 'scan', label: tx('Scanner'), icon: ScanLine, center: true },
    { id: 'value', label: tx('Valeur'), icon: BarChart3 },
    { id: 'more', label: tx('Plus'), icon: MoreHorizontal },
  ],
  jeux: [
    { id: 'qg', label: tx('QG'), icon: Shield },
    { id: 'decks', label: tx('Decks'), icon: Swords },
    { id: 'table', label: tx('Table'), icon: Timer, center: true },
    { id: 'matches', label: tx('Matchs'), icon: Trophy },
    { id: 'more', label: tx('Plus'), icon: MoreHorizontal },
  ],
};

export default function BottomTabBar({ activeTab, onTabChange, scannedCount, universe = 'collection' }) {
  const attention = useNeedsAttention();
  const tabs = TABS[universe] || TABS.collection;
  return (
    <nav aria-label={tx('Navigation principale')} className="tabbar">
      {tabs.map(({ id, label, icon: Icon, center }) => {
        const isActive = activeTab === id;
        if (center) {
          return (
            <button key={id} type="button" onClick={() => onTabChange(id)} aria-current={isActive ? 'page' : undefined} aria-label={label}>
              <span className="scanb"><Icon /></span>
            </button>
          );
        }
        return (
          <button key={id} type="button" onClick={() => onTabChange(id)} aria-current={isActive ? 'page' : undefined} className={isActive ? 'on' : undefined}>
            <span className="hx"><Icon /></span>
            <span className="truncate max-w-full">{label}</span>
            {id === 'more' && attention && <i className="dot" aria-label={tx('À voir dans Réglages')} />}
            {id === 'collection' && scannedCount > 0 && (
              <i className="cnt">{scannedCount > 999 ? '999+' : scannedCount}</i>
            )}
          </button>
        );
      })}
    </nav>
  );
}
