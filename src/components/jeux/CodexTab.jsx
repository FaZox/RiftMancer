import React from 'react';

import { tx } from '../../lib/i18n.js';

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
      <p style={{ margin: 0, fontSize: 11.5, color: '#7f8694' }}>{tx('100 % local : catalogue, rulings FR/EN. L’arbitrage express ne cite que des rulings existants.')}</p>
    </div>
  );
}
