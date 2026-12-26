import React, { useState } from 'react';
import { QuestArt, totalText } from './QuestParts.jsx';
import { euro } from '../../../lib/prices.js';
import { t } from '../../../lib/i18n.js';

// Phone: finished quests shown before « tout voir »
const WINS_SHORT = 3;
const MEDALS = { start: '🥉', base75: '🥈', base: '🥇' };

/**
 * Top of the quests: the budget, then every quest it finishes together with one list of cards (`plan` from budgetPlan),
 * the overall completion it leads to and what the next step still lacks.
 */
export default function QuestBudget({ mobile, plan, budget, covers, total, noPrices, bar, orders, onOpenQuest }) {
  const n = plan.quests.length;
  const [allWins, setAllWins] = useState(!mobile);
  const wins = allWins ? plan.quests : plan.quests.slice(0, WINS_SHORT);
  return (
    <section className="qz-plan" aria-label={t('collection.q_plan_titre')}>
      {bar}
      {orders > 0 && (
        <button type="button" className="w-full mt-3 min-h-[44px] px-3 flex items-center justify-between gap-3 border border-state-ok/50 bg-rift-800 text-left text-[14px] text-rift-100" onClick={() => onOpenQuest('orders')}>
          <span><span aria-hidden="true">📦 </span>{t('collection.q_en_route', { n: orders })}</span><span className="text-state-ok font-bold">{t('collection.q_en_route_voir')}</span>
        </button>
      )}
      {noPrices ? <p className="mt-3 text-[13px] text-state-warn">{t('collection.q_prix_absents')}</p> : (
        <>
          <div className={`mt-4 flex gap-4 ${mobile ? 'flex-col' : 'items-center justify-between'}`}>
            <div>
              <h2 className={`font-display font-bold leading-tight text-rift-100 ${mobile ? 'text-[20px]' : 'text-[26px]'}`}>
                {!n ? t('collection.q_plan_aucune') : budget == null ? t('collection.q_plan_sans_limite', { n }) : t('collection.q_plan_avec', { n, prix: euro(budget) })}
              </h2>
              {plan.buy.length > 0 && <p className="mt-1 text-[14px] text-rift-200">{t('collection.q_plan_resume', { n: plan.buy.length, prix: euro(plan.cost) })} {total && <b className="text-gold-300">{totalText(total)}</b>}</p>}
              {plan.next && <p className="mt-1 text-[13px] text-rift-300">{plan.next.ahead > 0 ? t('collection.q_plan_avance', { name: plan.next.quest.title, n: plan.next.ahead, reste: plan.next.rest }) : plan.next.short > 0 ? t('collection.q_plan_suivante', { name: plan.next.quest.title, prix: euro(plan.next.short) }) : t('collection.q_plan_trop', { name: plan.next.quest.title, n: plan.next.more })}</p>}
            </div>
            {plan.buy.length > 0 && <button type="button" className="btn-primary flex-shrink-0" onClick={() => onOpenQuest('budget')}>{t('collection.q_plan_voir', { n: plan.buy.length })}</button>}
          </div>
          {n > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2.5">
              {wins.map(q => (
                <li key={q.id}>
                  <button type="button" className="qz-win" onClick={() => onOpenQuest(q.id)}>
                    <span className="qz-hex h"><QuestArt card={covers.get(q.id)} /></span>
                    <span className="text-left">{MEDALS[q.id] && <span aria-hidden="true">{MEDALS[q.id]} </span>}{q.title}</span>
                    <span className="text-state-ok" aria-hidden="true">✓</span>
                  </button>
                </li>
              ))}
              {wins.length < n && <li><button type="button" className="qz-win !px-4 text-gold-400" onClick={() => setAllWins(true)}>{t('collection.q_voir_tout', { n })}</button></li>}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
