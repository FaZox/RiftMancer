import React, { useEffect, useMemo, useState } from 'react';
import EmptyState from '../../../components/common/EmptyState.jsx';
import { BarChart3 } from 'lucide-react';
import { onWorldEvent } from '../../../lib/worldNav.js';

import { t } from '../../../lib/i18n.js';

import { Grow, Head, Src, Tabs } from '../../../components/jeux/bits.jsx';
import { useMeta, Tiers, SideFiche, useMetaActions } from '../../../components/jeux/metaViews.jsx';
import { MondeMeta } from '../../../components/jeux/mondeViews.jsx';
import useReliquary from '../../../components/collection/useReliquary.jsx';
import { circleSourceLabel } from '../../../lib/metaStats.js';
import { useMonde } from '../../../lib/worldSources.js';
import { mondeRows } from '../../../lib/worldMeta.js';
import WorldMetaSummary from '../../../components/jeux/WorldMetaSummary.jsx';
import MetaCoverage, { MetaFilters } from '../../../components/jeux/MetaCoverage.jsx';
import { openPlay } from '../../../lib/featureTips.js';
import { requestOpen } from '../../../lib/navRequest.js';

/**
 * Méta, PC (PLAN-jeux-pages.md § 7, maquette archive/maquettes/jeux/arene-pages.html#meta) :
 * deux portées — « Monde » (tournois publics lus en ligne, étude § 2 / ETUDE-sources-jeux.md) et
 * « Mon Cercle » (calculée localement) — tier list S/A/B/C, fiche Légende
 * (matchups, liste type, manquantes), COPIER / ♥ MANQUANTES.
 */
export default function MetaPage({ playStyle = 'compet', org, scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage, showNotification }) {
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
  const zoom = useReliquary({ stacks: scannedCards, wishlist, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, org, defaultLanguage });

  return (
    <div className="jp jp-meta">
      <Head>
        <Tabs
          tabs={[['monde', t('meta.monde')], ['cercle', t('meta.mon_cercle')], ['perso', t('meta.moi')]]}
          value={scope} onChange={setScope} ariaLabel={t('meta.portee_de_la_meta')}
        />
        {scope === 'cercle' && (
          <Src>{circleSourceLabel(meta.rows.reduce((s, r) => s + r.n, 0)).replace(/^Source : /, '').replace(/ · \d+ parties$/, '')} · <b>{meta.rows.reduce((s, r) => s + r.n, 0)}</b> {t('meta.parties')}</Src>
        )}
        <Grow />
        <MetaFilters scope={scope} format={format} onFormat={setFormat} />
      </Head>
      <MetaCoverage scope={scope} org={org} world={monde} format={format} quiet={scope === 'cercle' && meta.rows.length === 0} />
      {scope === 'monde' && playStyle === 'amis' && !fullAnalysis ? (
        <WorldMetaSummary rows={casualRows} onExpand={() => setFullAnalysis(true)} />
      ) : scope === 'monde' ? (
        <MondeMeta
          layout="pc" org={org} wishlist={wishlist} notify={showNotification}
          owned={meta.ownedGroups} prices={meta.prices} onOpenCard={(id) => zoom.open(id)}
        />
      ) : scope === 'perso' ? null : meta.rows.length === 0 ? (
        <EmptyState icon={BarChart3} title={t('meta.pas_encore_de_meta')} hint={t('meta.enregistre_des_matchs_avec_une_legende_2')} actionLabel={t('matchs.enregistrer_un_match')} onAction={() => openPlay(requestOpen)} />
      ) : (
        <>
          <Tiers rows={meta.rows} sel={row?.legendId} onSel={setSel} ownedGroups={meta.ownedGroups} />
          <SideFiche
            row={row} owned={meta.owned} ownedGroups={meta.ownedGroups} prices={meta.prices}
            onOpenCard={(id) => zoom.open(id)}
            onCopy={() => actions.copyDeck(row)}
            onMissing={() => actions.missingToWishes(row, meta.owned, meta.prices)}
            onPrepare={() => requestOpen({ kind: 'page', id: 'qg' })}
          />
        </>
      )}
      {zoom.element}
    </div>
  );
}
