import React, { useMemo, useState } from 'react';
import { Minus, Plus, Pencil, Check } from 'lucide-react';
import Sheet from '../common/Sheet.jsx';
import DiffList from '../common/DiffList.jsx';
import { getMatcher, getCardThumbUrl } from '../../lib/cardMatcher.js';
import { getLocalizedName, displayLanguage } from '../../lib/cardLocale.js';
import { canonicalLegend, useLegends, LegendSelect } from '../matches/MatchesView.jsx';
import { opponentRows, planFor, setPlan, planChoices, adjust, planIssues, hasPlan, duplicatePlan } from '../../lib/opponentNotes.js';
import { validateSidePlan } from '../../lib/sidePlan.js';
import { validateDeck } from '../../lib/deckRules.js';
import { useDialog } from '../common/Dialog.jsx';
import { t } from '../../lib/i18n.js';
import { LegendAdvice } from '../jeux/LegendTips.jsx';
import { openLegendTips } from '../../lib/legendTipsNav.js';

/**
 * « Adversaires » (lot 7.4, B.6.3, tel-16): one line per Legend met with this
 * deck (portrait, win rate, games); a tap opens the notes and the sideboard
 * plan in two columns « Sortir » / « Rentrer ». The same view, read only,
 * opens from the points counter (OpponentPlanSheet).
 */
const cardName = (id) => { const c = getMatcher().getCardData(id); return c ? getLocalizedName(c, displayLanguage()) : id; };
const rateClass = (r) => (r == null ? 'text-rift-400' : r >= 50 ? 'text-state-ok' : 'text-state-bad');
const record = (r) => (r.games ? `${r.rate} % · ${r.games} partie${r.games > 1 ? 's' : ''}` : t('echanges.pas_encore_jouee'));

function Portrait({ legendId, size = 40 }) {
  return legendId
    ? <img src={getCardThumbUrl(legendId)} alt="" className="object-cover object-top flex-shrink-0 bg-rift-700" style={{ width: size, height: size }} loading="lazy" />
    : <span className="bg-rift-700 flex-shrink-0" style={{ width: size, height: size }} aria-hidden="true" />;
}

export default function OpponentNotes({ deck, matches, onSave }) {
  const legends = useLegends();
  const [open, setOpen] = useState(null); // legendId
  const [adding, setAdding] = useState(false);
  const rows = useMemo(() => opponentRows(deck, matches, canonicalLegend), [deck, matches]);
  const row = open ? (rows.find(r => r.legendId === open) || { legendId: open, games: 0, rate: null }) : null;

  return (
    <div className="play-tool opponent-list space-y-3">
      {deck.legendId && (
        <button type="button" onClick={() => openLegendTips(deck.legendId, { deckId: deck.id, mine: true })} className="btn-secondary min-h-[44px] px-4 text-[14px]">{t('echanges.comment_jouer_ma_legende')}</button>
      )}
      {!rows.length && (
        <p className="text-[14px] text-rift-400">{t('echanges.aucun_adversaire_pour_l_instant_les')}</p>
      )}
      <ul className="panel divide-y divide-rift-700/60">
        {rows.map(r => (
          <li key={r.legendId}>
            <button type="button" onClick={() => setOpen(r.legendId)} className="w-full flex items-center gap-3 px-3 py-2 min-h-[56px] text-left hover:bg-rift-700/40">
              <Portrait legendId={r.legendId} />
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold text-rift-100 truncate">{cardName(r.legendId)}</span>
                <span className="block text-[13px] text-rift-400">{r.games ? `${r.games} partie${r.games > 1 ? 's' : ''}` : t('echanges.pas_encore_jouee_2')}{hasPlan(r.plan) ? t('echanges.plan_pret') : ''}</span>
              </span>
              <span className={`text-[15px] font-semibold ${rateClass(r.rate)}`}>{r.rate == null ? '—' : `${r.rate} %`}</span>
            </button>
          </li>
        ))}
      </ul>
      {adding
        ? <LegendSelect value={null} legends={legends} placeholder={t('echanges.choisir_la_legende_adverse')} className="w-full"
            onChange={(id) => { setAdding(false); if (id) setOpen(id); }} />
        : <button type="button" onClick={() => setAdding(true)} className="btn-secondary min-h-[44px] px-4 text-[14px]"><Plus className="w-4 h-4" /> {t('echanges.preparer_un_plan_contre_une_legende')}</button>}

      <Sheet open={!!row} onClose={() => setOpen(null)} title={row ? `Contre ${cardName(row.legendId)}` : ''}>
        {row && <PlanEditor key={row.legendId} deck={deck} legendId={row.legendId} row={row} onSave={onSave} />}
      </Sheet>
    </div>
  );
}

