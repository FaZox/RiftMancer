import React from 'react';
import { t, locale } from '../../lib/i18n.js';
import { currencyNote } from '../../lib/currency.js';

export default function PriceProvenance({ prices }) {
  const raw = prices?.priceDate || prices?.updatedAt;
  const date = raw ? new Date(raw) : null;
  return <p className="text-[12px] text-rift-300 px-4 py-2">
    {prices?.source || t('valeur.source_non_renseignee')}
    {' · '}{date && Number.isFinite(date.getTime()) ? date.toLocaleDateString(locale(), { year:'numeric', month:'short', day:'numeric' }) : t('valeur.date_non_renseignee')}
    {' · '}{currencyNote()}
  </p>;
}
