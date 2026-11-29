// PC « Souhaits · Grand livre »: the always-visible filter panel (maquette .fpan):
// search, the 5 statuses with their counts, the boosters of the sets present in
// the wishes, the 6 domains, the priority.
import React from 'react';
import { Search } from 'lucide-react';
import { WISH_STATUSES, wishSets, statusCounts } from '../../lib/wishlistView.js';
import { domainIcon } from '../../lib/symbols.js';
import { setImage } from '../../lib/setImages.js';
import { DOMAIN_COLORS, domainLabel } from '../../data/sampleCards.js';
import { tx } from '../../lib/i18n.js';

const DOMS = Object.keys(DOMAIN_COLORS).filter(d => d !== 'colorless');

/** Panel block: small-caps title + « effacer » link when the block is active. */
function Block({ title, active, onClear, help, children }) {
  return (
    <section data-help={help}>
      <h6>{title}{active ? <button type="button" onClick={onClear}>{tx('effacer')}</button> : null}</h6>
      {children}
    </section>
  );
}

export default function WishlistFilters({ rows, view, setView, searchRef }) {
  const counts = statusCounts(rows);
  const sets = wishSets(rows);
  const toggle = (key, v) => setView(old => ({ [key]: old[key].includes(v) ? old[key].filter(x => x !== v) : [...old[key], v] }));
  return (
    <aside className="fpan" aria-label={tx('Filtres')} data-help="wish.filters">
      <div className="qbar">
        <Search aria-hidden="true" />
        <input ref={searchRef} type="text" value={view.query} spellCheck={false}
          onChange={e => setView({ query: e.target.value })}
          placeholder={tx('Chercher un souhait…')} aria-label={tx('Chercher un souhait…')} />
      </div>

      <Block title={tx('Statut')} help="wish.status">
        <div className="stat3">
          {WISH_STATUSES.map(s => (
            <button key={s.id} type="button" className={view.status === s.id ? 'on' : ''} style={{ '--k': s.color }}
              aria-pressed={view.status === s.id} onClick={() => setView({ status: s.id })}>
              <i aria-hidden="true" />{s.label}<small>{counts[s.id]}</small>
            </button>
          ))}
        </div>
      </Block>

      <Block title={tx('Extensions')} active={view.sets.length > 0} onClear={() => setView({ sets: [] })}>
        <div className="sets6">
          {sets.map(s => {
            const img = setImage(s);
            const on = view.sets.includes(s);
            return (
              <button key={s} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => toggle('sets', s)} aria-label={s} title={s}>
                {img ? <img src={img} alt="" loading="lazy" /> : <span className="emb" aria-hidden="true">{s}</span>}
                {s}
              </button>
            );
          })}
        </div>
      </Block>

      <Block title={tx('Domaines')} active={view.domains.length > 0} onClear={() => setView({ domains: [] })}>
        <div className="dom6">
          {DOMS.map(d => {
            const ic = domainIcon(d);
            const on = view.domains.includes(d);
            return (
              <button key={d} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => toggle('domains', d)} aria-label={domainLabel(d)} title={domainLabel(d)}>
                {ic ? <img src={ic} alt="" /> : null}{domainLabel(d)}
              </button>
            );
          })}
        </div>
      </Block>

      <Block title={tx('Priorité')} help="wish.priority">
        <div className="prio3">
          {[1, 2, 3].map(p => (
            <button key={p} type="button" className={view.priority === p ? 'on' : ''} aria-pressed={view.priority === p}
              onClick={() => setView(v => ({ priority: v.priority === p ? 0 : p }))} aria-label={`${'★'.repeat(p)}`}>
              {'★'.repeat(p)}
            </button>
          ))}
        </div>
      </Block>
    </aside>
  );
}
