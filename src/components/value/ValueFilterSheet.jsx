import React from 'react';

import Sheet from '../common/Sheet.jsx';
import { VALUE_FILTERS, VALUE_SORTS } from '../../lib/valueView.js';
import { RARITIES } from '../../lib/cardQuery.js';
import { rarityIcon } from '../../lib/symbols.js';
import { rarityLabel } from '../../data/sampleCards.js';
import { setImage } from '../../lib/setImages.js';
import { t } from '../../lib/i18n.js';

/**
 * Feuille de filtres de la « Vitrine des cotes » (téléphone, maquette V2) :
 * Afficher (grille 2 colonnes), boosters qui défilent, 5 gemmes (boutons 44 px),
 * tri ; pied doré « Voir N cartes » (en direct) et « Tout effacer » en tête.
 */
export default function ValueFilterSheet({ open, onClose, view, setView, counts, sets, resultCount }) {
  const toggleList = (key, v) => setView({ [key]: view[key].includes(v) ? view[key].filter(x => x !== v) : [...view[key], v] });
  const clear = () => setView({ show: 'all', sets: [], rarities: [] });
  return (
    <Sheet open={open} onClose={onClose} title={t('collection.filtres')}
      action={<button type="button" onClick={clear}>{t('collection.tout_effacer')}</button>}
      footer={<button type="button" className="go" onClick={onClose}>{t('valeur.voir_carte_s', { n: resultCount })}</button>}>
      <div className="h6">{t('valeur.afficher')}</div>
      <div className="statm">
        {VALUE_FILTERS.map(f => (
          <button key={f.id} type="button" className={view.show === f.id ? 'on' : ''} aria-pressed={view.show === f.id} onClick={() => setView({ show: f.id })}>
            {f.label}<small>{counts[f.id] ?? 0}</small>
          </button>
        ))}
      </div>
      <div className="h6">{t('collection.extensions')}</div>
      <div className="setsm">
        {sets.map(s => {
          const img = setImage(s.set);
          const on = view.sets.includes(s.set);
          return (
            <button key={s.set} type="button" className={on ? 'on' : ''} aria-pressed={on} title={s.name} onClick={() => toggleList('sets', s.set)}>
              {img ? <img src={img} alt="" loading="lazy" /> : <span className="emb">{s.set}</span>}
              {s.set}
            </button>
          );
        })}
      </div>
      <div className="h6">{t('cartes.rarete')}</div>
      <div className="vgemm">
        {RARITIES.map(r => {
          const ic = rarityIcon(r);
          const on = view.rarities.includes(r);
          return (
            <button key={r} type="button" className={on ? 'on' : ''} aria-pressed={on} title={rarityLabel(r)} aria-label={rarityLabel(r)} onClick={() => toggleList('rarities', r)}>
              {ic ? <img src={ic} alt="" /> : <span className="text-[12px] font-bold text-rift-200">{rarityLabel(r).slice(0, 2)}</span>}
            </button>
          );
        })}
      </div>
      <div className="h6">{t('collection.tri_2')}</div>
      <select className="sortm" value={view.sort} onChange={(e) => setView({ sort: e.target.value })} aria-label={t('collection.trier')}>
        {VALUE_SORTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
    </Sheet>
  );
}
