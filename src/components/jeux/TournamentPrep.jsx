import React, { useMemo, useState } from 'react';
import { getMatcher } from '../../lib/cardMatcher.js';
import { deckAvailability, indexDeckStock, stockKey } from '../../lib/deckAvailability.js';
import EventDialog from './EventDialog.jsx';
import { writeNextEvent } from '../../lib/arena.js';
import { bindingState, preparedList } from '../../lib/playerReview.js';
import { diffVersions } from '../../lib/deckVersions.js';
import { tournamentPrep } from '../../lib/tournamentPrep.js';
import { LegendSelect, legendName, useLegends } from '../matches/MatchesView.jsx';
import { t } from '../../lib/i18n.js';

const KEY = 'rf_prep_opponents';
const getCard = id => getMatcher().getCardData(id);

export default function TournamentPrep({ event: initialEvent, deck, org, copies, onEdit, onEvent, onPdf }) {
  const [localEvent, setLocalEvent] = useState(initialEvent);
  const event = onEvent ? initialEvent : localEvent;
  const [editing, setEditing] = useState(false);
  const [failed, setFailed] = useState(false);
  const editEvent = onEvent || (() => setEditing(true));
  const legends = useLegends();
  const [choosing, setChoosing] = useState(false);
  const [allOpponents, setOpponents] = useState(() => {
    try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; }
  });
  const opponents = Array.isArray(allOpponents[deck?.id]) ? allOpponents[deck.id] : [];
  const stock = useMemo(() => copies && indexDeckStock(copies, { getCard, loans: org.loans.items }), [copies, org.loans.items]);
  const status = bindingState(event, deck);
  const mismatch = status === 'missing' || status === 'changed';
  const original = status === 'changed' && (preparedList(event) || deck.versions?.find(v => v.n === event.deckVersion));
  const delta = original ? diffVersions(original, deck) : null;
  const basic = tournamentPrep({ event, deck, availability: stock && deck ? deckAvailability(deck, stock, getCard) : null,
    opponents, matches: org.matches.items });
  const needed = new Set([deck?.legendId, ...(deck?.cards ?? []).map(s => s.cardId)].filter(Boolean).map(id => stockKey(getCard(id), id)));
  const byId = new Map((copies ?? []).map(c => [c.id, c]));
  const lent = !deck ? [] : org.loans.items.filter(l => !l.deleted && !l.returnedAt && l.dir !== 'in').flatMap(loan => {
    const counts = new Map();
    for (const id of loan.cardIds ?? []) {
      const cardId = byId.get(id)?.cardId;
      if (cardId && needed.has(stockKey(getCard(cardId), cardId))) counts.set(cardId, (counts.get(cardId) ?? 0) + 1);
    }
    return [...counts].map(([cardId, count]) => ({ id: `${loan.id}:${cardId}`, count, card: getCard(cardId)?.name ?? cardId, person: org.people.byId.get(loan.personId)?.name ?? '—' }));
  });
  const change = (ids) => {
    const next = { ...allOpponents, [deck.id]: ids };
    setOpponents(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* local preference */ }
  };
  const actions = { event: editEvent, decks: onEdit, deck: onEdit, pdf: onPdf, opponents: () => setChoosing(v => !v) };
  const statusLabels = { ok: t('collection.ok'), blocked: t('tournois.a_corriger'), attention: t('tournois.a_verifier'), unknown: t('tournois.inconnu') };
  const order = ['blocked', 'attention', 'unknown', 'ok'];
  const icons = { ok: '✓', blocked: '✗', attention: '!', unknown: '?' };
  if (event && !event.deckId && deck && !basic.some(row => row.id === 'event')) {
    basic.splice(0, basic.length, { id: 'deck', status: 'attention', actionId: 'event', reason: t('tournois.selectionne_le_deck_du_tournoi') });
  } else if (mismatch) {
    basic.splice(0, basic.length, {
      id: 'deck', status: 'blocked', actionId: 'event',
      reason: status === 'missing' ? t('tournois.selectionne_le_deck_du_tournoi') : t('tournois.liste_modifiee_revoir_la_preparation'),
    });
  }
  const checks = basic.filter(row => !['pdf', 'event', 'deck'].includes(row.id));
  return <section className="play-box prep-view panel p-3 space-y-3">
    {editing && <EventDialog competition ev={event} decks={org.decks.items} selected={deck}
      onClose={() => setEditing(false)} onSave={v => {
        if (!writeNextEvent(v, undefined, 'compet')) { setFailed(true); return; }
        setLocalEvent(v);
        setFailed(false);
        setEditing(false);
      }} />}
    {failed && <p role="alert">{t('tournois.enregistrement_impossible')}</p>}
    <h3 className="font-semibold">{t('tournois.preparation_de_tournoi')}</h3>
    {event && !onEvent && <button className="btn-ghost min-h-[44px]" type="button" onClick={editEvent}>{t('tournois.modifier_le_tournoi')}</button>}
    {event && <p className="text-sm">{event.name} · {event.gameFormat}
      {event.deckVersion != null && ` · V${event.deckVersion}`}</p>}
    {deck && !mismatch && <strong>{deck.name}</strong>}
    {delta && <details><summary>{t('tournois.comparer_les_versions')}</summary>
      {[['+', delta.added], ['−', delta.removed]].map(([sign, rows]) => rows.map((row, i) =>
        <p key={sign + i}>{sign} {row.quantity} × {getCard(row.cardId)?.name || row.cardId} · {row.zone}</p>))}
      {!delta.added.length && !delta.removed.length && <p>{t('tournois.verifie_la_version_le_format_et')}</p>}
    </details>}
    {checks.length > 1 && <progress className="w-full" aria-label={t('tournois.preparation_de_tournoi')} value={checks.filter(row => row.status === 'ok').length} max={checks.length} />}
    {checks.length > 1 && <p className="text-sm">{t('tournois.controles_valides_sur', { ok: checks.filter(row => row.status === 'ok').length, n: checks.length })}</p>}
    <ul className="space-y-1">
      {[...basic].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).map(row => {
        const run = actions[row.actionId];
        return <li key={row.id} data-status={row.status} className="text-sm">
          {run ? <button className="btn-ghost min-h-[44px] text-left" onClick={run}>{row.reason}</button> : <span>{row.reason}</span>}
          <span className="prep-status"><span aria-hidden="true">{icons[row.status]}</span> {statusLabels[row.status]}</span>
          {!!row.tests?.length && <ul className="pl-4">{row.tests.map(test => <li key={test.id}>{legendName(test.id)} · {test.count}</li>)}</ul>}
        </li>;
      })}
    </ul>
    {!mismatch && lent.length > 0 && <div className="text-sm"><p>{t('tournois.cartes_pretees_necessaires_a_ce_deck')}</p>
      <ul>{lent.map(row => <li key={row.id}>{row.count} × {row.card} · {row.person}</li>)}</ul></div>}
    {!mismatch && choosing && deck && <div>
      <LegendSelect legends={legends} value={null} onChange={(id) => { if (id && !opponents.includes(id)) change([...opponents, id]); }} placeholder={t('tournois.ajouter_un_matchup')} />
      {opponents.map(id => <button key={id} type="button" className="btn-ghost min-h-[44px]" onClick={() => change(opponents.filter(key => key !== id))}>{legendName(id)} ×</button>)}
    </div>}
  </section>;
}
