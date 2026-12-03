import React, { useEffect, useMemo, useState } from 'react';
import { peekWorldEvent, onWorldEvent } from '../../../lib/worldNav.js';

import { tx } from '../../../lib/i18n.js';

import { Chip, Grow, Head, Src, Tabs } from '../../../components/jeux/bits.jsx';
import { useMeta, Tiers, SideFiche, useMetaActions } from '../../../components/jeux/metaViews.jsx';
import { MondeMeta } from '../../../components/jeux/mondeViews.jsx';
import useReliquary from '../../../components/collection/useReliquary.jsx';
import { circleSourceLabel } from '../../../lib/metaStats.js';

/**
 * Méta, PC (PLAN-jeux-pages.md § 7, maquette archive/maquettes/jeux/arene-pages.html#meta) :
 * deux portées — « Monde » (tournois publics lus en ligne, étude § 2 / ETUDE-sources-jeux.md) et
 * « Mon Cercle » (calculée localement) — tier list S/A/B/C, fiche Légende
 * (matchups, liste type, manquantes), COPIER / ♥ MANQUANTES.
 */
export default function MetaPage({ org, scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage, showNotification }) {
  const [scope, setScope] = useState(() => (peekWorldEvent() ? 'monde' : 'cercle'));
  useEffect(() => onWorldEvent(() => setScope('monde')), []);   // « Voir dans Tournois › » (Actus)
  const meta = useMeta(org, scannedCards);
  const [sel, setSel] = useState(null);
  const row = useMemo(() => meta.rows.find(r => r.legendId === sel) || meta.rows[0] || null, [meta.rows, sel]);
  const actions = useMetaActions(org, wishlist, showNotification);
  const zoom = useReliquary({ stacks: scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage });

  return (
    <div className="jp jp-meta">
      <Head>
        <Tabs
          tabs={[['monde', tx('Monde')], ['cercle', tx('Mon Cercle')]]}
          value={scope} onChange={setScope} ariaLabel={tx('Portée de la méta')}
        />
        {scope === 'cercle' && (
          <Src>{circleSourceLabel(meta.rows.reduce((s, r) => s + r.n, 0)).replace(/^Source : /, '').replace(/ · \d+ parties$/, '')} · <b>{meta.rows.reduce((s, r) => s + r.n, 0)}</b> {tx('parties')}</Src>
        )}
        <Grow />
        {scope === 'monde'
          ? <Chip c>{tx('Format Standard')}</Chip>
          : <><Chip c>{tx('Format Standard')}</Chip><Chip>{tx('7 derniers jours')}</Chip></>}
      </Head>
      {scope === 'monde' ? (
        <MondeMeta
          layout="pc" org={org} wishlist={wishlist} notify={showNotification}
          owned={meta.ownedGroups} prices={meta.prices} onOpenCard={(id) => zoom.open(id)}
        />
      ) : meta.rows.length === 0 ? (
        <div className="a-empty" style={{ gridColumn: '1 / -1' }}>
          <span className="a-tag"><span className="a-unskew">{tx('MON CERCLE')}</span></span>
          <h2>{tx('Pas encore de méta')}</h2>
          <p>{tx('Enregistre des matchs avec une Légende (Table ou Matchs) : présence, victoires, matchups et listes types apparaîtront ici.')}</p>
        </div>
      ) : (
        <>
          <Tiers rows={meta.rows} sel={row?.legendId} onSel={setSel} />
          <SideFiche
            row={row} owned={meta.owned} prices={meta.prices}
            onOpenCard={(id) => zoom.open(id)}
            onCopy={() => actions.copyDeck(row)}
            onMissing={() => actions.missingToWishes(row, meta.owned, meta.prices)}
          />
        </>
      )}
      {zoom.element}
    </div>
  );
}
