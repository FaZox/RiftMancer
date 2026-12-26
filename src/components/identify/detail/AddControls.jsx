import React from 'react';
import { Plus, Minus, Trash2, Sparkles } from 'lucide-react';
import { t } from '../../../lib/i18n.js';

/** Quantity / foil / promo / language controls and the « Ajouter à la collection » button of a detection. */
export default function AddControls({
  cardData, localQuantity, setLocalQuantity, localFoil, setLocalFoil, foilOnly, localPromo, setLocalPromo,
  localLanguage, setLocalLanguage, onAddToScanner, onRemove,
}) {
  return (
    <>
          {/* Quantity, Foil & Promo controls */}
          {cardData && (
            <div className="flex items-center gap-3">
              {/* Quantity */}
              <div className="flex items-center gap-1">
                <span className="text-[12px] text-rift-400 uppercase tracking-wider mr-1">{t('cartes.qte')}</span>
                <button
                  aria-label={t('scanner.retirer_un_exemplaire')}
                  onClick={() => setLocalQuantity(q => Math.max(1, q - 1))}
                  className="w-10 h-10 lg:w-8 lg:h-8 rounded-lg bg-rift-700 border border-rift-600/40 flex items-center justify-center text-rift-300 hover:bg-rift-600 transition-colors"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  value={localQuantity}
                  onChange={(e) => {
                    const v = parseInt(e.target.value);
                    if (!isNaN(v)) setLocalQuantity(Math.min(99, Math.max(1, v)));
                  }}
                  className="w-10 h-10 lg:h-8 text-center text-xs font-mono bg-rift-700 border border-rift-600/40 rounded-lg text-rift-100 focus:outline-none focus:border-gold-500/60"
                />
                <button
                  aria-label={t('collection.ajouter_un_exemplaire')}
                  onClick={() => setLocalQuantity(q => Math.min(99, q + 1))}
                  className="w-10 h-10 lg:w-8 lg:h-8 rounded-lg bg-rift-700 border border-rift-600/40 flex items-center justify-center text-rift-300 hover:bg-rift-600 transition-colors"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              {/* Foil toggle */}
              <button
                onClick={() => !foilOnly && setLocalFoil(f => !f)}
                disabled={foilOnly}
                title={foilOnly ? t('cartes.toujours_foil_rare_epique') : localFoil ? t('cartes.foil') : t('reglages.standard')}
                className={`h-7 min-w-[90px] rounded-lg border flex items-center justify-center gap-1 transition-all px-2.5 ${
                  localFoil || foilOnly
                    ? 'bg-purple-500/20 border-purple-400/50 text-purple-400 hover:bg-purple-500/30'
                    : 'bg-rift-700 border-rift-600/40 text-rift-500 hover:bg-rift-600 hover:text-rift-300'
                } ${foilOnly ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="text-[12px] font-medium leading-none">{localFoil || foilOnly ? t('cartes.foil') : t('reglages.standard')}</span>
              </button>

              {/* Promo toggle */}
              <button
                onClick={() => setLocalPromo(p => !p)}
                title={localPromo ? t('cartes.promo') : t('reglages.standard')}
                className={`h-7 min-w-[90px] rounded-lg border flex items-center justify-center transition-all px-2.5 text-[12px] font-medium cursor-pointer ${
                  localPromo
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-400 hover:bg-amber-500/30'
                    : 'bg-rift-700 border-rift-600/40 text-rift-500 hover:bg-rift-600 hover:text-rift-300'
                }`}
              >
                {localPromo ? t('cartes.promo') : t('reglages.standard')}
              </button>

              {/* Language toggle (EN <-> FR) */}
              <button
                onClick={() => setLocalLanguage(l => (l === 'French' ? 'English' : 'French'))}
                title={t('cartes.langue_de_la_carte')}
                className={`h-7 min-w-[44px] rounded-lg border flex items-center justify-center transition-all px-2.5 text-[12px] font-semibold cursor-pointer ${
                  localLanguage === 'French'
                    ? 'bg-blue-500/20 border-blue-400/50 text-blue-300 hover:bg-blue-500/30'
                    : 'bg-rift-700 border-rift-600/40 text-rift-300 hover:bg-rift-600'
                }`}
              >
                {localLanguage === 'French' ? t('matchs.fr') : localLanguage === 'English' ? t('collection.en') : localLanguage}
              </button>
            </div>
          )}

          {/* Action buttons */}
          {cardData && (
            <div className="flex gap-2">
              <button
                onClick={() => onAddToScanner({ cardData, quantity: localQuantity, foil: localFoil || foilOnly, promo: localPromo, language: localLanguage })}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-all btn-primary"
              >
                <Plus className="w-4 h-4" />
                {t('cartes.ajouter_a_la_collection')}
              </button>
              {onRemove && (
                <button
                  onClick={onRemove} aria-label={t('scanner.retirer_cette_carte')}
                  className="py-2.5 px-4 rounded-xl text-sm font-medium flex items-center justify-center transition-all btn-ghost text-red-400 hover:text-red-300 hover:bg-red-400/10 border border-red-400/20"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
    </>
  );
}
