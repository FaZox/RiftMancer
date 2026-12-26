import React from 'react';

import { t } from '../../lib/i18n.js';
import { Tabs } from './bits.jsx';
import { navLabelNow } from '../../lib/navLabels.js';
import { readPlayStyle } from '../../lib/playStyle.js';

/**
 * Hubs téléphone (refonte nav) : « Jouer » (Matchs · Tournois · Compétition dans ce mode) et « Méta » (Méta · Légendes · Actus).
 * Le sous-onglet actif est la page courante : les anciens identifiants restent des alias.
 */
const HUBS = {
  jouer: { label: () => t('nav.jouer'), tabs: (page) => [['matches', t('nav.matchs')], ['tournois', t('nav.tournois')], ...(page === 'compet' || readPlayStyle() === 'compet' ? [['compet', t('nav.competition')]] : [])] },
  meta: { label: () => navLabelNow('meta'), tabs: () => [['meta', navLabelNow('meta')], ['legendes', t('nav.legendes')], ['actus', t('commun.actus')]] },
};

export default function PhoneHub({ hub, page, onNavigate, children }) {
  const h = HUBS[hub];
  return (
    <div className="relative flex-1 min-h-0 flex flex-col nav-hub nav-hub-phone">
      <div className="nav-hub-bar"><Tabs ariaLabel={h.label()} value={page} onChange={onNavigate} tabs={h.tabs(page)} /></div>
      <div className="flex-1 min-h-0 flex flex-col overflow-y-auto">{children}</div>
    </div>
  );
}
