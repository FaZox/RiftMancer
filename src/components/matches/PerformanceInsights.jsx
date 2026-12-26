import React, { useState } from 'react';
import { performanceInsights } from '../../lib/performanceInsights.js';
import { matchResult, RESULT_LABEL } from '../../lib/matchStats.js';
import { t, locale } from '../../lib/i18n.js';
import { trainingMatchups } from '../../lib/trainingMatchups.js';
import { legendName } from './MatchesView.jsx';

export default function PerformanceInsights({ matches, decks = [], compact = false, onRecord, deckId: deckIdProp, onDeckId }) {
  const [detail, setDetail] = useState(-1);
  const [windowDays, setWindowDays] = useState(0);
  const [now] = useState(Date.now);
  const [ownDeckId, setOwnDeckId] = useState('');
  const deckId = deckIdProp ?? ownDeckId;
  const setDeckId = onDeckId || setOwnDeckId;
  const [version, setVersion] = useState('');
  const versions = decks.find(deck => deck.id === deckId)?.versions ?? [];
  const filters = { deckId, version: version ? Number(version) : null };
  const insights = performanceInsights(matches, windowDays ? { ...filters, from: now - windowDays * 864e5, to: now } : filters);
  const training = trainingMatchups(matches, { deckId });
  const showDate = stamp => new Date(stamp).toLocaleDateString(locale());
  return <section className="play-box play-insights panel p-3 space-y-2">
    <h3 className="font-semibold">{t('scanner.progression')}{compact && <span className="text-sm font-normal"> · {t('matchs.tous_tes_decks')}</span>}</h3>
    {!compact && <div className="play-filters">
    <label>{t('collection.periode')} <select className="input-field" value={windowDays} onChange={e => { setWindowDays(Number(e.target.value)); setDetail(-1); }}>
      <option value="0">{t('cercle.tout_l_historique')}</option>
      <option value="30">{t('cercle.30_derniers_jours')}</option>
      <option value="60">{t('matchs.60_derniers_jours')}</option>
    </select></label>
    {decks.length > 0 && <label className="block">{t('matchs.deck_2')} <select className="input-field" value={deckId} onChange={e => { setDeckId(e.target.value); setVersion(''); setDetail(-1); }}>
      <option value="">{t('nav.tous')}</option>{decks.map(deck => <option key={deck.id} value={deck.id}>{deck.name}</option>)}
    </select></label>}
    {versions.length > 0 && <label className="block">{t('matchs.version_du_deck')} <select className="input-field" value={version} onChange={e => { setVersion(e.target.value); setDetail(-1); }}>
      <option value="">{t('matchs.toutes')}</option>{versions.map(v => <option key={v.n} value={v.n}>{`V${v.n}`}</option>)}
    </select></label>}
    </div>}
    {insights.map((insight, i) => <div key={i} className="insight-result">
      <p>{insight.stats.n === 0 ? t('matchs.aucun_match_enregistre_pour_l_instant') : insight.confidence === 'insufficient' ? t('matchs.peu_de_matchs_poursuis_les_essais') : t('matchs.bilan_de_la_periode')}{insight.filters.from != null && <> · {showDate(insight.filters.from)} – {showDate(insight.filters.to)}</>}</p>
      {insight.stats.n > 0 && <p className="text-sm">{t('meta.matchs_v_d_n', insight.stats)}</p>}
      {insight.stats.n === 0 && onRecord && <button className="btn-ghost min-h-[44px]" onClick={onRecord}>{t('matchs.enregistrer_un_match')}</button>}
      {!compact && insight.rows.length > 0 && <button className="btn-ghost min-h-[44px]" aria-expanded={detail === i} onClick={() => setDetail(detail === i ? -1 : i)}>{t('matchs.voir_ces_matchs')}</button>}
      {detail === i && <ul>{insight.rows.map((match, j) => <li key={match.id ?? j}>{showDate(match.date ?? match.createdAt)} · {RESULT_LABEL[matchResult(match)]}</li>)}</ul>}
    </div>)}
    {training.length > 0 && <div className="insight-training">
      <h4 className="font-semibold text-sm">{t('matchs.a_travailler')}</h4>
      <ul className="text-sm">{training.map(r => <li key={r.legendId}>{legendName(r.legendId)} · {r.reason === 'weak'
        ? t('matchs.resultat_faible_v_sur_matchs', { win: r.stats.win, n: r.stats.n })
        : t('matchs.peu_de_pratique_match_s_seulement', { n: r.stats.n })}</li>)}</ul>
    </div>}
  </section>;
}
