import React from 'react';

import { Search } from 'lucide-react';

import { VALUE_FILTERS } from '../../lib/valueView.js';
import { RARITIES } from '../../lib/cardQuery.js';
import { rarityIcon } from '../../lib/symbols.js';
import { rarityLabel } from '../../data/sampleCards.js';
import { setImage } from '../../lib/setImages.js';
import { t } from '../../lib/i18n.js';

/**
 * Panneau de filtres de la « Vitrine des cotes » (PC, 240 px, même style que
 * l'Atelier) : recherche, « Afficher » avec les nombres, boosters (3 par ligne,
 * emblème hexagonal quand le booster n'existe pas), 5 gemmes de rareté.
 * `sets` : [{ set, name }] dans l'ordre du catalogue.
 */
export default function ValueFilters({ view, setView, setQuery, counts, sets }) {
  const toggleList = (key, v) => setView({ [key]: view[key].includes(v) ? view[key].filter(x => x !== v) : [...view[key], v] });
  return (
    <aside className="fpan" aria-label={t('collection.filtres')}>
      <div className="qbar">
        <Search aria-hidden="true" />
        <span className="sr-only">{t('nav.chercher_une_carte')}</span>
        <input type="text" value={view.query} onChange={(e) => setQuery(e.target.value)} spellCheck={false}
          placeholder={t('valeur.chercher_une_carte')} aria-label={t('nav.chercher_une_carte')} />
      </div>
      <div>
        <div className="cap">{t('valeur.afficher')}</div>
        <div className="st3" role="group" aria-label={t('valeur.afficher')}>
          {VALUE_FILTERS.map(f => (
            <button key={f.id} type="button" className={view.show === f.id ? 'on' : ''} aria-pressed={view.show === f.id} onClick={() => setView({ show: f.id })}>
              {f.label}<small>{counts[f.id] ?? 0}</small>
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="cap">{t('collection.extensions')}{view.sets.length > 0 && <button type="button" onClick={() => setView({ sets: [] })}>{t('valeur.effacer')}</button>}</div>
        <div className="sets6" role="group" aria-label={t('collection.extensions')}>
          {sets.map(s => {
            const img = setImage(s.set);
            const on = view.sets.includes(s.set);
            return (
              <button key={s.set} type="button" className={on ? 'on' : ''} aria-pressed={on} title={s.name} aria-label={s.name}
                onClick={() => toggleList('sets', s.set)}>
                {img ? <img src={img} alt="" loading="lazy" /> : <span className="emb">{s.set}</span>}
                {s.set}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <div className="cap">{t('cartes.rarete')}{view.rarities.length > 0 && <button type="button" onClick={() => setView({ rarities: [] })}>{t('valeur.effacer')}</button>}</div>
        <div className="gem5" role="group" aria-label={t('cartes.rarete')}>
          {RARITIES.map(r => {
            const ic = rarityIcon(r);
            const on = view.rarities.includes(r);
            return (
              <button key={r} type="button" className={on ? 'on' : ''} aria-pressed={on} title={rarityLabel(r)} aria-label={rarityLabel(r)}
                onClick={() => toggleList('rarities', r)}>
                {ic ? <img src={ic} alt="" /> : <span className="text-[12px] font-bold text-rift-200">{rarityLabel(r).slice(0, 2)}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
