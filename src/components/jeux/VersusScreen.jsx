import React from 'react';

import { t, locale } from '../../lib/i18n.js';
import { artVars } from '../../lib/legendFocus.js';
import { matchResult, RESULT_LABEL } from '../../lib/matchStats.js';
import { legendName } from '../matches/MatchesView.jsx';
import { LegendArt } from './DuelPoster.jsx';

const TONE = { win: 'w', loss: 'l', draw: 'd' };
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const when = (m) => m.date || m.createdAt || 0;

/**
 * Écran de versus (univers Jeux) : légendes face à face, manches gagnées en hexagones,
 * les trois boutons Victoire / Défaite / Nul (un appui enregistre, `onResult`),
 * puis la frise de la soirée (événement en cours) ou la liste des 5 derniers matchs.
 */
export default function VersusScreen({
  myLegendId, oppLegendId, myLegendName, oppLegendName, deckName, deckList, deckId, onDeck,
  onPickOpp, onResult, busy, matches, eventName, onEdit,
}) {
  const now = Date.now();
  const evening = eventName ? matches.filter((m) => m.eventName === eventName && sameDay(when(m), now)).sort((a, b) => when(a) - when(b)) : [];
  const wins = evening.filter((m) => matchResult(m) === 'win').length;
  const losses = evening.filter((m) => matchResult(m) === 'loss').length;
  const recent = matches.slice(0, 5);
  const letter = { win: t('cercle.v'), loss: t('cercle.d'), draw: t('cercle.n') };
  const hexes = Math.max(2, wins, losses);

  return (
    <div className="vs-screen">
      <div className="vs-arena">
        <div className="vs-side vs-me" style={artVars(myLegendId)}>
          <b><small>{t('cercle.toi')}</small>{deckName || myLegendName || t('matchs.ma_legende')}</b>
          <select className="input-field" aria-label={t('matchs.mon_deck')} value={deckId || ''} onChange={(e) => onDeck(e.target.value)}>
            <option value="">{t('matchs.sans_deck')}</option>
            {deckList.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div className="vs-center">
          <div className="vs-vs">VS</div>
          <div className="vs-pts" role="img" aria-label={`${wins} - ${losses}`}>
            {Array.from({ length: hexes }, (_, i) => <i key={`a${i}`} className={i < wins ? 'c' : ''} />)}
            <span />
            {Array.from({ length: hexes }, (_, i) => <i key={`b${i}`} className={i < losses ? 'p' : ''} />)}
          </div>
          <div className="vs-res">
            <p>{t('matchs.noter_la_manche')}</p>
            {['win', 'loss', 'draw'].map((r) => (
              <button key={r} type="button" disabled={busy} className={`vs-r vs-r-${TONE[r]}`} onClick={(e) => { if (e.detail <= 1) onResult(r); }}>{RESULT_LABEL[r]}</button>
            ))}
          </div>
        </div>
        <button type="button" className="vs-side vs-opp" style={artVars(oppLegendId)} onClick={onPickOpp}>
          <b><small>{t('matchs.adversaire_2')}</small>{oppLegendId ? oppLegendName : t('matchs.choisir_sa_legende')} ▸</b>
        </button>
      </div>
      {eventName ? (
        <div className="vs-timeline" aria-label={eventName}>
          {evening.map((m, i) => {
            const r = matchResult(m);
            return (
              <button key={m.id} type="button" className={`vs-t vs-t-${TONE[r] || 'd'}`} onClick={() => onEdit(m)}
                title={new Date(when(m)).toLocaleDateString(locale())}>
                {`R${m.round || i + 1}`} {RESULT_LABEL[r]}
              </button>
            );
          })}
          <span className="vs-t vs-t-now">{t('cercle.en_cours')}</span>
        </div>
      ) : recent.length > 0 ? (
        <div className="vs-recent">
          <h3>{t('matchs.derniers_matchs')}</h3>
          <ul>
            {recent.map((m) => {
              const r = matchResult(m);
              const opp = m.oppName || (m.oppLegendId ? legendName(m.oppLegendId) : t('matchs.adversaire_inconnu'));
              return (
                <li key={m.id}>
                  <button type="button" onClick={() => onEdit(m)}>
                    <span className={`vs-pill vs-pill-${TONE[r] || 'd'}`} title={RESULT_LABEL[r]}>{letter[r]}</span>
                    <LegendArt id={m.oppLegendId} name={opp} className="vs-recent-art" />
                    <span className="vs-recent-name">{opp}</span>
                    <time>{new Date(when(m)).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}</time>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
