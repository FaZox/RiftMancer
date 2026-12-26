import React, { useMemo, useState } from 'react';

import { t, locale } from '../../lib/i18n.js';

import { useMonde } from '../../lib/worldSources.js';
import { mondeRows } from '../../lib/worldMeta.js';
import { openLegendTips } from '../../lib/legendTipsNav.js';

import { Pp, legendIdByName, shortLegend } from './bits.jsx';
import { ZONE_LABELS, readWinratesOn, writeWinratesOn } from './mondeViews.jsx';

/**
 * « Monde » › Métagame (PLAN-tournois-monde.md § 6.9) : parts par Légende sur
 * 30 jours (fenêtre de la couche), variation vs les 30 j précédents (▲/▼ en
 * points), win rate OpenRift indicatif (interrupteur, seuils SPEC § 5.3 :
 * affiché seulement si ≥ 10 joueurs et ≥ 50 matchs).
 */
export function MondeMetagame({ layout = 'pc' }) {
  const monde = useMonde();
  const byZone = useMemo(() => monde?.meta?.byZone || {}, [monde]);
  const byZonePrev = useMemo(() => monde?.meta?.byZonePrev || null, [monde]);
  const winRates = useMemo(() => monde?.meta?.winRates || {}, [monde]);
  const windowDays = monde?.meta?.window?.days || 30;

  const [zone, setZone] = useState('ALL');
  const [winratesOn, setWinratesOn] = useState(() => readWinratesOn());
  const zones = useMemo(() => ['ALL', 'EU', 'US', 'AS', 'OC', 'OTHER'].filter(z => z === 'ALL' || (byZone[z]?.n || 0) > 0), [byZone]);
  const rows = useMemo(() => mondeRows(byZone, winRates, zone, [], byZonePrev), [byZone, byZonePrev, winRates, zone]);
  const n = byZone[zone]?.n || 0;
  const anyWinrate = rows.some(r => r.winrate != null || r.atlWinrate != null);

  const toggleWinrates = (on) => { setWinratesOn(on); writeWinratesOn(on); };
  const deltaTxt = (d) => `${d >= 0 ? '▲' : '▼'}${Math.abs(d * 100).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
  // variation arrondie à 0,0 point : rien (pas de « ▲0,0 »)
  const shown = (d) => d != null && Math.abs(d * 100) >= 0.05;

  return (
    <div className="wt-meta">
      <div className="wt-h">
        {t('meta.meta_j_joueurs', {
          zone: zone === 'ALL' ? t('nav.tous') : (ZONE_LABELS[zone] ? ZONE_LABELS[zone]() : zone),
          d: windowDays, n,
        })}
        <span className="jp-grow" />
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, color: '#7f8694', cursor: 'pointer' }}>
          <input type="checkbox" checked={winratesOn} onChange={(e) => toggleWinrates(e.target.checked)} />
          {t('meta.win_rates')}
        </label>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '10px 0' }}>
        {zones.map(z => (
          <button key={z} type="button" className={`wt-fch${zone === z ? ' on' : ''}`} onClick={() => setZone(z)}>
            {ZONE_LABELS[z] ? ZONE_LABELS[z]() : z}
          </button>
        ))}
      </div>
      <p className="jp-src">{monde?.meta?.window?.from || '—'} → {monde?.meta?.window?.to || '—'}</p><div className="wt-metagame">
        {rows.slice(0, 20).map(r => {
          const lid = legendIdByName(r.name);
          const wr = winratesOn ? (r.winrate != null ? r.winrate : r.atlWinrate) : null;
          return (
            <button type="button" className="wt-mrow" key={r.name} disabled={!lid} onClick={() => openLegendTips(lid)} aria-label={t('meta.conseils_contre', { name: shortLegend(r.name) })}>
              {lid ? <Pp id={lid} cls="xs" /> : <span className="wm-nopic" />}
              <b className="nm" title={r.name}>{shortLegend(r.name)}</b>
              <span className="wt-bar">
                <i className="c" style={{ width: `${Math.min(100, (r.share || 0) * 500)}%` }} />
              </span>
              <span className="jp-mono cy">{r.share != null ? `${(r.share * 100).toLocaleString(locale(), { maximumFractionDigits: 1 })} %` : '—'}</span>
              <span className={`wt-var ${shown(r.delta) ? (r.delta >= 0 ? 'up' : 'dn') : ''}`} title={t('meta.variation_sur_30_j')}>
                {shown(r.delta) ? deltaTxt(r.delta) : ''}
              </span>
              <span className="jp-mono" title={r.winSrc === 'ort' ? t('meta.win_rate_calcule_sur_les_mieux', { n: 200 }) : undefined}>
                {wr != null ? `${Math.round(wr * 100)}%` : winratesOn && anyWinrate ? '—' : ''}{wr != null && <small className="block">{r.winSrc === 'ort' ? 'OpenRift' : 'RiftAtlas'}{r.winGames != null && <> · {r.winGames} {t('meta.matchs_2')}</>}</small>}
              </span>
            </button>
          );
        })}
        {!rows.length && <p className="a-where">{t('meta.pas_encore_de_representation_pour_cette')}</p>}
        {rows.length > 20 && <p className="jp-src">{t('meta.legendes_au_total', { n: rows.length })}</p>}
      </div>
      {winratesOn && rows.length > 0 && !anyWinrate && <p className="wt-note">{t('meta.pas_assez_de_matchs_dans_cette_zone')}</p>}
      <p className="wt-note" style={{ marginTop: 8 }}>
        {t('meta.variation_vs_les_30_j_precedents')}
      </p>
    </div>
  );
}
