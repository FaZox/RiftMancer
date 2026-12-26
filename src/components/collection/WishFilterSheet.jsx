import React from 'react';
import Sheet from '../common/Sheet.jsx';
import { WISH_STATUSES, WISH_SORTS, wishSets, statusCounts } from '../../lib/wishlistView.js';
import { domainIcon } from '../../lib/symbols.js';
import { setImage } from '../../lib/setImages.js';
import { DOMAIN_COLORS, domainLabel } from '../../data/sampleCards.js';
import { t } from '../../lib/i18n.js';

const DOMS = Object.keys(DOMAIN_COLORS).filter(d => d !== 'colorless');

/**
 * Feuille de filtres des « Souhaits » (téléphone, maquette écran 2) : statut
 * (grille 2 colonnes), boosters qui défilent, 6 runes, priorité, tri ;
 * « Tout effacer » en tête, « Voir N souhaits » en pied (en direct).
 */
export default function WishFilterSheet({ open, onClose, rows, resultCount, view, setView }) {
  const counts = statusCounts(rows);
  const sets = wishSets(rows);
  const toggleList = (key, v) => setView({ [key]: view[key].includes(v) ? view[key].filter(x => x !== v) : [...view[key], v] });
  const clear = () => setView({ status: 'todo', sets: [], domains: [], priority: 0 });
  return (
    <Sheet open={open} onClose={onClose} title={t('collection.filtres')}
      action={<button type="button" onClick={clear}>{t('collection.tout_effacer')}</button>}
      footer={<button type="button" className="go" onClick={onClose}>{t('collection.voir_souhait_s', { n: resultCount })}</button>}>
      <div className="h6">{t('collection.statut')}</div>
      <div className="statm">
        {WISH_STATUSES.map(s => (
          <button key={s.id} type="button" className={view.status === s.id ? 'on' : ''} style={{ '--k': s.color }}
            aria-pressed={view.status === s.id} onClick={() => setView({ status: s.id })}>
            <i aria-hidden="true" />{s.label}<small>{counts[s.id] ?? 0}</small>
          </button>
        ))}
      </div>
      <div className="h6">{t('collection.extensions')}</div>
      <div className="setsm">
        {sets.map(s => {
          const img = setImage(s);
          const on = view.sets.includes(s);
          return (
            <button key={s} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => toggleList('sets', s)} aria-label={s} title={s}>
              {img ? <img src={img} alt="" loading="lazy" /> : <span className="emb" aria-hidden="true">{s}</span>}
              {s}
            </button>
          );
        })}
      </div>
      <div className="h6">{t('collection.domaines')}</div>
      <div className="domm">
        {DOMS.map(d => {
          const ic = domainIcon(d);
          const on = view.domains.includes(d);
          return (
            <button key={d} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => toggleList('domains', d)} aria-label={domainLabel(d)} title={domainLabel(d)}>
              {ic ? <img src={ic} alt="" /> : null}{domainLabel(d)}
            </button>
          );
        })}
      </div>
      <div className="h6">{t('souhaits.priorite')}</div>
      <div className="priom">
        {[1, 2, 3].map(p => (
          <button key={p} type="button" className={view.priority === p ? 'on' : ''} aria-pressed={view.priority === p}
            onClick={() => setView(v => ({ priority: v.priority === p ? 0 : p }))} aria-label={`${'★'.repeat(p)}`}>
            {'★'.repeat(p)}
          </button>
        ))}
      </div>
      <div className="h6">{t('collection.tri_2')}</div>
      <select className="sortm" value={view.sort} onChange={e => setView({ sort: e.target.value })} aria-label={t('collection.trier')}>
        {WISH_SORTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
    </Sheet>
  );
}
