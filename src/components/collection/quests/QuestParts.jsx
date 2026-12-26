import React from 'react';
import { euro } from '../../../lib/prices.js';
import { fullImageSrc, handleImageError, thumbSrc } from '../../../lib/nativeAssets.js';
import { t } from '../../../lib/i18n.js';

export const percent = (v) => `${Math.floor(v * 100 + 1e-9)} %`;

/** « 3 % » and « 12 % », with a decimal when both would read the same; never 100 % before the end. */
export function totalPair({ from, to }) {
  const one = (v, d) => { const p = 10 ** d; const x = Math.round(v * 100 * p) / p; return v < 1 ? Math.min(x, 100 - 1 / p) : x; };
  const d = one(from, 0) === one(to, 0) ? 1 : 0;
  const show = (v) => `${String(one(v, d)).replace('.', ',')} %`;
  return { avant: show(from), apres: show(to) };
}
/** Overall completion once the quest is done (`total` from questTotal): short for a painting, a sentence for the quest. */
export function totalText(total, long = false) {
  const p = totalPair(total);
  if (long) return total.name ? t('collection.q_total_extension_phrase', { name: total.name, ...p }) : t('collection.q_total_collection_phrase', p);
  return total.name ? t('collection.q_total_extension', p) : t('collection.q_total_collection', p);
}

/** What is left to pay: « ≈ 6,12 € », « ≈ 6,12 € + 2 sans prix », « Terminée ». */
export function costText(state) {
  if (state.done) return t('collection.q_terminee');
  if (!state.need) return t('collection.q_commandee');
  if (state.unpriced && state.unpriced === state.need) return t('collection.q_sans_prix', { n: state.unpriced });
  return state.unpriced ? `≈ ${euro(state.cost)} + ${t('collection.q_sans_prix', { n: state.unpriced })}` : `≈ ${euro(state.cost)}`;
}

/** Progress bar: owned in gold, what the budget adds in pale gold. */
export function QuestBar({ pct, gain = 0, done = false }) {
  return (
    <span className="relative block h-1.5 w-full bg-rift-700" aria-hidden="true">
      <span className="absolute inset-y-0 left-0 bg-gold-500/35" style={{ width: `${Math.max(pct, gain) * 100}%` }} />
      <span className={`absolute inset-y-0 left-0 ${done ? 'bg-state-ok' : 'bg-gold-400'}`} style={{ width: `${pct * 100}%` }} />
    </span>
  );
}

/** Illustration of a card, framed on its art (battlefields are printed sideways). */
export function QuestArt({ card, large = false }) {
  if (!card) return null;
  // The phone may not have the full-size picture: its thumbnail first, then the usual fallbacks
  const onError = (e) => {
    const img = e.currentTarget;
    if (large && !img.dataset.thumb) { img.dataset.thumb = '1'; img.src = thumbSrc(card.id); } else handleImageError(e, card.id);
  };
  return <img src={large ? fullImageSrc(card.id) : thumbSrc(card.id)} alt="" loading="lazy" draggable={false} onError={onError} className={`qz-art ${card.type === 'battlefield' ? 'field' : ''}`} />;
}

/** A quest as a painting: grey where cards are missing, tinted where the budget reaches, in colour where they are owned. */
export function QuestPoster({ quest, state, plan, total = null, cover, medal = null, big = false, onOpen }) {
  const art = <QuestArt card={cover} large={big} />;
  return (
    <button type="button" onClick={onOpen} className={`qz-po ${big ? 'big' : ''} ${state.done ? 'full' : ''}`} style={{ '--pct': `${state.pct * 100}%`, '--gain': `${Math.max(plan.pct, state.pct) * 100}%` }}>
      <span className="ly qz-off">{art}</span>
      {!state.done && plan.pct > state.pct && <span className="ly qz-gain">{art}</span>}
      {state.pct > 0 && <span className="ly qz-own">{art}</span>}
      {state.done ? <span className="qz-seal qz-hex" aria-hidden="true">✓</span> : <span className="pc font-display text-rift-100">{percent(state.pct)}</span>}
      <span className="tx">
        <b className="block font-display text-[15px] leading-tight text-rift-100">{medal && <span aria-hidden="true">{medal} </span>}{quest.title}</b>
        <span className={`block mt-0.5 text-[12px] ${state.done ? 'text-state-ok' : 'text-rift-300'}`}>{state.owned}/{state.target} · {costText(state)}</span>
        {total && <span className="block text-[13px] font-bold text-gold-300">{totalText(total)}</span>}
        {!state.done && plan.done && plan.buy.length > 0 && <span className="block text-[12px] text-state-ok">{t('collection.q_realisable')}</span>}
        {!state.done && plan.buy.length > 0 && !plan.done && <span className="block text-[12px] text-gold-400">{t('collection.q_avec_budget', { n: plan.buy.length, p: percent(plan.pct) })}</span>}
      </span>
    </button>
  );
}
