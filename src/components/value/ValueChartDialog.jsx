import React, { useEffect } from 'react';

import { X } from 'lucide-react';

import { useBackHandler } from '../../lib/backButton.js';
import { valueHistory } from '../../lib/prices.js';
import PriceChart from '../common/PriceChart.jsx';
import { t } from '../../lib/i18n.js';

/**
 * La grande courbe de valeur (PC : dialogue, 1 mois / 3 mois / 1 an / depuis le début via
 * PriceChart ; téléphone : la même dans une feuille Sheet, voir ValueView).
 */
export default function ValueChartDialog({ open, onClose, history }) {
  useBackHandler(open, () => { onClose?.(); return true; });
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-8 bg-rift-900/85 backdrop-blur-sm fade-in"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div role="dialog" aria-modal="true" aria-label={t('collection.evolution_de_la_valeur')} className="panel hex-cut w-full max-w-[860px] p-5 sm:p-6">
        <div className="flex items-center gap-3 mb-3">
          <h2 className="font-display text-[20px] font-bold text-gold-400">{t('collection.evolution_de_la_valeur')}</h2>
          <button type="button" className="btn-ghost ml-auto min-h-[44px] min-w-[44px]" onClick={onClose} aria-label={t('collection.fermer')}>
            <X size={20} strokeWidth={1.8} />
          </button>
        </div>
        <PriceChart points={valueHistory(history)} height="h-[300px] sm:h-[340px]" label={t('collection.valeur_de_la_collection')} showChange={false} defaultRange="3m"
          empty={t('collection.l_historique_se_remplit_jour_apres_2')} />
        <p className="text-xs text-rift-500 mt-2">{t('collection.prix_tendance_cardmarket_sans')}</p>
      </div>
    </div>
  );
}
