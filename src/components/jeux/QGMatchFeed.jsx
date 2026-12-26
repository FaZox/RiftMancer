import React, { useMemo } from 'react';
import { t, locale } from '../../lib/i18n.js';
import { championName } from './bits.jsx';
import { LegendArt } from './DuelPoster.jsx';
import { matchResult, RESULT_LABEL } from '../../lib/matchStats.js';

const dayOf = (tt) => { const d = new Date(tt); d.setHours(0, 0, 0, 0); return d.getTime(); };

function whenOf(tt) {
  if (!tt) return '';
  const diff = Math.round((dayOf(Date.now()) - dayOf(tt)) / 864e5);
  if (diff === 0) return t('meta.aujourd_hui');
  if (diff === 1) return t('meta.hier');
  return new Date(tt).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit' });
}

function scoreOf(m) {
  const g = m.games || [];
  return g.length ? `${g.filter(x => x.result === 'win').length}-${g.filter(x => x.result === 'loss').length}` : '';
}

/** Derniers matchs, PC : une vignette par match, ma Légende à gauche et celle de l'adversaire à droite. */
export default function QGMatchFeed({ matches, decks, limit = 5 }) {
  const rows = useMemo(() => matches
    .filter(m => !m.deleted)
    .sort((a, b) => (b.date || b.createdAt || 0) - (a.date || a.createdAt || 0))
    .slice(0, limit), [matches, limit]);
  if (!rows.length) return null;
  return <section className="qg-feed" aria-label={t('matchs.derniers_matchs')}>
    <h3>{t('matchs.derniers_matchs')}</h3>
    <ul>
      {rows.map(m => {
        const res = matchResult(m);
        const mine = decks.find(d => d.id === m.deckId);
        const myLegend = m.myLegendId || mine?.legendId;
        const player = m.opponent || m.oppName || '';
        const opp = player || (m.oppLegendId ? championName(m.oppLegendId) : '—');
        const sub = [player && m.oppLegendId ? championName(m.oppLegendId) : '', mine?.name || (m.myLegendId ? championName(m.myLegendId) : ''), whenOf(m.date || m.createdAt)].filter(Boolean).join(' · ');
        return <li key={m.id} className={`qg-fi ${res === 'loss' ? 'l' : res === 'draw' ? 'd' : 'w'}`}>
          {myLegend && <LegendArt id={myLegend} className="mine" />}
          <LegendArt id={m.oppLegendId} name={opp} className={myLegend ? 'half' : 'full'} />
          <div className="qg-res"><b>{RESULT_LABEL[res]}</b>{scoreOf(m) && <span>{scoreOf(m)}</span>}</div>
          <div className="qg-who"><b>{t('matchs.vs', { name: opp })}</b><small>{sub}</small></div>
        </li>;
      })}
    </ul>
  </section>;
}
