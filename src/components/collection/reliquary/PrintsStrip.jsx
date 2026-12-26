import React from 'react';
import { t } from '../../../lib/i18n.js';
import { thumbSrc, handleImageError } from '../../../lib/nativeAssets.js';
import { rarityIcon } from '../../../lib/symbols.js';
import { printKindLabel } from '../../../lib/prints.js';

/** « Impressions » tab of the Reliquary: the other printings of the card, one click to pivot to one. */
export default function PrintsStrip({ prints, cardData, stacks, cardId, pickPrint }) {
  return (
  <div className="grid gap-3.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))' }}>
    {(prints.length ? prints : [cardData]).map(p => {
      const n = stacks.filter(s => s.cardData.id === p.id).reduce((a, s) => a + s.quantity, 0);
      const cur = p.id === cardId;
      return (
        <button key={p.id} type="button" onClick={() => pickPrint(p.id)} aria-current={cur || undefined} className="text-center text-[12px] text-rift-400">
          <span className={`block mb-1.5 rounded-md ${cur ? 'ring-2 ring-gold-400' : ''} ${p.rarity === 'showcase' || p.rarity === 'epic' ? 'rf-holo rf-holo-on relative' : ''}`}>
            <img src={thumbSrc(p.id)} onError={e => handleImageError(e, p.id)} alt="" loading="lazy" className="w-full h-auto rounded-md" />
          </span>
          <b className="flex justify-center items-center gap-[5px] text-rift-100 text-[12px]">{rarityIcon(p.rarity) && <img src={rarityIcon(p.rarity)} alt="" className="w-3.5 h-3.5 object-contain" />}{p.setName || p.set}</b>
          {String(p.code || '').split('/')[0]} · {n ? <span className="text-state-ok">{t('collection.possedee')}</span> : t('collection.manquante')}
          {printKindLabel(p) && <span className="block text-rift-500">{printKindLabel(p)}</span>}
        </button>
      );
    })}
  </div>
  );
}
