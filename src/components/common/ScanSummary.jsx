import React, { useMemo } from 'react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { summarizeScan } from '../../lib/scanSummary.js';
import { requestOpen } from '../../lib/navRequest.js';
import { t } from '../../lib/i18n.js';

const getCard = id => getMatcher().getCardData(id);

/** Panneau repliable après une validation groupée. Le fermer ne change rien à la collection. */
export default function ScanSummary({ batch, org, wishlist, onClose, onDecks, onUndo }) {
  const sum = useMemo(() => batch && summarizeScan({ ...batch, wantedByCard: wishlist.byCard, decks: org.decks.items, loans: org.loans.items, getCard }),
    // figé au lot confirmé
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [batch]);
  if (!sum) return null;
  const name = id => { const c = getCard(id); return c ? getLocalizedName(c, displayLanguage()) : id; };
  return <aside className="scan-summary panel p-3" role="status">
    <details open>
      <summary>{t('scanner.exemplaire_s_ajoute_s', { n: sum.count })}</summary>
      <p>{t('scanner.nouvelles_cartes_nouvelles_impressions', { cards: sum.newCards, prints: sum.newPrints })}</p>
      {sum.wishes.length > 0 && <p>{t('scanner.dans_tes_souhaits', { names: sum.wishes.map(name).join(', ') })}</p>}
      <ul>{sum.decks.slice(0, 3).map(d => <li key={d.id}>{d.name} · {d.missing ? t('decks.exemplaire_s_indisponible_s', { n: d.missing }) : t('decks.toutes_les_cartes_sont_disponibles')}</li>)}</ul>
      {sum.decks.length > 0 && <button type="button" className="btn-ghost min-h-[44px]" onClick={() => { onClose(); requestOpen({ kind: 'page', id: 'decks' }); onDecks?.(); }}>{t('scanner.voir_mes_decks')}</button>}
    </details>
    {onUndo && <button type="button" className="btn-ghost min-h-[44px]" onClick={onUndo}>{t('scanner.annuler_ce_lot')}</button>}
    <button type="button" className="btn-ghost min-h-[44px]" onClick={onClose}>{t('collection.fermer')}</button>
  </aside>;
}
