import React, { useState } from 'react';
import { t } from '../../lib/i18n.js';
import { requestOpen } from '../../lib/navRequest.js';
import { isDesktop } from '../../lib/collectionDB.js';
import { tipOfTheDay, hideTips, openMatchups } from '../../lib/featureTips.js';

/** « Le saviez-vous ? » : une fonction peu visible par jour (main de départ, match-ups, classeur), masquable. */
export default function DidYouKnow({ decks = [], onNavigate }) {
  const [tip, setTip] = useState(() => tipOfTheDay());
  if (!tip) return null;
  const deck = decks.find(d => !d.deleted);
  const go = {
    hand: () => { if (deck) requestOpen({ kind: 'deck', id: deck.id }); onNavigate?.('decks'); },
    matchups: () => openMatchups(requestOpen),
    binder: () => (isDesktop ? onNavigate?.('boxes') : requestOpen({ kind: 'more', id: 'boxes' })),
  }[tip];
  const copy = {
    hand: [t('commun.astuce_main_titre'), t('commun.astuce_main_texte'), t('commun.astuce_main_bouton')],
    matchups: [t('commun.astuce_matchups_titre'), t('commun.astuce_matchups_texte'), t('commun.astuce_matchups_bouton')],
    binder: [t('commun.astuce_classeur_titre'), t('commun.astuce_classeur_texte'), t('commun.astuce_classeur_bouton')],
  }[tip];
  return (
    <section className="a-card did-you-know" aria-labelledby="dyk-title" data-testid="did-you-know">
      <h3 id="dyk-title">{t('commun.le_saviez_vous')} <span>{copy[0]}</span></h3>
      <p className="a-where">{copy[1]}</p>
      <div className="dyk-actions">
        <button type="button" className="a-btn ghost" onClick={go}>{copy[2]}</button>
        <button type="button" className="a-btn ghost" onClick={() => { hideTips(); setTip(null); }}>{t('commun.masquer_cette_astuce')}</button>
      </div>
    </section>
  );
}
