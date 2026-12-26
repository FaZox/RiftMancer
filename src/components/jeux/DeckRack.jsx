import React, { useMemo } from 'react';
import { Plus } from 'lucide-react';
import { getCardThumbUrl, getMatcher } from '../../lib/cardMatcher.js';
import { validateDeck } from '../../lib/deckRules.js';
import { deckTitleOf } from '../common/DeckTitle.jsx';
import { LibraryItem } from '../organize/DeckLibrary.jsx';
import { LegendArt } from './DuelPoster.jsx';
import { DeckMenu } from '../organize/DeckActions.jsx';
import { t } from '../../lib/i18n.js';

/**
 * Galerie des decks, PC : une grande affiche par deck, illustrée par sa Légende, avec son bilan,
 * ses cartes clés et ce qui lui manque. Le pied est cyan (compét) ou rose (amis).
 */

/** Taux de victoire et style (compét / amis) de chaque deck, d'après ses matchs notés. */
export function deckRecords(matches) {
  const map = new Map();
  for (const m of matches || []) {
    if (m.deleted || !m.deckId) continue;
    const r = map.get(m.deckId) || { n: 0, win: 0, event: 0, free: 0 };
    r.n++;
    const res = m.result || (() => {
      const g = m.games || [];
      const w = g.filter(x => x.result === 'win').length;
      const l = g.filter(x => x.result === 'loss').length;
      return w > l ? 'win' : l > w ? 'loss' : 'draw';
    })();
    if (res === 'win') r.win++;
    if (m.eventId || m.eventName) r.event++; else r.free++;
    map.set(m.deckId, r);
  }
  return map;
}

/** Cartes clés à montrer : le Champion choisi, puis les cartes les plus jouées (les plus chères d'abord). */
function keyCards(deck, max = 4) {
  const get = (id) => getMatcher().getCardData(id);
  const main = (deck.cards || []).filter(s => s.zone === 'main' && s.cardId !== deck.championId)
    .sort((a, b) => b.quantity - a.quantity || (get(b.cardId)?.energy ?? 0) - (get(a.cardId)?.energy ?? 0));
  return [...new Set([deck.championId, ...main.map(s => s.cardId)])].filter(id => id && get(id)).slice(0, max);
}

function Box({ deck, number, rec, missing, onOpen }) {
  const view = deckTitleOf(deck);
  const check = validateDeck(deck);
  const rate = rec && rec.n ? Math.round((rec.win / rec.n) * 100) : null;
  const style = rec ? (rec.event >= rec.free ? 'compet' : 'amis') : 'compet';
  const name = `${view.title}${number ? ` · ${t('collection.liste', { n: number })}` : ''}`;
  const cards = keyCards(deck);
  return (
    <button type="button" className={`dk-box ${style === 'amis' ? 'p' : ''}`} onClick={onOpen}
      aria-label={`${name} · ${check.counts.main}/40`}>
      <LegendArt id={deck.legendId} name={name} />
      <span className="dk-in">
        {rate != null && <span className="wr">{rate} % <small>{t('decks.match_s', { n: rec.n })}</small></span>}
        <b>{name}</b>
        {view.subtitle && <small className="dk-sub">{view.subtitle}</small>}
        {cards.length > 0 && <span className="dk-keys" aria-hidden="true">
          {cards.map(id => <img key={id} src={getCardThumbUrl(id)} alt="" loading="lazy" decoding="async" width="60" height="84" />)}
        </span>}
        <small className="dk-state">{check.counts.main}/40 · {!check.ok ? t('decks.a_completer') : missing > 0 ? t('matchs.carte_manquante', { n: missing }) : t('matchs.pret_a_jouer')}</small>
      </span>
      <span className="edge" aria-hidden="true" />
    </button>
  );
}

export default function DeckRack({ library, numbers, matches, actions, onOpen, onCreate }) {
  const records = useMemo(() => deckRecords(matches), [matches]);
  return (
    <div className={`dk-row${library.list.length <= 4 ? ' few' : ''}`}>
      {library.list.map(({ d, own }) => (
        <LibraryItem library={library} deck={d} key={d.id}>
          <Box deck={d} number={numbers.get(d.id)} rec={records.get(d.id)} missing={own.missing} onOpen={() => onOpen(d.id)} />
          <DeckMenu deck={d} actions={actions} onOpen={() => onOpen(d.id)} className="corner" />
        </LibraryItem>
      ))}
      <button type="button" className="dk-add" onClick={onCreate}>
        <Plus aria-hidden="true" />
        <b>{t('decks.nouveau_deck')}</b>
        <span>{t('decks.cree_un_deck_choisis_sa_legende')}</span>
      </button>
    </div>
  );
}
