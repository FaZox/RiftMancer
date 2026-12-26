import { toastMsg as setMsg } from '../../lib/notify.js';
import React, { useState } from 'react';
import { Euro, RefreshCw } from 'lucide-react';
import { SectionCard } from '../common/SectionCard.jsx';
import { usePrices, refreshPrices } from '../../lib/prices.js';
import { t, locale } from '../../lib/i18n.js';

/**
 * Settings → Content → « Prix Cardmarket »: date and coverage of the prices,
 * and « Actualiser » to download them now (they update by themselves at most
 * once a day). PC: its main process; phone: Cardmarket directly.
 */
export default function PricesCard() {
  const { prices } = usePrices();
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true); setMsg(null);
    try {
      const ok = await refreshPrices(true);
      setMsg(ok ? { ok: true, text: t('reglages.prix_actualises') } : { ok: false, text: t('reglages.les_prix_n_ont_pas_pu') });
    } finally {
      setBusy(false);
    }
  };
  const day = prices && !prices.demo ? new Date(prices.priceDate || prices.updatedAt).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : null;
  return (
    <SectionCard icon={Euro} title={t('reglages.prix_cardmarket')} status={day ? t('reglages.au', { day }) : null}>
      <p className="text-[14px] text-rift-200">
        {day ? t('reglages.cartes_sur_avec_un_prix', { matched: (prices.matched ?? 0).toLocaleString(locale()), total: (prices.total ?? 0).toLocaleString(locale()) }) : t('reglages.pas_encore_de_prix')}
      </p>
      <p className="text-[13px] text-rift-400 mt-0.5">{t('reglages.source_fichiers_publics_de_cardmarket')}</p>
      <div className="flex flex-wrap justify-end gap-2 mt-3">
        <button onClick={refresh} disabled={busy} className="btn-secondary text-[13px] py-2 px-3">
          <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} /> {busy ? t('reglages.actualisation') : t('meta.actualiser')}
        </button>
      </div>
    </SectionCard>
  );
}
