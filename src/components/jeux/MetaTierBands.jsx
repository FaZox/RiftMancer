import React from 'react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { groupKey } from '../../lib/cardsBrowser.js';
import { artVars } from '../../lib/legendFocus.js';
import { t } from '../../lib/i18n.js';
import { shortLegend } from './bits.jsx';
import { legendName } from '../matches/MatchesView.jsx';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';

/**
 * Tier list en bandes biseautées (maquette archive/maquettes/jeux/creatif-arene.html, § Méta, variante A).
 * Les tiers viennent de `circleMeta` (src/lib/metaStats.js, `tierOf`) :
 *   S = présence ≥ 12 % et victoires ≥ 55 % · A = ≥ 8 % et ≥ 50 % · B = présence ≥ 4 % · C = le reste.
 * Contour doré : la Légende (toutes impressions confondues, par oracle) est dans la collection
 * — `ownedGroups` (Map oracle → quantité) vient de `useMeta`.
 */
const TIERS = ['S', 'A', 'B', 'C'];

const nameOf = (id) => {
  const c = getMatcher().getCardData(id);
  return c ? getLocalizedName(c, displayLanguage()) : (legendName(id) || '—');
};

export default function MetaTierBands({ rows, sel, onSel, ownedGroups, maxPerTier = Infinity, compact = false }) {
  const isOwned = (id) => {
    const c = getMatcher().getCardData(id);
    return !!(c && (ownedGroups?.get(groupKey(c)) || 0) > 0);
  };
  const anyOwned = rows.some(r => isOwned(r.legendId));
  return (
    <div className={`mt-bands${compact ? ' compact' : ''}`}>
      {TIERS.map(tt => {
        const list = rows.filter(r => r.tier === tt).slice(0, maxPerTier);
        return (
          <div className={`mt-band ${tt}`} key={tt}>
            <div className="mt-t" aria-label={t('meta.tier', { t: tt })}><span>{tt}</span></div>
            <div className="mt-lst">
              {list.map(r => {
                const own = isOwned(r.legendId);
                return (
                  <button type="button" key={r.legendId} className={`mt-lg${sel === r.legendId ? ' on' : ''}${own ? ' me' : ''}`}
                    aria-pressed={sel === r.legendId} onClick={() => onSel(r.legendId)}
                    title={own ? `${nameOf(r.legendId)} · ${t('meta.dans_ta_collection')}` : nameOf(r.legendId)}>
                    <span className="mt-hx"><span className="mt-pic" style={artVars(r.legendId)} aria-hidden="true" /></span>
                    <b>{r.share}%</b>
                    {!compact && <small>{shortLegend(nameOf(r.legendId))}</small>}
                  </button>
                );
              })}
              {!list.length && <span className="mt-empty" aria-hidden="true">—</span>}
            </div>
          </div>
        );
      })}
      {anyOwned && <p className="mt-note">{t('meta.contour_dore_legende_que_tu_possedes')}</p>}
    </div>
  );
}
