import React, { useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import Sheet from '../../common/Sheet.jsx';
import { displayName, getLocalizedName } from '../../../lib/cardLocale.js';
import { compileQuery, parseQuery, OPTIONS, VALUE_LABEL } from '../../../lib/cardQuery.js';
import { BUDGETS, forCards, MAX_CARDS, PRICE_FLOORS, SHIPPING_SHARES, freeQuest, printKind } from '../../../lib/quests.js';
import { euro } from '../../../lib/prices.js';
import { thumbSrc } from '../../../lib/nativeAssets.js';
import { printKindLabel } from '../../../lib/prints.js';
import { t } from '../../../lib/i18n.js';

export const round = (v) => euro(v).replace(/[.,]00(?!\d)/, '');
const field = 'h-11 px-3 bg-rift-800 border border-rift-600 text-[14px] text-rift-100 placeholder:text-rift-500 outline-none focus:border-gold-500/60';

function Choice({ label, options, value, onPick, children = null }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      <span className="text-[13px] text-rift-300">{label}</span>
      {options.map(([v, text]) => <button key={String(v)} type="button" className="chip !h-9" aria-pressed={value === v} onClick={() => onPick(v)}>{text}</button>)}
      {children}
    </div>
  );
}

/**
 * Budget applied to every quest: ready amounts, free amount or no limit, always at hand. « Filtres » folds what changes
 * less often: once or per month, postage, cards at most, least price of a card (summed up beside the button).
 */
