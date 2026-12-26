import React from 'react';
import { t } from '../../lib/i18n.js';

export default function DeckOwnershipSummary({ summary }) {
  if (!summary) return null;
  const { total, missing, unknown } = summary;
  return <p className="deck-ownership" role="status">
    {t('decks.requis_possedes_manquants', { required: total, owned: total - unknown - missing, missing })}
    {unknown > 0 && <span> · {t('decks.exemplaires_non_identifies', { n: unknown })}</span>}
  </p>;
}
