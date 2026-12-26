import React, { useMemo, useRef, useState } from 'react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { deckAvailability, indexDeckStock } from '../../lib/deckAvailability.js';
import { proposeBasket } from '../../lib/purchasePlan.js';
import { basePrintOf, euro, unitPrice, usePrices } from '../../lib/prices.js';
import { t, locale } from '../../lib/i18n.js';
import { useDialog } from '../common/Dialog.jsx';

const getCard = id => getMatcher().getCardData(id);

export default function PurchasePlan({ decks, copies, loans, wishlist }) {
  const { prices } = usePrices();
  const { ask } = useDialog();
  const [budget, setBudget] = useState('');
  const [mode, setMode] = useState('alternate');
  const [excluded, setExcluded] = useState([]);
  const lock = useRef(false);
  const selection = decks.filter(deck => !deck.deleted && !excluded.includes(deck.id));
  const stock = useMemo(() => indexDeckStock(copies, { getCard, loans }), [copies, loans]);
  const cards = new Map();
  const targets = selection.map(deck => {
    const availability = deckAvailability(deck, stock, getCard);
    const needs = new Map();
    for (const [key, row] of availability.byCard) {
      cards.set(key, basePrintOf(row.cardId)?.id ?? row.cardId);
      if (row.need > row.assignedHere) needs.set(key, row.need - row.assignedHere);
    }
    return { id: deck.id, needs, partial: !deck.legendId || !availability.total || [...availability.byCard.values()].some(row => !getCard(row.cardId)) };
  });
  const result = proposeBasket({
    targets, stock: new Map([...stock.byGroup].map(([key, row]) => [key, row.free])),
    prices: new Map([...cards].map(([key, id]) => {
      const unit = unitPrice(prices, id);
      return [key, unit == null ? null : Math.round(unit * 100)];
    })),
    budgetCents: Math.max(0, Math.round((Number(budget) || 0) * 100)), mode,
  });
  const name = key => getCard(cards.get(key))?.name ?? cards.get(key);
  const nameOfDeck = id => selection.find(deck => deck.id === id)?.name ?? id;
  const add = async () => {
    if (lock.current) return;
    lock.current = true;
    try {
      if (!await ask({ title: t('decks.ajouter_ces_manques_aux_souhaits'), message: <ul>{result.lines.map(line => <li key={line.cardId}>{line.quantity} × {name(line.cardId)}</li>)}</ul> })) return;
      for (const line of result.lines) {
        const id = cards.get(line.cardId);
        const current = wishlist.byCard.get(id)?.quantity ?? 0;
        if (line.quantity > current) wishlist.setWanted(id, line.quantity);
      }
    } finally { lock.current = false; }
  };
  return <details className="play-box purchase-view panel p-3 space-y-3">
    <summary className="cursor-pointer font-semibold">{t('echanges.prioriser_mes_achats')}</summary>
    <p>{t('echanges.suggestion_selon_ton_budget_et_le')}</p>
    <fieldset className="flex flex-wrap gap-3"><legend>{t('echanges.decks_a_monter')}</legend>{decks.map(deck => <label key={deck.id}>
      <input type="checkbox" checked={!excluded.includes(deck.id)} onChange={event => setExcluded(event.target.checked ? excluded.filter(id => id !== deck.id) : [...excluded, deck.id])} /> {deck.name}
    </label>)}</fieldset>
    <label>{t('decks.budget')} <input className="input w-24" type="number" min="0" step="0.01" value={budget} onChange={event => setBudget(event.target.value)} /></label>
    <label className="block">{t('echanges.utilisation_des_decks')} <select value={mode} onChange={event => setMode(event.target.value)}>
      <option value="alternate">{t('echanges.jouer_les_decks_en_alternance')}</option>
      <option value="simultaneous">{t('echanges.monter_tous_les_decks_en_meme')}</option>
    </select></label>
    <p>{t('echanges.total_budget_restant', { total: euro(result.totalCents / 100), remaining: euro(result.remainingCents / 100) })}</p>
    {prices?.updatedAt && <p>{t('echanges.prix_du', { date: new Date(prices.updatedAt).toLocaleDateString(locale()) })} · {prices.source || 'Cardmarket'}</p>}
    {result.lines.length > 0 && <ul>{result.lines.map(line => <li key={line.cardId}>{line.quantity} × {name(line.cardId)} · {euro(line.quantity * line.unitCents / 100)} · {line.helps.map(nameOfDeck).join(', ')}</li>)}</ul>}
    {result.partialIds.length > 0 && <p>{t('echanges.decks_encore_incomplets')} · {result.partialIds.map(nameOfDeck).join(', ')}</p>}
    {result.unpriced.length > 0 && <p>{t('echanges.prix_inconnus')} · {result.unpriced.map(line => name(line.cardId)).join(', ')}</p>}
    {result.lines.length > 0 && <button className="btn-secondary min-h-[44px]" onClick={add}>{t('collection.ajouter_aux_souhaits')}</button>}
  </details>;
}
