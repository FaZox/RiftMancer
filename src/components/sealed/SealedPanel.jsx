import React from 'react';
import { money } from '../../lib/currency.js';
import { pct as fmtPct } from '../../lib/prices.js';
import { t } from '../../lib/i18n.js';
import SealedPortal from './SealedPortal.jsx';

const SPARKS = Array.from({ length: 14 }, (_, i) => ({ left: (i * 37) % 100, top: (i * 53) % 100, delay: -((i * 7) % 60) / 10, dur: 5 + (i % 4) }));

/**
 * Panneau vitré en haut de l'écran, sur une ligne : total, valeur, références, variation 30 j, bascule « Par extension / Par type »,
 * puis les portails hexagonaux. `groups` = [{ key, label, portals: [{ key, label, color, rep, set, owned, total, pct }] }].
 */
export default function SealedPanel({ summary, view, onView, groups, sel, onSelect, mobile }) {
  const { value, change, products, refs, total } = summary;
  const stats = [
    [`${refs}/${total}`, t('collection.ch_n_references')],
    [change != null ? fmtPct(change) : '—', t('collection.ch_30_jours'), { green: change > 0, bad: change < 0 }],
  ];
  return (
    <section className="sx-panel" aria-label={t('collection.ch_tes_scelles')}>
      <div className="sparks" aria-hidden="true">{SPARKS.map((s, i) => <i key={i} style={{ left: `${s.left}%`, top: `${s.top}%`, animationDelay: `${s.delay}s`, animationDuration: `${s.dur}s` }} />)}</div>
      <div className="top">
        <div>
          <div className="lbl">{t('collection.ch_tes_scelles').toUpperCase()}</div>
          <div className="big">{t('collection.ch_n_produits', { n: products })} · {money(value, 0)}</div>
        </div>
        <dl className="sx-stats">
          {stats.map(([v, l, tone]) => <div key={l}><dt>{l}</dt><dd className={tone?.green ? 'up' : tone?.bad ? 'down' : undefined}>{v}</dd></div>)}
        </dl>
        <div className="sx-seg" role="group" aria-label={t('collection.ch_vue')}>
          <button type="button" aria-pressed={view === 'ext'} onClick={() => onView('ext')}>{t('collection.ch_par_extension')}</button>
          <button type="button" aria-pressed={view === 'type'} onClick={() => onView('type')}>{t('collection.ch_par_type')}</button>
        </div>
      </div>
      <div className="sx-groups">
        {groups.map(g => (
          <div className={`grp grp-${g.key}`} key={g.key}>
            <div className="lbl">{g.label.toUpperCase()}</div>
            <div className={mobile ? 'rail' : 'portals'}>
              {g.portals.map(p => <SealedPortal key={p.key} {...p} active={sel === p.key} onClick={() => onSelect(p.key)} />)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
