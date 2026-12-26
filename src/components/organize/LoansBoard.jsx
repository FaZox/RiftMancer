import React, { useMemo, useRef, useState } from 'react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { displayName } from '../../lib/cardLocale.js';
import { friendSources, asList, tradeMatches } from '../../lib/friendLists.js';
import { readSceaux } from '../../lib/cercle.js';
import { isBorrow, loanSize } from '../../lib/bourse.js';
import { priceEstimate, unitPrice } from '../../lib/prices.js';
import { t, locale } from '../../lib/i18n.js';
import { exchangeableCopies, indexDeckStock } from '../../lib/deckAvailability.js';
import { saveTextFile } from '../../lib/saveText.js';
import { useDialog } from '../common/Dialog.jsx';
import { offerUndo } from '../../lib/undo.js';

/**
 * Les données des prêts et échanges (page : ExchangeRoom.jsx, PC et téléphone) :
 * mes cartes chez les autres, leurs cartes chez moi, ce qui peut s'échanger.
 */
export const EMPTY_CALC = { personId: null, given: [], received: [], fromLoan: null };
export const DAY = 86400000;

/** [{ cardId }] copies → [{ cardId, quantity }] */
export function itemsOf(copies) {
  const m = new Map();
  for (const x of copies) m.set(x.cardId, (m.get(x.cardId) || 0) + 1);
  return [...m].map(([cardId, quantity]) => ({ cardId, quantity }));
}

function byPerson(list) {
  const m = new Map();
  for (const l of list) m.set(l.personId, [...(m.get(l.personId) || []), l]);
  return [...m];
}

/**
 * Tout ce que montrent les trois colonnes. `ver` : change quand un sceau est
 * importé (les sceaux vivent hors de `org`). `keep` : exemplaires gardés par carte.
 */
export function useLoansBoard({ org, collection, scannedCards, wishlist, keep, ver, prices }) {
  const { people, loans, trades } = org;
  const copies = collection.copies;
  const lentByLoan = useMemo(() => {
    const m = new Map();
    for (const x of copies) if (x.loanId) m.set(x.loanId, [...(m.get(x.loanId) || []), x]);
    return m;
  }, [copies]);
  const active = loans.items.filter(l => !l.returnedAt);
  const lentOut = active.filter(l => !isBorrow(l)).sort((a, b) => a.startedAt - b.startedAt);
  const borrows = active.filter(isBorrow).sort((a, b) => (a.dueAt || 0) - (b.dueAt || 0));
  const history = loans.items.filter(l => l.returnedAt).sort((a, b) => b.returnedAt - a.returnedAt).slice(0, 40);
  // une liste par ami (sceau ou liste, la plus récente) → ce qui peut s'échanger
  const sources = useMemo(() => friendSources(people.items, readSceaux()), [people.items, ver]); // eslint-disable-line react-hooks/exhaustive-deps
  const spares = useMemo(() => exchangeableCopies(indexDeckStock(copies, { loans: loans.items }), keep), [copies, loans.items, keep]);
  const rows = useMemo(() => sources.map(src => ({ src, m: tradeMatches(asList(src), scannedCards, wishlist.items, keep, spares) })),
    [sources, scannedCards, wishlist.items, keep, spares]);
  const pending = trades.items.filter(t => !t.applied && ((t.given || []).length || (t.received || []).length)).sort((a, b) => (b.date || 0) - (a.date || 0));

  const lentIds = (loan) => (isBorrow(loan) ? [] : copies.filter(x => x.loanId === loan.id).map(x => x.id));
  const lendAgain = (ids, loan) => collection.patchCopies(ids, { loanId: loan.id, boxId: null });
  const nameOf = (pid) => people.byId.get(pid)?.name || t('valeur.personne_supprimee');

  return {
    active, lentOut, borrows, history, lentByLoan, rows, pending,
    lentByPerson: byPerson(lentOut),
    borrowsByPerson: byPerson(borrows),
    withMatch: rows.filter(r => r.m.forMe.length || r.m.forThem.length),
    noMatch: rows.filter(r => !r.m.forMe.length && !r.m.forThem.length),
    lentCount: lentOut.reduce((n, l) => n + (lentByLoan.get(l.id)?.length || 0), 0),
    lentValue: priceEstimate(lentOut.flatMap(l => lentByLoan.get(l.id) || []), x => unitPrice(prices, x.cardId, x.foil, undefined, x.promo), () => 1),
    borrowCount: borrows.reduce((n, l) => n + loanSize(l), 0),
    nameOf,
    giveBack: (loan) => {
      const ids = lentIds(loan);
      if (!isBorrow(loan)) collection.clearLocation('loanId', loan.id);
      loans.save({ ...loan, returnedAt: Date.now() });
      offerUndo({
        message: t('echanges.retour_note', { name: nameOf(loan.personId) }),
        run: () => { loans.save({ ...loan, returnedAt: null }); lendAgain(ids, loan); },
      });
    },
    /** Prêt ou emprunt noté par erreur : l'enregistrement part, les cartes prêtées reviennent. */
    deleteLoan: (loan) => {
      const ids = lentIds(loan);
      if (!isBorrow(loan)) collection.clearLocation('loanId', loan.id);
      loans.remove(loan.id);
      offerUndo({
        message: isBorrow(loan) ? t('echanges.emprunt_supprime') : t('echanges.pret_supprime'),
        run: () => { loans.save(loan); lendAgain(ids, loan); },
      });
    },
    /** la personne d'un sceau qui ne correspond à personne est créée à la demande */
    personFor: (src) => src.personId || people.save({ name: src.name || t('echanges.ami'), note: '' }).id,
    /** passerelles : le calculateur pré-rempli à partir d'un prêt ou d'un emprunt */
    theyKeep: (loan) => ({ personId: loan.personId, given: itemsOf(lentByLoan.get(loan.id) || []), fromLoan: loan.id }),
    iKeep: (loan) => ({ personId: loan.personId, received: loan.items || [], fromLoan: loan.id }),
  };
}

