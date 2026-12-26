import React from 'react';

import { t } from '../../lib/i18n.js';

import { CodexBody } from './codexViews.jsx';

/**
 * Codex, téléphone (PLAN-jeux-pages.md § 3, maquette arene-mobile.html « Codex ») :
 * la même page en colonne — mots-clés, texte de rappel, cartes concernées,
 * arbitrage express. Accessible aussi depuis la Table (bouton §).
 */
export default function CodexTab() {
  return (
    <div className="jp cols">
      <CodexBody compact />
      <p style={{ margin: 0, fontSize: 12, color: '#7f8694' }}>{t('codex.100_local_catalogue_rulings_fr_en')}</p>
    </div>
  );
}
