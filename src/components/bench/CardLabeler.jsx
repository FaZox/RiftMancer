import React, { useState } from 'react';
import { Check, Pencil, Ban } from 'lucide-react';
import CardImage from '../common/CardImage.jsx';
import CardChooser from './CardChooser.jsx';
import { LEVEL_LABEL } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { t } from '../../lib/i18n.js';

const LEVEL_STYLE = {
  sure: 'text-[#7fd6a4] border-[#7fd6a4]/60',
  probable: 'text-[#f0c27a] border-[#f0c27a]/60',
  uncertain: 'text-[#ff8a80] border-[#ff8a80]/60',
};

/**
 * The scanner's proposal for one card and the user's decision (golden rule:
 * nothing is saved without it): « ✓ Confirmer » or « Corriger » (candidates,
 * search, or a code missing from the catalog). `onDecide(choice)` with
 * choice = { cardData } | { freeCode }. `onReject`: « Ce n'est pas une
 * carte » (grids only).
 */
export default function CardLabeler({ det, number, onDecide, onReject, busy = false }) {
  const [correcting, setCorrecting] = useState(false);
  const s = det.scanner;
  return (
    <div className="space-y-3">
      <div className="flex gap-3">
        {det.crop && <img src={det.crop} alt={t('scanner.carte_vue_par_le_scanner')} className="w-24 sm:w-28 flex-shrink-0 border border-rift-600 object-contain bg-rift-900" />}
        <div className="flex-1 min-w-0 space-y-1.5">
          <p className="text-[12px] uppercase tracking-wider text-rift-400">{number ? t('scanner.carte', { number }) : ''}{t('scanner.proposition_du_scanner')}</p>
          {s ? (
            <>
              <div className="flex items-center gap-2">
                <span className="w-12 flex-shrink-0 border border-rift-600"><CardImage cardData={s.cardData} /></span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-bold text-rift-100 leading-tight">{getLocalizedName(s.cardData, displayLanguage())}</span>
                  <span className="block text-xs text-rift-400">{s.key}{det.similarity != null ? ` · ${Math.round(det.similarity * 100)} %` : ''}</span>
                </span>
              </div>
              {det.level && (
                <span className={`inline-block px-2 py-0.5 text-[12px] font-semibold border ${LEVEL_STYLE[det.level] || ''}`}>{LEVEL_LABEL[det.level] || det.level}</span>
              )}
            </>
          ) : (
            <p className="text-sm text-[#ff8a80]">{t('scanner.carte_non_reconnue_choisissez_la')}</p>
          )}
          {det.level && det.level !== 'sure' && (
            <p className="text-[12px] text-rift-400">{t('scanner.le_scanner_hesite_cette_photo_est')}</p>
          )}
        </div>
      </div>
      <div className={`grid ${onReject ? 'grid-cols-3' : 'grid-cols-2'} gap-2`}>
        <button onClick={() => onDecide({ cardData: s.cardData })} disabled={!s || busy}
          className="btn-primary text-sm min-h-[48px] disabled:opacity-40"><Check className="w-4 h-4" /> {t('commun.confirmer')}</button>
        <button onClick={() => setCorrecting(true)} disabled={busy}
          className="btn-secondary text-sm min-h-[48px] !text-[#f0c27a] !border-[#f0c27a]/50"><Pencil className="w-4 h-4" /> {t('scanner.corriger')}</button>
        {onReject && (
          <button onClick={onReject} disabled={busy} className="btn-ghost text-xs min-h-[48px] border border-rift-600"><Ban className="w-4 h-4" /> {t('scanner.pas_une_carte')}</button>
        )}
      </div>
      {correcting && (
        <CardChooser
          candidates={det.candidates || []}
          initialQuery={s?.cardData?.name || ''}
          onChoose={(choice) => { setCorrecting(false); onDecide(choice); }}
          onCancel={() => setCorrecting(false)}
        />
      )}
    </div>
  );
}
