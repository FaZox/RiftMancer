import { requestOpen } from '../../lib/navRequest.js';
import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, Layers } from 'lucide-react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { wishDeckIndex } from '../../lib/deckWishes.js';
import { sameNameNumbers } from '../../lib/deckPresentation.js';
import { t } from '../../lib/i18n.js';

const getCard = id => getMatcher().getCardData(id);
export function useDeckWishes(items, decks) {
  const [enabled, setEnabled] = useState(false);
  const [selected, setSelected] = useState('');
  const { links, counts } = useMemo(() => wishDeckIndex(items, decks, getCard), [items, decks]);
  const labels = useMemo(() => {
    const numbers = sameNameNumbers(decks.filter(d => !d.deleted));
    return new Map(decks.filter(d => counts.has(d.id)).map(d => {
      const n = numbers.get(d.id);
      return [d.id, (d.name || t('matchs.deck_2')) + (n ? ' · ' + t('collection.liste', { n }) : '')];
    }));
  }, [decks, counts]);
  const active = enabled && links.size > 0;
  const id = counts.has(selected) ? selected : '';
  const wishes = useMemo(() => !active ? items : items.filter(w =>
    id ? links.get(w.cardId)?.includes(id) : links.has(w.cardId)), [items, links, active, id]);
  const clear = () => { setEnabled(false); setSelected(''); };
  const namesFor = cardId => !active ? null : (id ? [id] : links.get(cardId))?.map(key => ({ key, label: labels.get(key) }));
  return { active, id, labels, counts, total: links.size, wishes, namesFor, clear, setSelected,
    toggle: () => active ? clear() : setEnabled(true) };
}

export default function DeckWishFilter({ scope }) {
  const { active, labels, counts, total, id, toggle, setSelected } = scope;
  if (!total) return null;
  return <div className="wish-scope">
    <button className="wish-scope-toggle" type="button" aria-pressed={active} onClick={toggle}>
      <Layers size={17} aria-hidden="true" />
      <span>{t('collection.pour_mes_decks')}</span>
      <span className="wish-total">{id ? counts.get(id) : total}</span>
      <span className="wish-mark" aria-hidden="true">{active && <Check size={13} strokeWidth={3} />}</span>
    </button>
    {active && <div className="wish-scope-picker">
      <select aria-label={t('collection.filtrer_par_deck')} value={id} onChange={event => setSelected(event.target.value)}>
        <option value="">{t('collection.tous_mes_decks')} ({labels.size})</option>
        {[...labels].map(([key, name]) => <option key={key} value={key}>{name} · {counts.get(key)}</option>)}
      </select>
      <ChevronDown size={15} aria-hidden="true" />
    </div>}
  </div>;
}

export function WishDeckNames({ names }) {
  if (!names?.length) return null;
  return <span className="wish-deck-line">
    <Layers size={13} aria-hidden="true" />
    {names.map(({ key, label }) => <button type="button" key={key} title={label}
      aria-label={t('collection.ouvrir_le_deck', { nom: label })}
      onClick={e => { e.stopPropagation(); requestOpen({ kind: 'deck', id: key }); }}>{label} ↗</button>)}
  </span>;
}
