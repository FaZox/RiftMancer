import React from 'react';
import { t } from '../../lib/i18n.js';
import { copyLocations } from '../../lib/deckWishes.js';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';

export default function DeckStockSummary({ ownership, copies, boxes }) {
  const rows = [...ownership.byName.values()];
  if (!rows.length) return null;
  const sum = (field) => rows.reduce((total, row) => total + row[field], 0);
  const getCard = id => getMatcher().getCardData(id);
  const places = copies && boxes ? copyLocations(copies, boxes, new Set(ownership.byName.keys()), getCard) : null;
  const nameOf = key => { const card = getCard(ownership.byName.get(key)?.cardId); return card ? getLocalizedName(card, displayLanguage()) : key; };
  return (
    <div className="stock-location space-y-1 text-sm text-rift-200">
      <p>{t('decks.possedes_disponibles_pour_ce_deck', { owned: sum('owned'), usable: sum('usable') })}</p>
      {(sum('loaned') > 0 || sum('assignedElsewhere') > 0) && (
        <p>{t('decks.pretes_ranges_dans_d_autres_decks', { loaned: sum('loaned'), assigned: sum('assignedElsewhere') })}</p>
      )}
      {places?.size > 0 && <details>
        <summary className="min-h-[44px] cursor-pointer">{t('decks.ou_sont_les_cartes')}</summary>
        <ul>{[...places].map(([key, p]) => <li key={key}>{nameOf(key)} · {[
          ...[...p.boxes].map(([box, n]) => `${box} : ${n}`),
          ...(p.loose ? [t('decks.non_rangees', { n: p.loose })] : []),
          ...(p.lost ? [t('decks.a_localiser', { n: p.lost })] : []),
        ].join(' · ')}</li>)}</ul>
      </details>}
      {ownership.conflicts.size > 0 && <p className="text-state-warn">{t('decks.certains_exemplaires_ont_des')}</p>}
    </div>
  );
}
