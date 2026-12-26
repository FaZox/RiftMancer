import React from 'react';

import { usePrefs } from '../../lib/uiPrefs.js';
import { notifyPricesChanged, usePrices } from '../../lib/prices.js';
import { CURRENCIES, currencyNote } from '../../lib/currency.js';
import { t } from '../../lib/i18n.js';

/** « Devise d'affichage » (Réglages › Prix): the prices stay Cardmarket's, converted with the ECB daily rate. */
export default function CurrencySection() {
  const [prefs, setPrefs] = usePrefs();
  usePrices(); // re-renders when the rates arrive
  const cur = prefs.currency || 'EUR';
  return (
    <div className="space-y-2">
      <h3 className="text-[15px] font-semibold text-rift-100">{t('valeur.devise_d_affichage')}</h3>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('valeur.devise_d_affichage')}>
        {CURRENCIES.map(c => (
          <button key={c} type="button" aria-pressed={cur === c} onClick={() => { setPrefs({ currency: c }); notifyPricesChanged(); }}
            className={`min-h-[44px] px-4 border text-sm ${cur === c ? 'bg-gold-500/15 border-gold-500/60 text-gold-400 font-semibold' : 'border-rift-600 text-rift-100'}`}>{c}</button>
        ))}
      </div>
      <p className="text-xs text-rift-400">{currencyNote()}. {t('valeur.le_taux_de_la_bce_est')}</p>
    </div>
  );
}