/** The plan, read only, then « Modifier ». */
function PlanEditor({ deck, legendId, row, onSave }) {
  const { inform } = useDialog();
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const editing = !!draft;
  const plan = draft?.plan ?? planFor(deck, legendId);
  const choices = planChoices(deck);
  const change = (patch) => setDraft(current => ({ ...current, plan: { ...current.plan, ...patch } }));
  const side = validateSidePlan(deck, plan);
  const save = async (next, base) => {
    if (busy) return;
    setBusy(true);
    try { await onSave(next, base); setDraft(null); }
    catch { await inform({ title: t('reglages.enregistrement_impossible'), message: t('echanges.reessaie_apres_avoir_verifie_le_deck') }); }
    finally { setBusy(false); }
  };
  return (
    <div className="play-tool opponent-plan space-y-4">
      <div className="flex items-center gap-3">
        <Portrait legendId={legendId} size={44} />
        <span className="flex-1 text-[15px] text-rift-100">{cardName(legendId)}</span>
        <span className={`text-[14px] font-semibold ${rateClass(row.rate)}`}>{record(row)}</span>
      </div>
      <LegendAdvice legendId={legendId} onMore={() => openLegendTips(legendId, { deckId: deck.id, tab: 'counter' })} />
      {side.stale && !editing && <div>
        <p className="text-state-warn">{t('echanges.a_revoir_la_liste_a_change')}</p>
        <button className="btn-secondary min-h-[44px]" disabled={busy} onClick={() => save(duplicatePlan(deck, legendId), deck)}>{t('echanges.dupliquer_pour_la_liste_actuelle')}</button>
      </div>}
      {plan.history.length > 0 && <details><summary>{t('echanges.plans_precedents')}</summary>
        {plan.history.map((old, i) => <PlanView key={i} deck={deck} plan={old} />)}
      </details>}
      {editing ? (
        <>
          <label className="block space-y-1">
            <span className="block text-[13px] text-rift-300">{t('collection.notes')}</span>
            <textarea value={plan.note} onChange={e => change({ note: e.target.value })} rows={4} maxLength={2000}
              placeholder={t('echanges.ce_qu_il_faut_savoir_contre')}
              className="w-full bg-rift-900 border border-rift-600/40 text-[14px] text-rift-100 p-2 focus:outline-none focus:border-gold-500/60" />
          </label>
          <label className="block">{t('echanges.ordre_de_jeu')} <select value={plan.playOrder} onChange={e => change({ playOrder: e.target.value })}>
            <option value="any">{t('echanges.indifferent')}</option><option value="first">{t('echanges.premier')}</option><option value="second">{t('echanges.second')}</option>
          </select></label>
          <label className="block">{t('echanges.menaces')} <input className="input w-full" maxLength={500} value={plan.threats} onChange={e => change({ threats: e.target.value })} /></label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PlanColumn title={t('meta.sortir')} sign="−" list={plan.out} pool={choices.out} empty={t('echanges.aucune_carte_dans_le_deck')}
              onChange={(out) => change({ out })} />
            <PlanColumn title={t('meta.rentrer')} sign="+" list={plan.in} pool={choices.in} empty={t('echanges.la_reserve_est_vide_ajoutez_y')}
              onChange={(inn) => change({ in: inn })} />
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => setDraft(null)} className="btn-ghost min-h-[44px]">{t('collection.annuler')}</button>
            <button type="button" disabled={busy} onClick={() => save(setPlan(draft.base, legendId, plan), draft.base)} className="btn-primary flex-1 min-h-[44px]"><Check className="w-4 h-4" /> {t('echanges.termine')}</button>
          </div>
        </>
      ) : (
        <>
          <PlanView deck={deck} plan={plan} />
          <button type="button" disabled={busy} onClick={() => setDraft({ plan, base: deck })} className="btn-secondary w-full min-h-[44px]"><Pencil className="w-4 h-4" /> {t('collection.modifier')}</button>
        </>
      )}
    </div>
  );
}

