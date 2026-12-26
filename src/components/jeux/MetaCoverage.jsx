import React, { useState } from 'react';
import { encounterMeta, publishedMeta } from '../../lib/metaComparison.js';
import { canonicalLegend, legendName } from '../matches/MatchesView.jsx';
import { useCercle } from './cercleViews.jsx';
import { t, locale } from '../../lib/i18n.js';
import { Chip } from './bits.jsx';
import ViewState from '../common/ViewState.jsx';
import { openPlay } from '../../lib/featureTips.js';
import { requestOpen } from '../../lib/navRequest.js';

/** Filtres compacts de la barre Méta : période (fixe, 30 jours) et format. */
export function MetaFilters({ scope, format, onFormat }) {
  return <span className="meta-filters">
    <Chip>{t('cercle.30_derniers_jours')}</Chip>
    {scope === 'perso'
      ? <select className="input-field meta-format" aria-label={t('tournois.format')} value={format} onChange={event => onFormat(event.target.value)}>
        <option value="">{t('meta.tous_ou_inconnus')}</option><option value="standard">Standard</option><option value="2v2">2v2</option>
      </select>
      : <Chip c={scope === 'monde'}>{scope === 'monde' ? t('meta.format_standard') : t('meta.tous_ou_inconnus')}</Chip>}
  </span>;
}

/** Bande de 4 chiffres clés + liste de couverture repliable (sans dépliage pour les chiffres). */
export default function MetaCoverage({ scope, org, world, format = '', quiet = false }) {
  const cercle = useCercle(org);
  const [now] = useState(Date.now);
  const period = { from: now - 30 * 864e5, to: now + 1 };
  const formatOf = m => {
    if (m.gameFormat) return m.gameFormat;
    const deck = org.decks.byId.get(m.deckId);
    return m.deckVersion != null ? deck?.versions?.find(v => v.n === m.deckVersion)?.format : null;
  };
  const data = scope === 'monde' ? publishedMeta(world) : encounterMeta(
    scope, scope === 'cercle' ? cercle.all : org.matches.items,
    { period, format: scope === 'cercle' ? null : format || null, legendOf: canonicalLegend, formatOf },
  );
  const date = value => new Date(value).toLocaleDateString(locale());
  const top = data.rows[0];
  const topPct = top && data.total ? `${Math.round(100 * top.count / data.total)} %` : '—';
  const facts = [
    [scope === 'monde' ? t('meta.entrees') : t('nav.matchs'), data.total],
    [t('meta.legendes_jouees_2'), data.rows.length],
    [t('meta.top_legende'), topPct],
    scope === 'monde'
      ? [t('meta.mise_a_jour'), data.fetchedAt ? date(data.fetchedAt) : t('meta.donnees_indisponibles')]
      : [t('meta.adversaires_sans_legende'), data.unknown],
  ];
  return <section className={`meta-coverage meta-band${scope === 'perso' ? ' meta-coverage-personal' : ''}`} aria-label={t('meta.chiffres_cles')}>
    <dl className="coverage-facts meta-facts">{facts.map(([label, value]) => <div key={label} className="a-card"><dt title={label === t('meta.entrees') ? t('meta.entrees_publiees_participants_ou_listes') : undefined}>{label}</dt><dd><b>{value}</b></dd></div>)}</dl>
    {data.rows.length > 0 && <details key={scope} open={scope === 'perso' || undefined} className="meta-coverage-list">
      <summary>{scope === 'monde' ? t('meta.legendes_publiees') : t('meta.adversaires_rencontres')} <span className="coverage-count">{data.rows.length}</span></summary>
      <div className="meta-coverage-content">
        <ul className="coverage-list">{data.rows.slice(0, 8).map(row => <li key={row.id}>
          <span>{scope === 'monde' ? row.id : legendName(row.id)}</span>
          <span className="coverage-rule" aria-hidden="true"><i style={{ width: `${data.total ? Math.min(100, 100 * row.count / data.total) : 0}%` }} /></span>
          <b>{row.count}/{data.total}</b>
        </li>)}</ul>
      </div>
    </details>}
    {!data.rows.length && !quiet && <ViewState action={scope === 'monde' ? undefined : t('matchs.enregistrer_un_match')} onAction={() => openPlay(requestOpen)} offline={scope === 'monde' && typeof navigator !== 'undefined' && navigator.onLine === false} empty={scope === 'perso' ? t('meta.renseigne_la_legende_adverse_dans_l') : t('meta.donnees_insuffisantes')} />}
  </section>;
}
