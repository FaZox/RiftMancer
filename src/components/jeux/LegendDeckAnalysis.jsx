import React, { useState } from 'react';
import { getCardThumbUrl } from '../../lib/cardMatcher.js';
import { t, locale } from '../../lib/i18n.js';
import { comparedCardRows } from '../../lib/legendDeckAnalysis.js';

function DeckProfile({ deck, nameOf, onOpenCard, dateFormat }) {
  const cardIds = [...new Set([deck.champion, ...deck.keyCards])];
  return <article className="lgx-panel lgx-analysis-profile">
    <h3 lang="fr">{deck.name}</h3>
    <p className="lgx-analysis-result"><b>{deck.player}</b> · {deck.placement}</p>
    <p className="lgx-analysis-event" lang="fr">{deck.event} · {dateFormat.format(new Date(deck.date))}</p>
    <p className="lgx-analysis-champion">
      {t('meta.champion_choisi')}{' '}
      <button type="button" onClick={() => onOpenCard(deck.champion, cardIds)}>{deck.championName}</button>
    </p>
    <dl>
      <dt>{t('meta.plan_de_jeu')}</dt><dd lang="fr">{deck.plan}</dd>
      <dt>{t('meta.point_fort')}</dt><dd lang="fr">{deck.strength}</dd>
      <dt>{t('meta.point_faible_2')}</dt><dd lang="fr">{deck.weakness}</dd>
    </dl>
    <div className="lgx-analysis-cards">
      {deck.keyCards.map(id => <button key={id} type="button" title={nameOf(id)} onClick={() => onOpenCard(id, cardIds)}>
        <img src={getCardThumbUrl(id)} alt={nameOf(id)} loading="lazy" />
      </button>)}
    </div>
    <a className="lgx-analysis-link" href={deck.url} target="_blank" rel="noreferrer">{t('meta.voir_la_liste_complete')} ↗</a>
  </article>;
}

export default function LegendDeckAnalysis({ analysis, sources, cardOf, nameOf, onOpenCard }) {
  const [showAll, setShowAll] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  if (!analysis) return <section className="lgx-panel lgx-analysis-empty">
    <p className="lt-mu">{t('meta.aucun_comparatif_de_decks_disponible')}</p>
    {sources.length > 0 && <>
      <h3>{t('meta.listes_etudiees')}</h3>
      <ul className="lgx-sources">{sources.map(({ label, url }) => (
        <li key={url}><a href={url} target="_blank" rel="noreferrer">{label} ↗</a></li>
      ))}</ul>
    </>}
  </section>;

  const { decks, summary } = analysis;
  const dateFormat = new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeZone: 'UTC' });
  const champions = new Map(decks.map(deck => [deck.champion, deck.championName]));
  const cardLabel = id => champions.get(id) || nameOf(id);
  const rows = comparedCardRows(decks, cardOf).sort((a, b) => cardLabel(a.card).localeCompare(cardLabel(b.card), locale()));
  const names = new Map();
  for (const { card } of rows) names.set(cardLabel(card), (names.get(cardLabel(card)) || 0) + 1);
  const visibleRows = showAll ? rows : rows.filter(row => row.featured);
  const cardIds = visibleRows.map(row => row.card);

  return <div className="lgx-analysis">
    <p className="lt-plan" lang="fr">{summary}</p>
    <div className="lgx-analysis-profiles">
      {decks.map(deck => <DeckProfile key={deck.url} deck={deck} dateFormat={dateFormat} nameOf={cardLabel} onOpenCard={onOpenCard} />)}
    </div>
    <section className="lgx-panel lgx-analysis-compare">
      <h3>{t('meta.quantites_par_deck')}</h3>
      <p className="lt-mu">{t('meta.deck_principal_champion_choisi_inclus')}</p>
      <div className={`lgx-analysis-table${atEnd ? ' at-end' : ''}`} onScroll={e => {const el=e.currentTarget;setAtEnd(el.scrollWidth-el.clientWidth-el.scrollLeft < 2);}} role="region" aria-label={t('meta.quantites_par_deck')} tabIndex={0}>
        <table>
          <thead><tr>
            <th scope="col">{t('meta.carte')}</th>
            {decks.map(deck => <th key={deck.url} scope="col">{deck.player}</th>)}
          </tr></thead>
          <tbody>{visibleRows.map(({ card, quantities }) => <tr key={card} className={quantities.every(quantity => quantity === quantities[0]) ? undefined : 'different'}>
            <th scope="row"><button type="button" onClick={() => onOpenCard(card, cardIds)}>
              {cardLabel(card)}{names.get(cardLabel(card)) > 1 && <small> · {cardOf(card)?.code || card}</small>}
            </button></th>
            {decks.map((deck, index) => <td key={deck.url}>{quantities[index]}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
      {rows.some(row => !row.featured) && <button type="button" className="a-btn ghost sm" aria-pressed={showAll} onClick={() => setShowAll(value => !value)}>
        {showAll ? t('meta.afficher_les_cartes_cles') : t('meta.afficher_toutes_les_cartes')}
      </button>}
    </section>
  </div>;
}