/** Notes, then « Sortir » / « Rentrer » side by side (tel-16). */
export function PlanView({ deck, plan }) {
  const line = (s, op) => ({ op, label: `${s.quantity} ${cardName(s.cardId)}`, cardId: s.cardId });
  const issues = planIssues(deck, plan);
  const simulation = plan.in.length || plan.out.length ? validateSidePlan(deck, plan, validateDeck) : null;
  if (!hasPlan(plan)) return <p className="text-[14px] text-rift-400">{t('echanges.pas_encore_de_notes_ni_de')}</p>;
  return (
    <div className="play-tool opponent-list space-y-3">
      {plan.note?.trim() && (
        <div>
          <p className="text-[12px] uppercase tracking-wider text-rift-400 mb-1">{t('collection.notes')}</p>
          <p className="panel p-3 text-[14px] text-rift-200 whitespace-pre-wrap">{plan.note}</p>
        </div>
      )}
      {plan.threats && <p>{t('echanges.menaces')} · {plan.threats}</p>}
      {(plan.out.length > 0 || plan.in.length > 0) && (
        <div className="grid grid-cols-2 gap-2">
          <div><p className="text-[12px] uppercase tracking-wider text-rift-400 mb-1">{t('meta.sortir')}</p>{plan.out.length ? <DiffList items={plan.out.map(s => line(s, '-'))} /> : <p className="text-[13px] text-rift-400">{t('meta.rien')}</p>}</div>
          <div><p className="text-[12px] uppercase tracking-wider text-rift-400 mb-1">{t('meta.rentrer')}</p>{plan.in.length ? <DiffList items={plan.in.map(s => line(s, '+'))} /> : <p className="text-[13px] text-rift-400">{t('meta.rien')}</p>}</div>
        </div>
      )}
      {issues.map(t => <p key={t} className="text-[13px] text-state-warn">{t}</p>)}
      {simulation?.issues.length > 0 && <p className="text-state-warn">{t('echanges.le_plan_contient_des_quantites_ou')}</p>}
      {simulation?.check?.errors.map(text => <p key={text} className="text-state-warn">{text}</p>)}
    </div>
  );
}

function PlanColumn({ title, sign, list, pool, empty, onChange }) {
  const rest = [...pool.keys()].filter(id => !list.some(s => s.cardId === id))
    .sort((a, b) => cardName(a).localeCompare(cardName(b), 'fr'));
  return (
    <div className="space-y-2">
      <p className="text-[12px] uppercase tracking-wider text-rift-400">{title}</p>
      {list.map(s => (
        <div key={s.cardId} className="flex items-center gap-2">
          <span className={`w-3 font-bold ${sign === '+' ? 'text-state-ok' : 'text-state-bad'}`} aria-hidden="true">{sign}</span>
          <span className="flex-1 min-w-0 text-[14px] text-rift-100 truncate">{cardName(s.cardId)}</span>
          <button type="button" onClick={() => onChange(adjust(list, s.cardId, -1))} aria-label={t('echanges.une_de_moins', { cardName: cardName(s.cardId) })} className="btn-ghost min-h-[36px] min-w-[36px]"><Minus className="w-4 h-4" /></button>
          <span className="w-5 text-center text-[14px] text-rift-100">{s.quantity}</span>
          <button type="button" onClick={() => onChange(adjust(list, s.cardId, 1, pool.get(s.cardId) || 0))} disabled={s.quantity >= (pool.get(s.cardId) || 0)}
            aria-label={t('echanges.une_de_plus', { cardName: cardName(s.cardId) })} className="btn-ghost min-h-[36px] min-w-[36px]"><Plus className="w-4 h-4" /></button>
        </div>
      ))}
      {pool.size === 0
        ? <p className="text-[13px] text-rift-400">{empty}</p>
        : rest.length > 0 && (
          <select value="" aria-label={t('echanges.ajouter_une_carte_a', { title })} onChange={e => e.target.value && onChange(adjust(list, e.target.value, 1, pool.get(e.target.value)))}
            className="w-full h-10 bg-rift-900 border border-rift-600/40 text-[14px] text-rift-100 px-2">
            <option value="">{t('echanges.ajouter_une_carte')}</option>
            {rest.map(id => <option key={id} value={id}>{cardName(id)} (×{pool.get(id)})</option>)}
          </select>
        )}
    </div>
  );
}

/** From the points counter: the plan against the opposing Legend, read only. */
export function OpponentPlanSheet({ open, deck, legendId, matches, onClose }) {
  const rows = useMemo(() => (deck ? opponentRows(deck, matches, canonicalLegend) : []), [deck, matches]);
  const id = legendId ? canonicalLegend(legendId) : null;
  const row = rows.find(r => r.legendId === id) || { games: 0, rate: null };
  return (
    // above the counter (z-80)
    <div className="relative z-[90]">
      <Sheet open={open} onClose={onClose} title={id ? `Contre ${cardName(id)}` : t('collection.notes')}>
        {!deck && <p className="text-[14px] text-rift-400">{t('echanges.choisissez_votre_deck_pour_voir_vos')}</p>}
        {deck && !id && <p className="text-[14px] text-rift-400">{t('echanges.choisissez_la_legende_adverse_pour_voir')}</p>}
        {deck && id && (
          <div className="play-tool opponent-list space-y-3">
            <p className={`text-[14px] font-semibold ${rateClass(row.rate)}`}>{deck.name} · {record(row)}</p>
            <PlanView deck={deck} plan={planFor(deck, id)} />
            <LegendAdvice legendId={id} onMore={() => openLegendTips(id, { deckId: deck.id, tab: 'counter' })} />
            <p className="text-[13px] text-rift-400">{t('echanges.pour_modifier_decks')} {deck.name} {t('echanges.adversaires')}</p>
          </div>
        )}
      </Sheet>
    </div>
  );
}
