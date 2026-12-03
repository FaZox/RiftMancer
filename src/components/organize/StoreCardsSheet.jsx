import React, { useMemo, useState } from 'react';

import { Search } from 'lucide-react';

import Sheet from '../common/Sheet.jsx';
import { groupCopies, unplacedCopies } from '../../lib/boxes.js';
import { displayName } from '../../lib/cardLocale.js';
import { thumbSrc, handleImageError } from '../../lib/nativeAssets.js';
import { offerUndo } from '../../lib/undo.js';
import { tx } from '../../lib/i18n.js';

/**
 * « Ranger des cartes ici » : feuille / dialogue listant les exemplaires sans
 * emplacement (recherche, cases à cocher, « tout cocher »), puis
 * collection.patchCopies(ids, { boxId }) avec « Annuler » (offerUndo).
 * PC : panneau latéral (Sheet), téléphone : feuille du bas.
 */
export default function StoreCardsSheet({ open, onClose, box, copies, collection, notify }) {
  const [q, setQ] = useState('');
  const [checked, setChecked] = useState(() => new Set()); // cardIds cochées

  const groups = useMemo(() => {
    const query = q.trim().toLowerCase();
    return groupCopies(unplacedCopies(copies)).filter(t =>
      !query || displayName(t.cardData).toLowerCase().includes(query)
      || (t.cardData.nameEn || '').toLowerCase().includes(query)
      || String(t.cardData.collectorNumber || '').includes(query));
  }, [copies, q]);

  const checkedIds = useMemo(() => {
    const ids = [];
    for (const g of groups) if (checked.has(g.cardData.id)) ids.push(...g.ids);
    return ids;
  }, [groups, checked]);

  const allChecked = groups.length > 0 && groups.every(g => checked.has(g.cardData.id));
  const toggle = (id) => setChecked(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleAll = () => setChecked(allChecked ? new Set() : new Set(groups.map(g => g.cardData.id)));

  const store = async () => {
    if (!checkedIds.length) return;
    collection.patchCopies(checkedIds, { boxId: box.id });
    offerUndo({
      message: tx('{n} exemplaire(s) rangé(s) dans « {name} »', { n: checkedIds.length, name: box.name }),
      run: () => collection.patchCopies(checkedIds, { boxId: null }),
    });
    notify?.(tx('✓ {n} exemplaire(s) rangé(s) dans « {name} »', { n: checkedIds.length, name: box.name }));
    setChecked(new Set());
    onClose?.();
  };

  return (
    <Sheet open={open} onClose={() => { setChecked(new Set()); setQ(''); onClose?.(); }}
      title={tx('Ranger des cartes ici')}
      action={<button type="button" onClick={toggleAll}>{allChecked ? tx('Tout décocher') : tx('Tout cocher')}</button>}
      footer={(
        <>
          <button type="button" className="cancel" onClick={onClose}>{tx('Annuler')}</button>
          <button type="button" className="go" disabled={!checkedIds.length} onClick={store}>
            {tx('Ranger ({n})', { n: checkedIds.length })}
          </button>
        </>
      )}>
      <div className="flex items-center gap-2 h-10 px-2.5 mb-2 bg-rift-800 border border-gold-500/50">
        <Search className="w-4 h-4 text-gold-500 flex-shrink-0" aria-hidden="true" />
        <input type="text" value={q} onChange={(e) => setQ(e.target.value)} spellCheck={false}
          placeholder={tx('Chercher une carte…')} aria-label={tx('Chercher une carte')}
          className="flex-1 min-w-0 bg-transparent outline-none text-[14px] text-rift-100 placeholder:text-rift-500" />
      </div>
      <p className="text-[12px] text-rift-400 mb-2">
        {tx('Exemplaires sans emplacement : coche ceux à ranger dans « {name} ».', { name: box.name })}
      </p>
      <div className="storelist">
        {groups.length === 0 && <p className="py-6 text-center text-sm text-rift-500">{tx('Aucun exemplaire sans emplacement.')}</p>}
        {groups.map(g => (
          <label key={g.cardData.id} className="row" style={{ display: 'grid', gridTemplateColumns: '30px 44px minmax(0,1fr) auto', gap: 10, alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #2a3a5544', cursor: 'pointer' }}>
            <input type="checkbox" checked={checked.has(g.cardData.id)} onChange={() => toggle(g.cardData.id)}
              aria-label={tx('Cocher {name}', { name: displayName(g.cardData) })} />
            <img src={thumbSrc(g.cardData.id)} alt="" loading="lazy" onError={(e) => handleImageError(e, g.cardData.id)} style={{ width: 44, borderRadius: 3 }} />
            <span style={{ minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 13, color: 'var(--r1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{displayName(g.cardData)}</b>
              <small style={{ fontSize: 11, color: 'var(--r5)' }}>{g.cardData.set} · #{String(g.cardData.collectorNumber || '').replace(/\/.*/, '')}</small>
            </span>
            <span className="n" style={{ font: '800 13px "Source Sans 3"', color: 'var(--g4)' }}>×{g.n}</span>
          </label>
        ))}
      </div>
      <p className="text-[11px] text-rift-500 mt-3">
        {tx('Tu peux aussi ranger depuis le zoom d’une carte (Ma collection → emplacement) ou avec « Ranger dans » au Scanner.')}
      </p>
    </Sheet>
  );
}
