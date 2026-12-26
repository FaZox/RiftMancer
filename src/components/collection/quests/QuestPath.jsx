import React from 'react';
import { QuestArt, totalText } from './QuestParts.jsx';
import { t } from '../../../lib/i18n.js';

// Places of the steps on the path (%): bronze, silver, gold, prestige
const SPOTS = [[12, 58], [38, 42], [65, 60], [89, 40]];
const CURVES = ['M0 78 C6 78 6 50 12 50', 'M12 50 S28 34 38 34', 'M38 34 S54 52 65 52', 'M65 52 S80 32 89 32'];

/**
 * Path of a set: bronze, silver, gold, then prestige, « Tu es ici » on the first unfinished step. `steps`, `prestige`: [{ quest, state, plan, total, cover }].
 */
export default function QuestPath({ mobile, steps, prestige, onOpenQuest, onPrestige }) {
  const labels = {
    start: t('collection.q_e_premiers_pas'),
    base75: t('collection.q_e_base'),
    base: t('collection.q_e_complete'),
  };
  const now = steps.findIndex(s => !s.state.done);
  const nodes = steps.map((s, i) => ({
    key: s.quest.id, cover: s.cover, title: labels[s.quest.id], sub: `${s.state.owned}/${s.state.target}`, total: s.total, medal: ['🥉', '🥈', '🥇'][i],
    cls: s.state.done ? 'done' : i === now ? 'now' : '', open: () => onOpenQuest(s.quest.id),
  }));
  if (prestige.length) {
    const all = prestige.every(p => p.state.done);
    nodes.push({ key: 'prestige', cover: (prestige.find(p => p.quest.id === 'overnumbered') || prestige[0]).cover, title: t('collection.q_prestige'), sub: t('collection.q_foils_et_variantes'), medal: '💎',
      cls: all ? 'done' : now < 0 ? 'now' : '', open: onPrestige });
  }
  const reached = now < 0 ? nodes.length : now + 1;
  return (
      <div className="qz-map">
        {!mobile && <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{CURVES.slice(0, nodes.length).map((d, i) => <path key={d} d={d} className={i < reached ? 'on' : ''} />)}</svg>}
        {nodes.map((n, i) => (
          <button key={n.key} type="button" onClick={n.open} className={`qz-node ${n.cls}`} style={mobile ? undefined : { left: `${SPOTS[i][0]}%`, top: `${SPOTS[i][1]}%` }}>
            <span className="glow block"><span className="m qz-hex block"><span className="qz-hex"><QuestArt card={n.cover} /></span></span></span>
            <span className="block">
              {n.cls === 'now' && <span className="inline-block px-2.5 py-0.5 mb-1 bg-gold-400 text-rift-900 text-[12px] font-bold">{t('collection.q_tu_es_ici')}</span>}
              <b className="font-display text-[16px] text-rift-100"><span aria-hidden="true">{n.medal} </span>{n.title}</b>
              {n.total && <small className="text-[13px] font-bold text-gold-300">{totalText(n.total)}</small>}
              <small className={`text-[13px] ${n.cls === 'done' ? 'text-state-ok' : 'text-rift-300'}`}>{n.sub}{n.cls === 'done' && ` · ${t('collection.q_terminee')}`}</small>
            </span>
          </button>
        ))}
      </div>
  );
}
