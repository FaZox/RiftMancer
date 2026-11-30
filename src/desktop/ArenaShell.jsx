import React from 'react';

import { Search } from 'lucide-react';

import { tx } from '../lib/i18n.js';

/**
 * Coquille de l'univers Jeux, PC (PLAN-jeux-arene.md § 3.1, maquette
 * archive/maquettes/jeux/identites.html#A → arene()) : barre du haut noire
 * avec trait cyan (logo RIFT//ARÈNE, onglets inclinés QG / Decks / Matchs,
 * indicateur « J-n · soirée », recherche Ctrl K, bouton COLLECTION doré),
 * contenu sur trame de grille 44 px, bandeau « EN DIRECT » cyan en bas.
 * Remplace l'habillage Collection (CollectionTopBar) quand universe === 'jeux'.
 */

// PLAN-jeux-pages.md § 1 (maquette archive/maquettes/jeux/arene-pages.html) :
// QG · Decks · Matchs · Tournois · Méta · Actus · Codex · Cercle
const TABS = [
  ['qg', tx('QG')], ['decks', tx('Decks')], ['matchs', tx('Matchs')],
  ['tournois', tx('Tournois')], ['meta', tx('Méta')], ['actus', tx('Actus')], ['codex', tx('Codex')], ['cercle', tx('Cercle')],
];

export default function ArenaShell({ page, onChange, onSearch, onCollection, live = null, ticker = [], children }) {
  return (
    <div className="arena">
      <header className="a-top">
        <div className="a-logo">RIFT<i>{'//'}</i><b>ARÈNE</b></div>
        <nav className="a-tabs" aria-label={tx('Navigation Jeux')}>
          {TABS.map(([id, label]) => (
            <a key={id} className={page === id ? 'on' : undefined} aria-current={page === id ? 'page' : undefined} onClick={() => onChange(id)}>
              <span>{label}</span>
            </a>
          ))}
        </nav>
        {live && <div className="a-live"><i aria-hidden="true" />{live}</div>}
        {onSearch && (
          <button type="button" className="a-search" onClick={onSearch}>
            <Search aria-hidden="true" />
            <span>{tx('Rechercher…')}</span>
            <kbd>{tx('Ctrl K')}</kbd>
          </button>
        )}
        <button type="button" className="a-swap" onClick={onCollection} data-help="universe.switch" title={tx('Retour à l’univers Collection (Ctrl J)')}>
          {tx('COLLECTION')}
        </button>
      </header>
      <div className="a-mainwrap">{children}</div>
      {ticker.length > 0 && (
        <footer className="a-ticker">
          <b>{tx('EN DIRECT')}</b>
          <div className="mq"><div>
            {[...ticker, ...ticker].map((n, i) => <span key={i}><em>{n.tag}</em>{n.text}</span>)}
          </div></div>
        </footer>
      )}
    </div>
  );
}
