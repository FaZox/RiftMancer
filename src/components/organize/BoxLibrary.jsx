import React, { useMemo, useState } from 'react';
import { Package, Plus, Search } from 'lucide-react';

import BinderObject from './BinderObject.jsx';
import EmptyState from '../common/EmptyState.jsx';
import { cardMatches, groupCopies, whereIs } from '../../lib/boxes.js';
import { slotsLabel } from '../../lib/binder.js';
import { displayName } from '../../lib/cardLocale.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { estimateText } from '../../lib/prices.js';
import { t } from '../../lib/i18n.js';

export function Hex({ value, label, tone = '' }) {
  return <span className={`bl-hex ${tone}`}><b>{value}</b><small>{label}</small></span>;
}

/**
 * « Ma bibliothèque » (PC et téléphone) : les classeurs et les boîtes sur une étagère,
 * à leur vraie taille. Un appui sort le rangement du rang (son contenu en bref dessous),
 * un second l'ouvre. « Où est ma carte ? » éclaire le rangement qui la contient.
 * PC : les cartes à placer se glissent sur un rangement (`onDropCards(boxId)(cardId)`).
 */
export default function BoxLibrary({ summary, copies, selectedId, onSelect, onOpen, onEdit, onStore, onCreate, onOpenUnplaced, onDropCards = null, title = true }) {
  const [query, setQuery] = useState('');
  const searching = query.trim().length > 1;
  const found = useMemo(
    () => (searching ? whereIs(copies, d => cardMatches(d, query, displayName(d))) : null),
    [copies, query, searching],
  );
  const hit = found && summary.items.find(i => found.has(i.box.id));
  // hors recherche et sans choix : le rangement le plus rempli est déjà sorti
  const fullest = summary.items.reduce((a, i) => (!a || i.n > a.n ? i : a), null);
  const selected = (found ? (found.has(selectedId) ? summary.items.find(i => i.box.id === selectedId) : hit) : summary.items.find(i => i.box.id === selectedId) || fullest) || null;
  const shownId = selected?.box.id;
  const inside = useMemo(() => (shownId ? groupCopies(copies.filter(c => !c.deleted && c.boxId === shownId)).slice(0, 14) : []), [copies, shownId]);
  const todo = useMemo(() => groupCopies(summary.unplaced.copies), [summary]);
  const here = selected && found?.get(selected.box.id);
  const placed = summary.items.reduce((n, i) => n + i.n, 0);

  const click = (id) => (selected?.box.id === id ? onOpen(id) : onSelect(id));

  return (
    <div className="bl">
      <div className="bl-head">
        {title && (
          <div className="bl-title">
            <h1>{t('boites.ma_bibliotheque')}</h1>
            <p>{t('boites.resume', { n: t('boites.rangement', { n: summary.items.length }), m: t('echanges.cartes_rangees', { n: placed }) })}</p>
          </div>
        )}
        {summary.items.length > 0 && (
          <label className="bl-find">
            <Search className="w-4 h-4" aria-hidden="true" />
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={t('boites.ou_est_ma_carte')} aria-label={t('boites.ou_est_ma_carte')} spellCheck={false} />
          </label>
        )}
        <button type="button" className="btn-secondary bl-new" onClick={onCreate}><Plus className="w-4 h-4" /> {t('boites.ajouter_un_classeur')}</button>
      </div>

      {summary.items.length === 0 ? (
        <EmptyState icon={Package} title={t('boites.aucune_boite')} hint={t('boites.cree_en_une_pour_ranger_tes')} actionLabel={t('boites.ajouter_un_classeur')} onAction={onCreate} />
      ) : (
        <div className="bl-shelf">
          {summary.items.map(it => (
            <BinderObject key={it.box.id} box={it.box} kind={it.kind} out={selected?.box.id === it.box.id} dim={!!found && !found.has(it.box.id)}
              label={`${it.box.name} · ${t('echanges.n_cartes', { n: it.n })}`}
              onClick={() => click(it.box.id)} onDropCards={onDropCards ? onDropCards(it.box.id) : null} />
          ))}
        </div>
      )}

      {found && !hit && <p className="bl-none" role="status">{t('boites.dans_aucun_rangement')}</p>}
      {selected && (
        <section className="bl-panel hero" aria-live="polite">
          <div className="bl-who">
            <h2>{selected.box.name}</h2>
            {here
              ? <p className="ok">{t('boites.trouvee_ici', { n: here.length })}{slotsLabel(here.filter(c => c.binderPage).map(c => [c.binderPage, c.binderSlot])) && ` · ${slotsLabel(here.filter(c => c.binderPage).map(c => [c.binderPage, c.binderSlot]))}`}</p>
              : <p>{[selected.box.brand, selected.kind === 'binder' ? t('boites.classeur') : t('boites.boite'), t('collection.extension_2', { n: selected.sets })].filter(Boolean).join(' · ')}</p>}
          </div>
          <div className="bl-kpis">
            <Hex value={selected.n} label={t('collection.cartes')} />
            <Hex value={estimateText(selected)} label={t('boites.valeur')} tone="ok" />
          </div>
          {inside.length > 0 && (
            <div className="bl-tray">
              {inside.map(g => (
                <span key={g.cardData.id} className="bl-card" title={displayName(g.cardData)}>
                  <img src={thumbSrc(g.cardData.id)} alt={displayName(g.cardData)} loading="lazy" draggable={false} onError={e => handleImageError(e, g.cardData.id)} />
                  {g.n > 1 && <em>{g.n}</em>}
                </span>
              ))}
            </div>
          )}
          <div className="bl-acts">
            <button type="button" className="btn-ghost" onClick={() => onEdit(selected.box)}>{t('boites.modifier')}</button>
            <button type="button" className="btn-secondary" onClick={() => onStore(selected.box)}>{t('boites.mettre_des_cartes')}</button>
            <button type="button" className="btn-primary" onClick={() => onOpen(selected.box.id, here ? query : '')}>{t('boites.ouvrir')}</button>
          </div>
        </section>
      )}

      {todo.length > 0 && (
        <section className="bl-panel todo">
          <Hex value={summary.unplaced.n} label="" tone="bad" />
          <div className="bl-who">
            <h2>{t('boites.cartes_a_placer')}</h2>
            <p>{onDropCards && summary.items.length ? t('boites.glisse_les') : t('boites.sans_rangement')}</p>
          </div>
          <div className="bl-tray">
            {todo.slice(0, 12).map(g => (
              <span key={g.cardData.id} className="bl-card" draggable={!!onDropCards} title={displayName(g.cardData)}
                onDragStart={(e) => { e.dataTransfer.setData('application/x-rm-card', g.cardData.id); e.dataTransfer.effectAllowed = 'move'; }}>
                <img src={thumbSrc(g.cardData.id)} alt={displayName(g.cardData)} loading="lazy" draggable={false} onError={e => handleImageError(e, g.cardData.id)} />
                {g.n > 1 && <em>{g.n}</em>}
              </span>
            ))}
          </div>
          <div className="bl-acts">
            <button type="button" className="btn-ghost" onClick={onOpenUnplaced}>{t('boites.voir_tout')}</button>
            <button type="button" className="btn-secondary" disabled={!selected} onClick={() => onStore(selected.box)}>
              {selected ? t('boites.ranger_dans', { name: selected.box.name }) : t('boites.choisis_un_rangement')}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
