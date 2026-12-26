import { countdown } from '../../lib/arena.js';
import { artVars } from '../../lib/legendFocus.js';
import React from 'react';
import { t, locale } from '../../lib/i18n.js';
import EveningChallenge from './EveningChallenge.jsx';

export default function QGUpcomingEvent({ onExpire, clock, competition, ev, deck, lastDuel, artOf, shortName, onEdit, tipsButton, prep, org, copies, onLaunch }) {
  return <section data-planned={clock ? true : undefined} className={`a-vs${!competition?' casual-evening':''}`}>
          <span className="a-tag pink"><span className="a-unskew">{!competition?t('tournois.prochaine_soiree'):t('tournois.prochain_tournoi')}</span></span>
          {clock ? (
            <>
              {!competition && <div className="a-vsrow">
                <div className="a-pl me" style={artVars(deck.legendId)}><b>{t('tournois.toi')}</b><small>{shortName(deck.legendId)}</small></div>
                <div className="a-vsx">VS</div>
                <div className="a-pl op" style={artVars(lastDuel?.oppLegendId)}>
                  <b>{lastDuel?.oppName ? lastDuel.oppName.toUpperCase() : '?'}</b>
                  <small>{lastDuel?.oppLegendId ? shortName(lastDuel.oppLegendId) : t('matchs.adversaire')}</small>
                </div>
              </div>}
              <EventClock key={ev.dateIso} dateIso={ev.dateIso} onExpire={onExpire} />
              <div className="a-where">
                {ev.name} · {new Date(ev.dateIso).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })} {new Date(ev.dateIso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })} · {ev.place}<br />
                {ev.format}{!competition && ev.participants && <p>{ev.participants}</p>}
              </div>
              <button type="button" className="a-btn ghost" style={{ alignSelf: 'flex-start', padding: '8px 14px', fontSize: 12 }} onClick={() => onEdit()}>{competition ? t('tournois.modifier_le_tournoi') : t('tournois.modifier_la_soiree')}</button>
              {tipsButton}
            </>
          ) : (
            <>
              <p className="a-where" style={{ color: '#f2f4f7' }}>{competition ? t('tournois.aucun_tournoi_prevu') : t('tournois.aucune_soiree_prevue_pour_l_instant')}</p>
              <button type="button" className="a-btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => onEdit()}>{competition ? t('tournois.planifier_un_tournoi') : t('tournois.prevoir_une_soiree')}</button>
              {tipsButton}
            </>
          )}
          {competition ? prep : <EveningChallenge org={org} copies={copies} onLaunch={onLaunch} />}
        </section>;
}

function EventClock({ dateIso, onExpire }) {
  const [cd, setTime] = React.useState(() => countdown(dateIso));
  React.useEffect(() => {
    const timer = setInterval(() => {
      const remaining = countdown(dateIso);
      if (remaining.past) { clearInterval(timer); onExpire(); }
      else setTime(remaining);
    }, 1000);
    return () => clearInterval(timer);
  }, [dateIso, onExpire]);
  const clock = cd && !cd.past ? [
    [String(cd.d).padStart(2, '0'), t('tournois.jours')],
    [String(cd.h).padStart(2, '0'), t('tournois.h')],
    [String(cd.m).padStart(2, '0'), t('tournois.min')],
    [String(cd.s).padStart(2, '0'), t('tournois.s')],
  ] : null;
  return clock && <div className="a-clock" role="timer" aria-label={t('tournois.compte_a_rebours')}>
    {clock.map(([number, unit]) => <div key={unit}><b>{number}</b><small>{unit}</small></div>)}
  </div>;
}