export function BudgetBar({ prefs, patch, spent, mobile = false }) {
  const [open, setOpen] = useState(false);
  const limited = prefs.budget != null;
  const left = prefs.monthly ? Math.max(0, prefs.budget - spent) : prefs.budget;
  const [amount, setAmount] = useState(() => (limited && !BUDGETS.includes(prefs.budget) ? String(prefs.budget) : ''));
  const choose = (budget) => { setAmount(''); patch({ budget }); };
  const summary = [limited && prefs.monthly && t('collection.q_par_mois'), limited && prefs.shipping > 0 && t('collection.q_port_court', { p: Math.round(prefs.shipping * 100) }),
    prefs.maxCards != null && t('collection.q_max_court', { n: prefs.maxCards }), prefs.floor > 0 && t('collection.q_plancher_court', { prix: euro(prefs.floor) })].filter(Boolean).join(' · ');
  return (
    <div className="p-3 border border-gold-500/25 bg-rift-800/60" role="group" aria-label={t('collection.q_budget')}>
      <div className="flex flex-wrap items-center gap-2">
        <b className={`text-[13px] text-rift-100 mr-1 ${mobile ? 'w-full' : ''}`}>{t('collection.q_budget')}</b>
        {BUDGETS.map(b => <button key={b} type="button" className="chip !h-9" aria-pressed={prefs.budget === b} onClick={() => choose(b)}>{round(b)}</button>)}
        <input type="number" inputMode="decimal" min="1" step="1" aria-label={t('collection.q_autre_montant')} placeholder={t('collection.q_autre_montant')}
          value={amount} onChange={e => { setAmount(e.target.value); const v = parseFloat(e.target.value); if (v > 0) patch({ budget: v }); }} className={`${field} !h-9 w-[130px] !text-[13px]`} />
        <button type="button" className="chip !h-9" aria-pressed={!limited} onClick={() => choose(null)}>{t('collection.q_sans_limite')}</button>
        <button type="button" className={`chip !h-9 ${mobile ? '' : 'ml-auto'} ${open ? '!border-gold-400 !text-gold-400' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
          <SlidersHorizontal className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />{t('collection.filtres')}
        </button>
      </div>
      {!open && summary && <p className={`mt-2 text-[12px] text-rift-400 ${mobile ? '' : 'text-right'}`}>{summary}</p>}
      {open && (
        <div className="mt-3 pt-1 border-t border-gold-500/20">
          {limited && <Choice label={t('collection.q_periode')} value={prefs.monthly} onPick={v => patch({ monthly: v })} options={[[false, t('collection.q_une_fois')], [true, t('collection.q_par_mois')]]}>
            {prefs.monthly && <span className="text-[12px] text-rift-300">{t('collection.q_reste_ce_mois', { reste: euro(left), paye: euro(spent) })}</span>}
          </Choice>}
          {limited && <Choice label={t('collection.q_port')} value={prefs.shipping} onPick={v => patch({ shipping: v })} options={SHIPPING_SHARES.map(v => [v, v ? `${Math.round(v * 100)} %` : t('collection.q_port_aucun')])}>
            <span className="text-[13px] text-gold-300">{t('collection.q_port_reste', { prix: euro(forCards(left, prefs.shipping)) })}</span>
          </Choice>}
          <Choice label={t('collection.q_max')} value={prefs.maxCards} onPick={v => patch({ maxCards: v })} options={MAX_CARDS.map(v => [v, v == null ? t('collection.q_sans_limite') : String(v)])} />
          <Choice label={t('collection.q_plancher')} value={prefs.floor} onPick={v => patch({ floor: v })} options={PRICE_FLOORS.map(v => [v, v ? euro(v) : t('collection.q_port_aucun')])} />
        </div>
      )}
    </div>
  );
}

/** Search of one card (trophy): every printing, the dearest first. */
export function PickCardSheet({ catalog, priceOf, onPick, onClose }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const ok = compileQuery(parseQuery(q), { extra: (c) => ({ nameFr: getLocalizedName(c, 'French') }) });
    return catalog.filter(ok).map(card => ({ card, price: priceOf(card) })).sort((a, b) => (b.price ?? -1) - (a.price ?? -1)).slice(0, 40);
  }, [catalog, q, priceOf]);
  return (
    <Sheet open title={t('collection.q_choisir_une_carte')} onClose={onClose}>
      <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder={t('matchs.chercher')} aria-label={t('matchs.chercher')} className={`${field} w-full`} />
      <ul className="mt-3 space-y-1">
        {list.map(({ card, price }) => (
          <li key={card.id}>
            <button type="button" onClick={() => onPick(card.id)} className="w-full flex items-center gap-3 p-1.5 text-left hover:bg-rift-700">
              <img src={thumbSrc(card.id)} alt="" loading="lazy" className="w-10 h-auto flex-shrink-0" />
              <span className="flex-1 min-w-0"><b className="block text-[14px] text-rift-100 truncate">{displayName(card)}</b><small className="text-[12px] text-rift-400">{card.setName || card.set} · {printKindLabel({ ...card, variant: printKind(card) })}</small></span>
              <span className="text-[13px] text-state-ok">{price != null ? euro(price) : '—'}</span>
            </button>
          </li>
        ))}
      </ul>
      {!list.length && <p className="mt-3 text-[13px] text-rift-400">{t('collection.aucune_carte_ne_correspond')}</p>}
    </Sheet>
  );
}

function Chips({ label, options, value, onChange }) {
  const flip = (v) => onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v]);
  return (
    <div className="mt-4" role="group" aria-label={label}>
      <p className="mb-1.5 text-[13px] font-semibold text-rift-300">{label}</p>
      <div className="flex flex-wrap gap-2">{options.map(([v, l]) => <button key={v} type="button" className="chip !h-10" aria-pressed={value.includes(v)} onClick={() => flip(v)}>{l}</button>)}</div>
    </div>
  );
}

/** Free quest: a name and filters, with the number of cards while choosing. */
export function FreeQuestSheet({ initial, sets, catalog, hasFoil, onSave, onClose }) {
  const [def, setDef] = useState(initial);
  const put = (p) => setDef(d => ({ ...d, ...p }));
  const n = useMemo(() => freeQuest(catalog, def, { hasFoil, extra: (c) => ({ nameFr: getLocalizedName(c, 'French') }) }).items.length, [catalog, def, hasFoil]);
  const save = () => onSave({ ...def, id: def.id || Date.now().toString(36), name: def.name.trim() || t('collection.q_quete_libre') });
  return (
    <Sheet open title={initial.id ? t('collection.q_modifier') : t('collection.q_nouvelle_quete')} onClose={onClose}
      footer={<button type="button" className="btn-primary w-full" disabled={!n} onClick={save}>{t('collection.q_enregistrer', { n })}</button>}>
      <input value={def.name} onChange={e => put({ name: e.target.value })} maxLength={60} placeholder={t('collection.q_nom_de_la_quete')} aria-label={t('collection.q_nom_de_la_quete')} className={`${field} w-full`} />
      <input value={def.text} onChange={e => put({ text: e.target.value })} placeholder={t('collection.q_texte_ou_nom')} aria-label={t('collection.q_texte_ou_nom')} className={`${field} w-full mt-2`} />
      <Chips label={t('collection.extensions')} options={sets.map(s => [s.code, s.name])} value={def.sets} onChange={v => put({ sets: v })} />
      <Chips label={t('collection.domaines')} options={OPTIONS.d.map(d => [d, VALUE_LABEL.d[d]])} value={def.d} onChange={v => put({ d: v })} />
      <Chips label={t('collection.q_type')} options={OPTIONS.t.map(x => [x, VALUE_LABEL.t[x]])} value={def.t} onChange={v => put({ t: v })} />
      <Chips label={t('cartes.rarete')} options={OPTIONS.r.map(r => [r, VALUE_LABEL.r[r]])} value={def.r} onChange={v => put({ r: v })} />
      <div className="mt-4 mb-4 flex flex-wrap gap-2">
        <button type="button" className="chip !h-10" aria-pressed={def.foil} onClick={() => put({ foil: !def.foil })}>{t('collection.q_en_foil')}</button>
        <button type="button" className="chip !h-10" aria-pressed={!def.baseOnly} onClick={() => put({ baseOnly: !def.baseOnly })}>{t('collection.q_avec_variantes')}</button>
      </div>
    </Sheet>
  );
}
