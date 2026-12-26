import React from 'react';
import { Plus, Minus, Trash2 } from 'lucide-react';
import { t } from '../../../lib/i18n.js';

/** « Dans le deck » counter shown when the sheet is opened from a deck (phone and PC variants). */
export default function DeckUsage({ deckControls, mobile }) {
  return mobile ? (
            <div className="add !flex !items-center !justify-start gap-3 !bg-none !bg-rift-800 !text-rift-100 border border-gold-500/50" style={{ clipPath: 'none', borderRadius: 2 }}>
              <span className="text-[13px] text-rift-300">{deckControls.label || t('collection.dans_le_deck')}</span>
              <button type="button" onClick={deckControls.onMinus} disabled={!deckControls.count} aria-label={t('collection.un_exemplaire_de_moins_dans_le')} className="w-9 h-9 border border-rift-600 flex items-center justify-center disabled:opacity-30">{deckControls.count === 1 ? <Trash2 className="w-4 h-4 text-state-bad" /> : <Minus className="w-4 h-4" />}</button>
              <b className="font-display text-xl text-gold-400 min-w-6 text-center">{deckControls.count}</b>
              <button type="button" onClick={deckControls.onPlus} aria-label={t('collection.un_exemplaire_de_plus_dans_le')} className="w-9 h-9 bg-gold-500 text-rift-900 flex items-center justify-center"><Plus className="w-4 h-4" /></button>
            </div>
  ) : (
              <div className="mb-4 flex items-center gap-3 min-h-[46px] px-3 bg-rift-800 border border-gold-500/50">
                <span className="text-sm text-rift-300 mr-auto">{deckControls.label || t('collection.dans_le_deck')}</span>
                <button type="button" onClick={deckControls.onMinus} disabled={!deckControls.count} aria-label={t('collection.un_exemplaire_de_moins_dans_le')}
                  className="w-9 h-9 flex items-center justify-center border border-rift-600 disabled:opacity-30">{deckControls.count === 1 ? <Trash2 className="w-4 h-4 text-state-bad" /> : <Minus className="w-4 h-4" />}</button>
                <span className="w-8 text-center font-display text-xl font-bold text-gold-400">{deckControls.count}</span>
                <button type="button" onClick={deckControls.onPlus} aria-label={t('collection.un_exemplaire_de_plus_dans_le')} className="w-9 h-9 flex items-center justify-center bg-gold-500 text-rift-900"><Plus className="w-4 h-4" /></button>
              </div>
  );
}
