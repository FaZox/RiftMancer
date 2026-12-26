import React from 'react';
import { t } from '../../lib/i18n.js';
import { useMonde } from '../../lib/worldSources.js';
import { metaFreshness } from '../../lib/worldMeta.js';

const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** « Méta du <date> · <n> sources OK » ; badge d'alerte au-delà de 7 jours ou si une source est en erreur. */
export default function MetaFreshness({ now = Date.now() }) {
  const monde = useMonde();
  const f = metaFreshness(monde, now);
  const label = f.fetchedAt == null
    ? t('meta.meta_jamais_lue')
    : t('meta.meta_du_sources_ok', { date: fmtDate(f.fetchedAt), n: f.ok });
  const tip = f.errors.length
    ? f.errors.map(e => `${e.name} : ${e.okAt ? t('meta.donnees_du_source_indisponible', { date: fmtDate(Date.parse(e.okAt)) }) : t('meta.source_indisponible')}`).join('\n')
    : f.stale ? t('meta.donnees_de_plus_de_7_jours') : t('meta.toutes_les_sources_repondent');
  return (
    <span className="meta-fresh" role="status" title={tip} data-warn={f.warn ? '1' : '0'}
      style={{ display: 'inline-block', padding: '2px 8px', fontSize: 12, border: '1px solid rgb(var(--p-carbon-600))',
        color: f.warn ? 'var(--c-warning, currentColor)' : 'inherit', opacity: f.warn ? 1 : 0.8 }}>
      {f.warn ? '⚠ ' : ''}{label}
    </span>
  );
}
