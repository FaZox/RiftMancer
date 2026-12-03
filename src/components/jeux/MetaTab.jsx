import React, { useEffect, useMemo, useState } from 'react';
import { peekWorldEvent, onWorldEvent } from '../../lib/worldNav.js';

import { tx } from '../../lib/i18n.js';

import { Pp, Tabs } from './bits.jsx';
import { useMeta, SheetFiche, useMetaActions } from './metaViews.jsx';
import { MondeMeta } from './mondeViews.jsx';

/**
 * Méta, téléphone (PLAN-jeux-pages.md § 7, maquette arene-mobile.html « Méta ») :
 * onglets Monde / Mon Cercle, tiers en colonne, fiche en feuille (sheet) en bas.
 * Le volet Monde affiche les données lues depuis l’app PC (synchro du catalogue).
 */
export default function MetaTab({ org, scannedCards, wishlist, showNotification }) {
  const [scope, setScope] = useState(() => (peekWorldEvent() ? 'monde' : 'cercle'));
  useEffect(() => onWorldEvent(() => setScope('monde')), []);   // « Voir dans Tournois › » (Actus)
  const meta = useMeta(org, scannedCards);
  const [sel, setSel] = useState(null);
  const row = useMemo(() => meta.rows.find(r => r.legendId === sel) || meta.rows[0] || null, [meta.rows, sel]);
  const actions = useMetaActions(org, wishlist, showNotification);

  return (
    <div className="jp cols">
      <Tabs tabs={[['monde', tx('Monde')], ['cercle', tx('Mon Cercle')]]} value={scope} onChange={setScope} ariaLabel={tx('Portée de la méta')} />
      {scope === 'monde' ? (
        <MondeMeta layout="mobile" org={org} wishlist={wishlist} notify={showNotification} owned={meta.ownedGroups} prices={meta.prices} />
      ) : meta.rows.length === 0 ? (
        <div className="a-card" style={{ textAlign: 'center', padding: '26px 14px' }}>
          <h2 style={{ font: "italic 700 24px 'Barlow Condensed', Bahnschrift, sans-serif", textTransform: 'uppercase', margin: '0 0 8px' }}>{tx('Pas encore de méta')}</h2>
          <p style={{ margin: 0, color: '#7f8694', fontSize: 13 }}>{tx('Enregistre des matchs avec une Légende : la tier list du Cercle apparaîtra ici.')}</p>
        </div>
      ) : (
        <>
          {['S', 'A', 'B', 'C'].map(t => (
            <div className="trow" key={t}>
              <div className={`tl ${t}`}>{t}</div>
              <div className="ls">
                {meta.rows.filter(r => r.tier === t).slice(0, 5).map(r => (
                  <button type="button" key={r.legendId} className={`lg${row?.legendId === r.legendId ? ' on' : ''}`} onClick={() => setSel(r.legendId)}>
                    <Pp id={r.legendId} cls="sm" />
                    <b>{r.share}%</b>
                  </button>
                ))}
              </div>
            </div>
          ))}
          <SheetFiche
            row={row} owned={meta.owned}
            onCopy={() => actions.copyDeck(row)}
            onMissing={() => actions.missingToWishes(row, meta.owned, meta.prices)}
          />
        </>
      )}
    </div>
  );
}
