import React from 'react';
import { Trash2 } from 'lucide-react';
import { t } from '../../../lib/i18n.js';
import { estimateText, euro } from '../../../lib/prices.js';
import { LANGUAGES } from '../../../data/sampleCards.js';
import { conditionShort } from '../../../lib/conditions.js';
import { gradeLabel } from '../../../lib/grading.js';
import { zbtn, zbtnP } from './shared.jsx';

/** « Ma collection » tab of the Reliquary: owned copies, quantity buttons, add / promo / paid-price actions. */
export default function CopiesTab({
  cardId, language, owned, ownedTotal, ownedValue, org, borrowedFrom, borrowLine, onAddCopy, onAddCopies,
  onRemoveCopy, onUpdateCard, setMoving, setForgeOpen, setTab, setShowPaid, toggleWish,
}) {
  return ownedTotal > 0 ? (
  <>
    <div className="flex items-center gap-4 mb-3.5">
      <div className="hexagon w-[72px] h-[82px] grid place-items-center font-display text-[30px] font-bold text-rift-900" style={{ background: 'linear-gradient(160deg,#e8c973,#a8893a)' }}>{ownedTotal}</div>
      <p className="text-[13px] text-rift-400"><b className="block text-[16px] text-rift-100">{t('collection.exemplaire_s_dans_ta_collection', { n: ownedTotal })}</b>
        {t('collection.exemplaire_s_libre_s', { n: owned.reduce((n, s) => n + (s.loanId || s.deckId ? 0 : s.quantity), 0) })} · {t('collection.version_s', { n: owned.length })}{ownedValue?.priced > 0 && <> · {t('collection.valeur')} {estimateText(ownedValue)}</>}</p>
    </div>
    {owned.map(s => {
      const lg = LANGUAGES.find(l => l.value === s.language);
      const place = s.loanId ? t('collection.pretee') : s.deckId ? t('collection.deck', { name: org?.decks?.byId?.get(s.deckId)?.name || '…' }) : s.boxId ? t('collection.boite', { name: org?.boxes?.byId?.get(s.boxId)?.name || '…' }) : t('collection.sans_emplacement');
      return (
        <div key={s.key} className="grid grid-cols-[auto_1fr_auto_auto] gap-3.5 items-center px-3 py-2.5 border border-rift-600 bg-[#0a1220aa] mb-1.5">
          <div className="hexagon w-9 h-10 grid place-items-center font-bold text-[12px] text-rift-100 bg-rift-700" style={s.foil ? { background: 'linear-gradient(135deg,#ff5fa2,#ffd86b,#6bffb8,#6bc7ff,#b06bff)', color: '#0a1220' } : undefined}>{s.foil ? '★' : lg?.short || s.language}</div>
          <div>
            <b className="text-rift-100 text-[13.5px]">{lg?.label || s.language}{s.foil ? ' · Foil' : ''} · {conditionShort(s.condition)}{s.promo ? ` · ${t('cartes.promo')}` : ''}{s.grade ? ` · ${gradeLabel(s.grade)}` : ''}</b>
            <small className="block text-rift-500 text-[12px]">📦 {place}
              {org?.moveStack && s.copyIds && <button type="button" onClick={() => setMoving(s)} className="ml-2 font-semibold text-gold-400 hover:underline">{t('collection.ranger')}</button>}
            </small>
          </div>
          <div className="text-rift-400 text-[12px] text-right">{s.paid > 0 ? `${t('collection.paye')} ${euro(s.paid)}` : <span className="opacity-60">{t('collection.prix_paye')}</span>}</div>
          <div className="flex items-center gap-1">
            {onRemoveCopy && <button type="button" onClick={() => onRemoveCopy(s)} aria-label={s.quantity === 1 ? t('collection.supprimer_cet_exemplaire') : t('collection.un_exemplaire_de_moins')} className={`w-7 h-[30px] border border-rift-600 font-bold ${s.quantity === 1 ? 'text-state-bad' : 'text-gold-400'}`}>{s.quantity === 1 ? <Trash2 className="w-3.5 h-3.5 mx-auto" /> : '−'}</button>}
            <span className="min-w-[26px] text-center font-bold text-gold-400">{s.quantity}</span>
            {onRemoveCopy && <button type="button" onClick={() => (onAddCopies ? onAddCopies({ cardId, quantity: 1, language: s.language, foil: s.foil, condition: s.condition, boxId: s.boxId, deckId: s.deckId }) : onAddCopy(cardId, s.language || language))} aria-label={t('collection.ajouter_un_exemplaire')} className="w-7 h-[30px] border border-rift-600 text-gold-400 font-bold">+</button>}
          </div>
        </div>
      );
    })}
    {borrowLine}
    <div className="flex gap-2 mt-3 flex-wrap">
      <button type="button" className={zbtnP} onClick={() => (onAddCopies ? setForgeOpen(true) : onAddCopy(cardId, language))}>+ {t('collection.ajouter_un_exemplaire')}</button>
      {onUpdateCard && <button type="button" className={zbtn} onClick={() => { const s = owned[0]; onUpdateCard(s, { ...s, promo: !s.promo }); }}>{owned[0]?.promo ? t('collection.ce_ne_sont_pas_des_promos') : t('collection.marquer_comme_promo')}</button>}
      {onUpdateCard && <button type="button" className={zbtn} onClick={() => { setTab('price'); setShowPaid(true); }}>{t('collection.modifier_mon_prix_paye')}</button>}
    </div>
  </>
  ) : (
  <div className="text-rift-500 py-[30px] text-center">{t('collection.tu_n_as_pas_encore_cette')}
    {borrowedFrom && borrowLine}
    <div className="flex gap-2 mt-3 justify-center flex-wrap">
      <button type="button" className={zbtnP} onClick={() => (onAddCopies ? setForgeOpen(true) : onAddCopy(cardId, language))}>+ {t('collection.ajouter_un_exemplaire')}</button>
      <button type="button" className={zbtn} onClick={toggleWish}>♥ {t('collection.ajouter_aux_souhaits')}</button>
    </div>
  </div>
  );
}
