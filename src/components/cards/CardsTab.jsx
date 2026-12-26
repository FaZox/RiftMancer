// Phone « Cartes » tab — « Atelier » mobile (maquette mobile-reference.html écrans 4–5) :
// en-tête « Cartes », recherche pleine largeur avec le compteur, rangée « Filtres » (+ badge)
// et interrupteur « Regrouper les impressions » (le menu ⋯ et ses options ont été retirés :
// ils dépassaient du cadre du téléphone), grille de 3 colonnes, cartes en couleur.
// Toucher une carte = zoom « Reliquaire » (fenêtre de ±30 cartes) ; ＋ = zoom + panneau d'ajout.
import React, { useCallback, useEffect, useRef, useState } from 'react';

import { Search, SearchX, Layers, Check } from 'lucide-react';

import CardReliquary from '../collection/CardReliquary.jsx';

import Sheet from '../common/Sheet.jsx';

import CardTileMobile from './CardTileMobile.jsx';

import useCardsBrowser from '../../hooks/useCardsBrowser.js';

import { CardsGrid, MobileFilters } from './CardsParts.jsx';

import { hasKeys } from '../../lib/cardQuery.js';

import { takeRequest, onRequest } from '../../lib/navRequest.js';

import EmptyState from '../common/EmptyState.jsx';
import { t, locale } from '../../lib/i18n.js';


export default function CardsTab({ scannedCards, wishlist, org, onAddCopy, onAddCopies, onRemoveCopy, onUpdateCard, defaultLanguage }) {
  const b = useCardsBrowser({ scannedCards, decks: org.decks.items, wishlist });
  const scrollRef = useRef(null);
  const [sheet, setSheet] = useState(null); // 'filters'
  const [zoom, setZoom] = useState(() => { const r = takeRequest('cardsFind'); return r?.cardId ? { id: r.cardId, list: null, forge: false } : null; });
  useEffect(() => onRequest((q) => {
    if (q.kind === 'cardsFind') { const r = takeRequest('cardsFind'); if (r?.cardId) setZoom({ id: r.cardId, list: null, forge: false }); }
  }), []);

  const open = useCallback((id, forge = false) => {
    if (!b.items.some(g => g.card.id === id)) { setZoom({ id, list: null, forge }); return; }
    const list = b.items.map(g => g.card.id);
    setZoom({ id, list, forge });
  }, [b.items]);

  const nFilters = b.parsed.tokens.length;
  const cols = b.view.cols === 2 ? 2 : 3;
  const fmt = (v) => v.toLocaleString(locale());
  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <header className="flex-shrink-0 flex flex-col">
        <div className="mh">
          <h2>{t('nav.cartes')}</h2>
        </div>

        <label className="qm">
          <Search aria-hidden="true" />
          <input type="text" value={b.input} onChange={e => b.setInput(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off"
            placeholder={t('cartes.nom_mot_cle_ou_effet')} aria-label={t('cartes.rechercher_une_carte')}
            className={hasKeys(b.input) ? 'font-mono' : ''} />
          <span className="k">{t('decks.carte', { count: b.items.length, n: fmt(b.items.length) })}</span>
        </label>

        <div className="crow">
          <button type="button" className="fbt" onClick={() => setSheet('filters')}
            aria-label={nFilters ? t('collection.filtres_actif_s', { n: nFilters }) : t('collection.filtres')}>
            <svg viewBox="0 0 24 24" style={{ width: 14, height: 14, stroke: 'currentColor', fill: 'none', strokeWidth: 2 }} aria-hidden="true"><path d="M4 5h16l-6 8v6l-4-2v-4z" /></svg>
            {t('collection.filtres')}
            {nFilters > 0 && <i>{nFilters}</i>}
          </button>
          <button type="button" className={`tk ${b.view.grouped ? 'on' : ''}`} aria-pressed={b.view.grouped}
            onClick={() => b.setView({ grouped: !b.view.grouped })}>
            <Layers style={{ width: 13, height: 13 }} aria-hidden="true" /> {t('cartes.regrouper_les_impressions')}
            {b.view.grouped ? <Check style={{ width: 13, height: 13 }} aria-hidden="true" /> : null}
          </button>
        </div>
      </header>

      <main ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-[14px] pb-6">
        {b.items.length === 0 ? (
          <EmptyState icon={SearchX} title={t('collection.aucune_carte_ne_correspond')} actionLabel={t('collection.tout_effacer')} onAction={() => { b.setQuery(''); b.setView({ ownership: 'all' }); }} />
        ) : (
          <CardsGrid b={b} scrollRef={scrollRef} fixedCols={cols} gap={10} withSets={false}
            renderTile={(g) => (
              <CardTileMobile key={g.card.id} card={g.card} name={b.nameOf(g.card)} owned={g.owned}
                wished={wishlist.byCard.has(g.card.id)}
                onOpen={(id) => open(id)} onAdd={(id) => open(id, true)} />
            )} />
        )}
      </main>

      <Sheet open={sheet === 'filters'} title={t('collection.filtres')} onClose={() => setSheet(null)}
        action={(nFilters > 0 || b.view.ownership !== 'all') ? (
          <button type="button" onClick={() => { b.setQuery(''); b.setView({ ownership: 'all' }); }}>{t('collection.tout_effacer')}</button>
        ) : undefined}
        footer={(
          <button type="button" className="go" onClick={() => setSheet(null)}>
            {t('valeur.voir_carte_s', { count: b.items.length, n: fmt(b.items.length) })}
          </button>
        )}>
        <MobileFilters b={b} />
      </Sheet>


      {zoom && (
        <CardReliquary
          cardId={zoom.id}
          list={zoom.list}
          forge={zoom.forge}
          stacks={scannedCards}
          byCard={wishlist.byCard}
          onSetWanted={wishlist.setWanted} wishlist={wishlist}
          onAddCopy={onAddCopy}
          onAddCopies={onAddCopies}
          onRemoveCopy={onRemoveCopy}
          onUpdateCard={onUpdateCard}
          org={org}
          defaultLanguage={defaultLanguage}
          onClose={() => setZoom(null)}
        />
      )}
    </div>
  );
}
