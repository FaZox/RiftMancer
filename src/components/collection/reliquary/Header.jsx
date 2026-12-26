import React from 'react';
import EnergyBadge from '../../common/EnergyBadge.jsx';
import { Heart } from 'lucide-react';
import { t } from '../../../lib/i18n.js';
import { MASK_ICON, rarityIcon, domainIcon, typeIcon } from '../../../lib/symbols.js';
import { domainLabel, typeLabel } from '../../../data/sampleCards.js';
import { maskStyle, idSpan } from './shared.jsx';

/** Title block of the PC dossier: set · number, name, identity chips, « Ma collection » and wish buttons. */
export default function Header({ cardData, name, domains, mightIcon, onAddCopies, forgeOpen, setForgeOpen, toggleWish, currentWanted }) {
  return (
    <>
            <div className="text-[12px] tracking-[.2em] uppercase text-gold-400 flex gap-2.5 items-center">
              {rarityIcon(cardData.rarity) && <img src={rarityIcon(cardData.rarity)} alt="" className="w-4 h-4 object-contain" />}
              <span>{cardData.setName} · {cardData.code?.split('/')[0] || cardData.collectorNumber}</span>
            </div>
            <h2 className="font-display text-[38px] leading-[1.1] font-bold text-rift-100 tracking-[.02em] mt-1.5 mb-2.5">{name}</h2>
            <div className="flex flex-wrap gap-2 mb-[18px]">
              <span className={idSpan}>{typeIcon(cardData.type) && <span className="block w-4 h-4" style={maskStyle(typeIcon(cardData.type))} aria-hidden="true" />}{typeLabel(cardData.type)}</span>
              <span className={idSpan}>{domains.map(d => domainIcon(d) && <img key={d} src={domainIcon(d)} alt="" className="w-4 h-4" />)}{domains.map(domainLabel).join(' / ') || '—'}</span>
              {cardData.energy != null && <span className={idSpan}><EnergyBadge value={cardData.energy} size="inline" /> {t('cartes.energie')}</span>}
              {cardData.might != null && <span className={idSpan}>{mightIcon ? <span className="block w-4 h-4" style={maskStyle(MASK_ICON.might)} aria-hidden="true" /> : '⚔'} {cardData.might} {t('cartes.puissance')}</span>}
              {onAddCopies && (
                <button type="button" onClick={() => setForgeOpen(o => !o)} aria-pressed={forgeOpen}
                  className={`${idSpan} !border-gold-400 !text-rift-900 font-extrabold hover:brightness-110`} style={{ background: 'linear-gradient(160deg,#e8c973,#a8893a)' }}>＋ {t('nav.ma_collection')}</button>
              )}
              <button type="button" onClick={toggleWish} aria-pressed={currentWanted > 0}
                aria-label={currentWanted > 0 ? t('collection.retirer_des_souhaits') : t('collection.ajouter_aux_souhaits')}
                className={`${idSpan} ${onAddCopies ? '' : 'ml-auto'} !border-[#ff8a8066] !text-[#ff8a80]`}>
                <Heart className={`w-3.5 h-3.5 ${currentWanted > 0 ? 'fill-[#ff8a80]' : ''}`} aria-hidden="true" /> {t('collection.souhaits')}
              </button>
            </div>
    </>
  );
}
