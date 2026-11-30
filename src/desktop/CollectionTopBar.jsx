import React, { useLayoutEffect, useRef, useState } from 'react';
import { Search, HelpCircle, Settings, ScanLine } from 'lucide-react';

import { requestHelp } from '../lib/help.js';
import { tx } from '../lib/i18n.js';

/**
 * Barre du haut de l'univers Collection, PC (PLAN-collection-ecrin.md § 2.1,
 * maquette archive/maquettes/jeux/collection-or.html#A). Remplace la barre latérale :
 * R doré, onglets cabochons (actif doré + gemme qui glisse), recherche Ctrl K,
 * aide, réglages, Scanner, bouton JEUX (Volet).
 */
export const COLLECTION_TABS = [
  ['collection', tx('Collection')],
  ['cards', tx('Cartes')],
  ['wishlist', tx('Souhaits')],
  ['value', tx('Valeur')],
  ['boxes', tx('Boîtes')],
  ['loans', tx('Prêts')],
  ['trades', tx('Échanges')],
];

export default function CollectionTopBar({ page, onChange, counts = {}, onSearch, onSettings, onJeux }) {
  const navRef = useRef(null);
  const [gem, setGem] = useState(null);
  // La petite gemme sous l'onglet actif glisse d'un onglet à l'autre (PLAN § 4.4)
  useLayoutEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector('[aria-current="page"]');
    setGem(el ? el.offsetLeft + el.offsetWidth / 2 : null);
  }, [page]);
  const onKey = (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = COLLECTION_TABS.findIndex(([id]) => id === page);
    const n = COLLECTION_TABS.length;
    const next = COLLECTION_TABS[((i < 0 ? 0 : i) + (e.key === 'ArrowRight' ? 1 : -1) + n) % n][0];
    onChange(next);
    e.preventDefault();
  };
  return (
    <header className="ctop">
      <div className="ctop-brand">
        <span className="ctop-emb" aria-hidden="true"><span>R</span></span>
        <div><b className="rf-foil">RiftMancer</b><small>{tx('Collection')}</small></div>
      </div>
      <nav ref={navRef} className="ctop-tabs" aria-label={tx('Navigation principale')} onKeyDown={onKey}>
        {COLLECTION_TABS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => onChange(id)} aria-current={page === id ? 'page' : undefined}
            className={page === id ? 'on' : undefined}>
            {label}
            {counts[id] > 0 && <span className={`ctop-bd${id === 'wishlist' ? ' wish' : ''}`}>{counts[id] > 9999 ? '9999+' : counts[id]}</span>}
          </button>
        ))}
        {gem != null && <i className="ctop-gem" style={{ left: gem }} aria-hidden="true" />}
      </nav>
      <div className="ctop-right">
        <button type="button" className="ctop-ic" onClick={() => requestHelp('mode')} title={tx('Aide sur cet écran')} aria-label={tx('Aide sur cet écran')}><HelpCircle /></button>
        <button type="button" className={`ctop-ic${page === 'settings' ? ' on' : ''}`} onClick={() => onSettings?.()} title={tx('Réglages')} aria-label={tx('Réglages')}><Settings /></button>
        {onSearch && (
          <button type="button" className="ctop-srch" onClick={onSearch}>
            <Search aria-hidden="true" /><span>{tx('Rechercher…')}</span><kbd>{tx('Ctrl K')}</kbd>
          </button>
        )}
        <button type="button" className={`ctop-scan${page === 'scan' ? ' on' : ''}`} onClick={() => onChange('scan')} title={tx('Scanner')} aria-label={tx('Scanner')}>
          <ScanLine />{counts.scan > 0 && <i className="ctop-scnt">{counts.scan}</i>}
        </button>
        {onJeux && (
          <button type="button" onClick={onJeux} className="jeux-btn ctop-jeux" data-help="universe.switch" title={tx('Passer à l’univers Jeux (Ctrl J)')}>
            <span>{tx('JEUX')}</span>
          </button>
        )}
      </div>
    </header>
  );
}