export function TradeProposal({ source, matches }) {
  const { ask, inform } = useDialog();
  const [picked, setPicked] = useState({});
  const latest = useRef(matches);
  latest.current = matches;
  const locked = useRef(false);
  const columns = [['forThem', t('echanges.je_peux_donner'), 'given'], ['forMe', t('echanges.je_peux_recevoir'), 'received']];
  const quantity = (key, card) => Math.min(card.quantity, picked[`${key}:${card.cardId}`] ?? card.quantity);
  const selected = (stock) => Object.fromEntries(columns.map(([key, , field]) => [field, stock[key].map(card => ({
    cardId: card.cardId, quantity: quantity(key, card),
  })).filter(card => card.quantity > 0)]));
  const name = id => displayName(getMatcher().getCardData(id) ?? { id }) || id;
  const share = async () => {
    if (locked.current) return;
    locked.current = true;
    try {
      const proposal = selected(matches);
      if (!proposal.given.length && !proposal.received.length) return;
      if (!await ask({
        title: t('echanges.exporter_la_proposition'),
        message: <div>{columns.map(([, label, field]) => <section key={field}>
          <strong>{label}</strong><ul>{proposal[field].map(card => <li key={card.cardId}>{card.quantity} × {name(card.cardId)}</li>)}</ul>
        </section>)}</div>,
      })) return;
      const refreshed = selected(latest.current);
      if (JSON.stringify(refreshed) !== JSON.stringify(proposal)) {
        await inform({ title: t('echanges.les_quantites_ont_change'), message: t('echanges.verifie_la_proposition_avant_de_l') });
        return;
      }
      await saveTextFile('proposition-riftmancer.json', JSON.stringify({ format: 'riftmancer-trade-proposal', version: 1, ...proposal }), 'application/json');
    } catch (error) {
      await inform({ title: t('reglages.enregistrement_impossible'), message: error.message });
    } finally { locked.current = false; }
  };
  return <details className="space-y-2">
    <summary className="cursor-pointer">{t('echanges.voir_la_proposition')}</summary>
    <p className="text-sm">{source.exportedAt ? t('echanges.liste_du', { date: new Date(source.exportedAt).toLocaleDateString(locale()) }) : t('echanges.date_de_liste_inconnue')}</p>
    {columns.map(([key, label]) => <fieldset key={key} className="space-y-1">
      <legend>{label}</legend>
      {matches[key].map(card => <label key={card.cardId} className="flex items-center justify-between gap-2 text-sm">
        {name(card.cardId)} <input className="input w-16" type="number" min="0" max={card.quantity} value={quantity(key, card)}
          onChange={event => setPicked({ ...picked, [`${key}:${card.cardId}`]: Math.max(0, Math.min(card.quantity, Math.trunc(Number(event.target.value)))) })} />
      </label>)}
      {!matches[key].length && <p>{t('echanges.aucune_carte')}</p>}
    </fieldset>)}
    <button className="btn-secondary min-h-[44px]" onClick={share}>{t('echanges.exporter_la_proposition_2')}</button>
  </details>;
}
