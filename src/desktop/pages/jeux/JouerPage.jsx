import React from 'react';

import { t } from '../../../lib/i18n.js';
import { Tabs } from '../../../components/jeux/bits.jsx';

/** Hub « Jouer » : Saisie · Historique · Stats · Tournois, plus Compétition (tableau de bord) dans ce mode. */
export default function JouerPage({ page, playStyle = 'amis', sub = 'play', onSub = () => {}, onNavigate, children }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col nav-hub">
      <div className="nav-hub-bar">
        <Tabs ariaLabel={t('nav.jouer')} value={page === 'matches' ? sub : page}
          onChange={(v) => { if (v === 'tournois' || v === 'compet') onNavigate(v); else { onSub(v); if (page !== 'matches') onNavigate('matches'); } }}
          tabs={[['play', t('matchs.saisie')], ['history', t('matchs.historique')], ['stats', t('matchs.stats')], ['tournois', t('nav.tournois')], ...(playStyle === 'compet' || page === 'compet' ? [['compet', t('nav.competition')]] : [])]} />
      </div>
      <div className="flex-1 min-h-0 flex flex-col">{children}</div>
    </div>
  );
}
