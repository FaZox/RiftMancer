import React, { useMemo, useState } from 'react';

import { tx, locale } from '../../lib/i18n.js';

import { useMonde } from '../../lib/worldSources.js';
import { mondeRows } from '../../lib/worldMeta.js';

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

  const toggleWinrates = (on) => { setWinratesOn(on); writeWinratesOn(on); };
  const deltaTxt = (d) => `${d >= 0 ? '▲' : '▼'}${Math.abs(d * 100).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
  // variation arrondie à 0,0 point : rien (pas de « ▲0,0 »)
  const shown = (d) => d != null && Math.abs(d * 100) >= 0.05;

  return (
    <div className="wt-meta">
      <div className="wt-h">
        {tx('Méta {zone} · {d} j · {n} joueurs', {
          zone: zone === 'ALL' ? tx('Tous') : (ZONE_LABELS[zone] ? ZONE_LABELS[zone]() : zone),
          d: windowDays, n,
        })}
        <span className="jp-grow" />
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11.5, color: '#7f8694', cursor: 'pointer' }}>
          <input type="checkbox" checked={winratesOn} onChange={(e) => toggleWinrates(e.target.checked)} />
          {tx('Win rates')}
        </label>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '10px 0' }}>
        {zones.map(z => (
          <button key={z} type="button" className={`wt-fch${zone === z ? ' on' : ''}`} onClick={() => setZone(z)}>
            {ZONE_LABELS[z] ? ZONE_LABELS[z]() : z}
          </button>
        ))}
      </div>
      <div className="wt-metagame">
        {rows.slice(0, 20).map(r => {
          const lid = legendIdByName(r.name);
          const wr = winratesOn ? (r.winrate != null ? r.winrate : r.atlWinrate) : null;
          return (
            <div className="wt-mrow" key={r.name}>
              {lid ? <Pp id={lid} cls="xs" /> : <span className="wm-nopic" />}
              <b className="nm" title={r.name}>{shortLegend(r.name)}</b>
              <span className="wt-bar">
                <i className="c" style={{ width: `${Math.min(100, (r.share || 0) * 500)}%` }} />
              </span>
              <span className="jp-mono cy">{r.share != null ? `${(r.share * 100).toLocaleString(locale(), { maximumFractionDigits: 1 })} %` : '—'}</span>
              <span className={`wt-var ${shown(r.delta) ? (r.delta >= 0 ? 'up' : 'dn') : ''}`} title={tx('Variation sur 30 j')}>
                {shown(r.delta) ? deltaTxt(r.delta) : ''}
              </span>
              <span className="jp-mono" title={r.winSrc === 'ort' ? tx('Win rate calculé sur les mieux classés (Top {n}) — taux indicatif.', { n: 200 }) : undefined}>
                {wr != null ? `${Math.round(wr * 100)}%` : '—'}{r.winSrc === 'ort' ? ' *' : ''}
              </span>
            </div>
          );
        })}
        {!rows.length && <p className="a-where">{tx('Pas encore de représentation pour cette zone.')}</p>}
        {rows.length > 20 && <p className="jp-src">{tx('{n} Légendes au total', { n: rows.length })}</p>}
      </div>
      <p className="wt-note" style={{ marginTop: 8 }}>
        {tx('▲▼ = variation vs les 30 j précédents (points). Win rate affiché seulement si ≥ 10 joueurs et ≥ 50 matchs ; Top 200 OpenRift, indicatif.')}
      </p>
    </div>
  );
}
