import { useState, useEffect, useCallback, useRef } from 'react';
import { clearScanSource } from '../../lib/scanSource.js';
import { installBackButton, setBackFallback } from '../../lib/backButton.js';
import { readUniverse, writeUniverse, readLastTab, writeLastTab, tabUniverse, normalizeUniverse } from '../../lib/universe.js';

/** Universe (collection / jeux), active tab and Android back-button fallback. */
export default function useNavigationState() {
  // UI
  // Deux univers (PLAN-jeux-arene.md, lot 1) : 'collection' (design actuel) et
  // 'jeux' (Arène). Mémorisés : l'univers actif et le dernier onglet de chaque
  // univers, pour rouvrir l'app là où on était.
  const [universe, setUniverseState] = useState(() => readUniverse());
  const universeRef = useRef(universe);
  universeRef.current = universe;
  const setUniverse = useCallback((u) => {
    const nu = normalizeUniverse(u);
    writeUniverse(nu);
    setUniverseState(nu);
  }, []);
  // Onglet de départ : le dernier vu dans l'univers actif (téléphone : Scanner, PC : Collection ; univers Jeux : QG)
  const [activeTab, setActiveTab] = useState(() => {
    const u = readUniverse();
    return readLastTab(u) || (u === 'jeux' ? 'qg' : 'scan');
  });
  // Chaque onglet vu est mémorisé dans son univers (pour y revenir en rebasculant)
  useEffect(() => {
    const u = tabUniverse(activeTab);
    if (u) writeLastTab(u, activeTab);
  }, [activeTab]);
  // Android back button: open layers close first (useBackHandler), then
  // any secondary page goes back to the home tab of the current universe
  // (PLAN-mobile-univers.md § 1); from the home tab, the app leaves.
  // L7 : la source « ouverture de … » ne survit pas à la sortie du scanner
  useEffect(() => { if (activeTab !== 'scan') clearScanSource(); }, [activeTab]);
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  useEffect(() => {
    installBackButton();
    setBackFallback(() => {
      const home = universeRef.current === 'jeux' ? 'qg' : 'collection';
      if (activeTabRef.current === home) return false;
      setActiveTab(home);
      return true;
    });
  }, []);
  return { universe, universeRef, setUniverse, activeTab, setActiveTab, activeTabRef };
}
