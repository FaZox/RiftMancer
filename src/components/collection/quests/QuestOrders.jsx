import React from 'react';
import { PackageCheck } from 'lucide-react';
import { displayName } from '../../../lib/cardLocale.js';
import { euro } from '../../../lib/prices.js';
import { handleImageError, thumbSrc } from '../../../lib/nativeAssets.js';
import { t } from '../../../lib/i18n.js';

/** Cards ordered and not received yet (`orders`: [{ id, foil, price, card }]): received ones join the collection. */
export default function QuestOrders({ mobile, orders, onReceive, onCancel, onOpen, onBack }) {
  const ids = orders.map(o => o.id);
  return (
    <>
      <button type="button" className="btn-secondary" onClick={onBack}>‹ {t('collection.q_quetes')}</button>
      <h1 className={`mt-4 font-display font-bold text-rift-100 leading-tight ${mobile ? 'text-[24px]' : 'text-[34px]'}`}>{t('collection.q_commandes')}</h1>
      <p className="mt-1 text-[14px] text-rift-300">{t('collection.q_en_route', { n: orders.length })} · ≈ {euro(orders.reduce((s, o) => s + o.price, 0))}</p>
      <p className="mt-1 text-[13px] text-rift-400 max-w-[720px]">{t('collection.q_commandes_aide')}</p>
      <button type="button" className="btn-primary mt-4" onClick={() => onReceive(orders)}><PackageCheck className="w-4 h-4" aria-hidden="true" /> {t('collection.q_tout_recu', { n: orders.length })}</button>
      <ul className={`mt-6 grid gap-x-3 gap-y-5 ${mobile ? 'grid-cols-2' : ''}`} style={mobile ? undefined : { gridTemplateColumns: 'repeat(auto-fill, 150px)' }}>
        {orders.map(o => (
          <li key={`${o.id}|${o.foil}`} className="min-w-0">
            <button type="button" className="block w-full" aria-label={displayName(o.card)} onClick={() => onOpen(o.id, { list: ids })}>
              <img src={thumbSrc(o.id)} alt="" loading="lazy" onError={(e) => handleImageError(e, o.id)} className="block w-full h-auto" />
            </button>
            <p className="mt-1 text-[13px] text-rift-100 truncate">{displayName(o.card)}{o.foil && <span className="text-gold-400"> · {t('cartes.foil')}</span>}</p>
            <div className="mt-1 flex gap-1.5">
              <button type="button" className={`chip flex-1 justify-center ${mobile ? '!h-11' : ''}`} onClick={() => onReceive([o])}>{t('collection.q_recue')}</button>
              <button type="button" className={`chip ${mobile ? '!h-11' : ''}`} aria-label={t('collection.q_annuler_commande', { name: displayName(o.card) })} onClick={() => onCancel(o)}>✕</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
