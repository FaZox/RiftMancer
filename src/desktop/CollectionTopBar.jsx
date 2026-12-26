import React, { useEffect, useRef, useState } from 'react';
import { Search, Settings, ScanLine, Upload as CloudUpload, Keyboard, Info } from 'lucide-react';

import { t } from '../lib/i18n.js';
import { APP_VERSION } from '../lib/appVersion.js';

/**
 * Barre du haut de l'univers Collection, PC — « onglets gravés » (maquette
 * archive/maquettes/collection/creatif-collection.html#barre). Le médaillon du logo ouvre
 * un menu (Réglages, synchronisation, aide, à propos) ; une seule recherche Ctrl K ;
 * Scanner rond doré, engrenage Réglages, puis bouton JEUX.
 */
export const COLLECTION_TABS = [
  ['collection', t('nav.collection')],
  ['cards', t('nav.cartes')],
  ['wishlist', t('collection.souhaits')],
  ['sealed', t('collection.scelles')],
  ['value', t('nav.valeur')],
  ['loans', t('nav.echanges')],
  ['boxes', t('nav.boites')],
];

const SUBS = {
  collection: () => t('collection.accueil'),
  wishlist: () => t('collection.a_obtenir'),
  boxes: () => t('collection.rangement'),
  sealed: () => t('collection.produits_fermes'),
  loans: () => t('collection.prets_troc'),
};

function subtitle(id, summary) {
  if (id === 'cards' && summary?.total > 0) return summary.total.toLocaleString();
  if (id === 'value' && summary?.value > 0) return `${Math.round(summary.value).toLocaleString()} €`;
  return SUBS[id]?.() || '';
}

export default function CollectionTopBar({ page, onChange, counts = {}, summary, onSearch, onSettings, onHelp, onJeux }) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef(null);
  useEffect(() => {
    if (!menu) return undefined;
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !menuRef.current?.contains(e.target)) setMenu(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [menu]);
  const onKey = (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = COLLECTION_TABS.findIndex(([id]) => id === page);
    const n = COLLECTION_TABS.length;
    onChange(COLLECTION_TABS[((i < 0 ? 0 : i) + (e.key === 'ArrowRight' ? 1 : -1) + n) % n][0]);
    e.preventDefault();
  };
  const pick = (fn) => () => { setMenu(false); fn?.(); };
  return (
    <header className="ctop">
      <div className="ctop-brand" ref={menuRef}>
        <button type="button" className="ctop-emb" aria-haspopup="menu" aria-expanded={menu} title={t('commun.menu')} aria-label={t('commun.menu')} onClick={() => setMenu(m => !m)}>
          <span>R</span>
        </button>
        <div><b className="rf-foil">RiftMancer</b><small>{t('nav.collection')}</small></div>
        {menu && (
          <div className="ctop-menu" role="menu">
            <button type="button" role="menuitem" onClick={pick(() => onSettings?.())}><Settings />{t('nav.reglages')}</button>
            <button type="button" role="menuitem" onClick={pick(() => onSettings?.('sync'))}><CloudUpload />{t('collection.synchroniser_le_telephone')}</button>
            <button type="button" role="menuitem" onClick={pick(onHelp)}><Keyboard />{t('commun.aide_et_raccourcis')}</button>
            <button type="button" role="menuitem" onClick={pick(() => onSettings?.('about'))}><Info />{t('commun.a_propos')} · v{APP_VERSION}</button>
          </div>
        )}
      </div>
      <nav className="ctop-tabs" aria-label={t('collection.navigation_principale')} onKeyDown={onKey}>
        {COLLECTION_TABS.map(([id, label]) => {
          const sub = subtitle(id, summary);
          return (
            <button key={id} type="button" onClick={() => onChange(id)} aria-current={page === id ? 'page' : undefined}
              className={page === id ? 'on' : undefined}>
              <span className="ctop-lbl">{label}</span>
              {sub && <small className="ctop-sub">{sub}</small>}
              {counts[id] > 0 && <span className="ctop-dot">{counts[id] > 99 ? '99+' : counts[id]}</span>}
            </button>
          );
        })}
      </nav>
      <div className="ctop-right">
        {onSearch && (
          <button type="button" className="ctop-srch" onClick={onSearch}>
            <Search aria-hidden="true" /><span>{t('commun.rechercher')}</span><kbd>{t('commun.ctrl_k')}</kbd>
          </button>
        )}
        <button type="button" className={`ctop-scan${page === 'scan' ? ' on' : ''}`} onClick={() => onChange('scan')} title={t('nav.scanner')} aria-label={t('nav.scanner')}>
          <i className="ctop-ring" aria-hidden="true" /><span className="ctop-core"><ScanLine /></span>
          {counts.scan > 0 && <i className="ctop-scnt">{counts.scan}</i>}
        </button>
        <span className="ctop-scl" aria-hidden="true">{t('nav.scanner')}</span>
        <button type="button" className="ctop-gear" onClick={() => onSettings?.()} aria-current={page === 'settings' ? 'page' : undefined} title={t('nav.reglages')} aria-label={t('nav.reglages')}><Settings aria-hidden="true" /></button>
        {onJeux && (
          <button type="button" onClick={onJeux} className="jeux-btn ctop-jeux" title={t('collection.passer_a_l_univers_jeux_ctrl')}>
            <span>{t('collection.jeux')}</span>
          </button>
        )}
      </div>
    </header>
  );
}
