import React, { useEffect, useMemo, useState } from 'react';
import { onWorldEvent } from '../../lib/worldNav.js';

import { t } from '../../lib/i18n.js';

import { Tabs } from './bits.jsx';
import MetaTierBands from './MetaTierBands.jsx';
import { useMeta, SheetFiche, useMetaActions } from './metaViews.jsx';
import { MondeMeta } from './mondeViews.jsx';
import { useMonde } from '../../lib/worldSources.js';
import { mondeRows } from '../../lib/worldMeta.js';
import WorldMetaSummary from './WorldMetaSummary.jsx';
import EmptyState from '../common/EmptyState.jsx';
import MetaCoverage, { MetaFilters } from './MetaCoverage.jsx';
import { openPlay } from '../../lib/featureTips.js';
import { requestOpen } from '../../lib/navRequest.js';

/**
 * Méta, téléphone (PLAN-jeux-pages.md § 7, maquette arene-mobile.html « Méta ») :
 * onglets Monde / Mon Cercle, tiers en colonne, fiche en feuille (sheet) en bas.
 * Le volet Monde affiche les données lues depuis l’app PC (synchro du catalogue).
 */
export default function MetaTab({ playStyle = 'compet', org, scannedCards, wishlist, showNotification }) {
  const [scope, setScope] = useState('monde');
  useEffect(() => onWorldEvent(() => setScope('monde')), []);   // « Voir dans Tournois › » (Actus)
  const meta = useMeta(org, scannedCards);
  const monde = useMonde();
  const [format, setFormat] = useState('');
  const [fullAnalysis, setFullAnalysis] = useState(false);
  const casualRows = useMemo(() => mondeRows(monde?.meta?.byZone || {}, monde?.meta?.winRates || {}, 'ALL', [], monde?.meta?.byZonePrev || null).slice(0, 5), [monde]);
  const [sel, setSel] = useState(null);
  const row = useMemo(() => meta.rows.find(r => r.legendId === sel) || meta.rows[0] || null, [meta.rows, sel]);
  const actions = useMetaActions(org, wishlist, showNotification);

  return (
    <div className="jp cols">
      <Tabs tabs={[['monde', t('meta.monde')], ['cercle', t('meta.mon_cercle')], ['perso', t('meta.moi')]]} value={scope} onChange={setScope} ariaLabel={t('meta.portee_de_la_meta')} />
      <MetaFilters scope={scope} format={format} onFormat={setFormat} />
      <MetaCoverage scope={scope} org={org} world={monde} format={format} quiet={scope === 'cercle' && meta.rows.length === 0} />
      {scope === 'monde' && playStyle === 'amis' && !fullAnalysis ? (
        <WorldMetaSummary rows={casualRows} onExpand={() => setFullAnalysis(true)} />
      ) : scope === 'monde' ? (
        <MondeMeta layout="mobile" org={org} wishlist={wishlist} notify={showNotification} owned={meta.ownedGroups} prices={meta.prices} />
      ) : scope === 'perso' ? null : meta.rows.length === 0 ? (
        <EmptyState title={t('meta.pas_encore_de_meta')} hint={t('meta.enregistre_des_matchs_avec_une_legende')} actionLabel={t('matchs.enregistrer_un_match')} onAction={() => openPlay(requestOpen)} />
      ) : (
        <>
          <MetaTierBands compact rows={meta.rows} sel={row?.legendId} onSel={setSel} ownedGroups={meta.ownedGroups} />
          <SheetFiche
            row={row} owned={meta.owned} ownedGroups={meta.ownedGroups}
            onCopy={() => actions.copyDeck(row)}
            onMissing={() => actions.missingToWishes(row, meta.owned, meta.prices)}
            onPrepare={() => requestOpen({ kind: 'page', id: 'qg' })}
          />
        </>
      )}
    </div>
  );
}
