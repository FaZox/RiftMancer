import React, { useMemo, useState } from 'react';
import { Check, ScanLine, Search } from 'lucide-react';

import { BinderCover } from './BinderObject.jsx';
import { Hex } from './BoxLibrary.jsx';
import RoomDialog from './RoomDialog.jsx';
import { cardMatches, groupCopies, movableCopies, moveCopies, unplacedCopies } from '../../lib/boxes.js';
import { displayName } from '../../lib/cardLocale.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { offerUndo } from '../../lib/undo.js';
import { t } from '../../lib/i18n.js';

const STEP = 60;

/**
 * « Mettre des cartes dans … » : on coche les images des cartes glissées dans le vrai
 * classeur. Deux listes : celles sans rangement, ou toutes (recherche) ; ou le scanner.
 */
export default function StoreCards({ box, kind, count, copies, collection, onScan, onClose }) {
  const loose = useMemo(() => groupCopies(unplacedCopies(copies)), [copies]);
  const [tab, setTab] = useState(loose.length ? 'todo' : 'find');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(() => new Map()); // cardId → nombre d'exemplaires
  const [max, setMax] = useState(STEP);
  const all = useMemo(() => (tab === 'find' ? groupCopies(movableCopies(copies, box.id)) : loose), [tab, copies, box.id, loose]);
  const shown = useMemo(() => all.filter(g => cardMatches(g.cardData, query, displayName(g.cardData))), [all, query]);
  const total = [...picked.values()].reduce((a, b) => a + b, 0);

  const pick = (g, n) => setPicked(p => { const m = new Map(p); if (n > 0) m.set(g.cardData.id, Math.min(n, g.n)); else m.delete(g.cardData.id); return m; });
  const changeTab = (id) => { setTab(id); setPicked(new Map()); setMax(STEP); };
  const allOn = shown.length > 0 && shown.every(g => picked.get(g.cardData.id) === g.n);
  const toggleAll = () => setPicked(allOn ? new Map() : new Map(shown.map(g => [g.cardData.id, g.n])));

  const store = () => {
    // les exemplaires sans rangement partent en premier, puis ceux des autres boîtes
    const free = new Set(unplacedCopies(copies).map(c => c.id));
    const ids = all.flatMap(g => [...g.ids].sort((a, b) => free.has(b) - free.has(a)).slice(0, picked.get(g.cardData.id) || 0));
    if (!ids.length) return;
    const undo = moveCopies(collection, copies, ids, box.id);
    offerUndo({ message: t('boites.exemplaire_s_range_s_dans', { n: ids.length, name: box.name }), run: undo });
    onClose();
  };

  return (
    <RoomDialog title={t('boites.mettre_dans', { name: box.name })} hint={t('boites.coche_ce_que_tu_glisses')} onClose={onClose}
      aside={(
        <>
          <BinderCover box={box} kind={kind} />
          <div className="sc-count">
            <Hex value={count} label={t('boites.avant')} />
            <span aria-hidden="true">→</span>
            <Hex value={count + total} label={t('boites.apres')} />
          </div>
        </>
      )}
      footer={(
        <>
          <b className="sc-n" role="status">{t('boites.cartes_cochees', { n: total })}</b>
          <span className="grow" />
          <button type="button" className="btn-ghost" disabled={!shown.length} onClick={toggleAll}>{allOn ? t('boites.tout_decocher') : t('boites.tout_cocher')}</button>
          <button type="button" className="btn-primary" disabled={!total} onClick={store}>{t('boites.mettre_dedans', { n: total })}</button>
        </>
      )}>
      <div className="sc-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'todo'} onClick={() => changeTab('todo')}><b>{t('boites.a_placer')}</b><small>{t('boites.sans_boite', { n: loose.reduce((n, g) => n + g.n, 0) })}</small></button>
        <button type="button" role="tab" aria-selected={tab === 'find'} onClick={() => changeTab('find')}><b>{t('boites.chercher')}</b><small>{t('boites.dans_toute_la_collection')}</small></button>
        <button type="button" onClick={onScan}><b><ScanLine size={15} aria-hidden="true" /> {t('boites.scanner')}</b><small>{t('boites.une_page_entiere')}</small></button>
      </div>
      <label className="bl-find sc-find">
        <Search className="w-4 h-4" aria-hidden="true" />
        <input type="search" value={query} onChange={e => { setQuery(e.target.value); setMax(STEP); }} placeholder={t('boites.par_nom_ou_numero')} aria-label={t('boites.par_nom_ou_numero')} spellCheck={false} />
      </label>
      {!shown.length && <p className="bl-none">{all.length ? t('boites.aucune_carte_trouvee') : t('boites.aucun_exemplaire_sans_emplacement')}</p>}
      <div className="sc-grid">
        {shown.slice(0, max).map(g => {
          const name = displayName(g.cardData);
          const n = picked.get(g.cardData.id) || 0;
          return (
            <div key={g.cardData.id} className={`sc-card ${n ? 'on' : ''}`}>
              <button type="button" aria-pressed={n > 0} aria-label={t('boites.cocher', { name })} onClick={() => pick(g, n ? 0 : g.n)}>
                <img src={thumbSrc(g.cardData.id)} alt="" loading="lazy" onError={e => handleImageError(e, g.cardData.id)} />
                <i>{n > 0 && <Check size={14} strokeWidth={3} />}</i>
              </button>
              <p title={name}>{name}</p>
              {n > 0 && g.n > 1 ? (
                <span className="sc-step">
                  <button type="button" aria-label={t('boites.un_de_moins')} onClick={() => pick(g, n - 1)}>−</button>
                  <b>{n}/{g.n}</b>
                  <button type="button" aria-label={t('boites.un_de_plus')} disabled={n >= g.n} onClick={() => pick(g, n + 1)}>+</button>
                </span>
              ) : <small>× {g.n}</small>}
            </div>
          );
        })}
      </div>
      {shown.length > max && <button type="button" className="btn-secondary bl-more" onClick={() => setMax(m => m + STEP * 2)}>{t('boites.voir_les_autres', { n: shown.length - max })}</button>}
    </RoomDialog>
  );
}
