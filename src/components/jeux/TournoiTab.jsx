import React from 'react';
import { Pause, Play } from 'lucide-react';

import { t } from '../../lib/i18n.js';

import { BO3 } from '../../lib/swiss.js';
import { Av, Chip, Grow, H, Tabs } from './bits.jsx';
import { useCercle } from './cercleViews.jsx';
import { useTournoi, Pairs, Stand, MesTournois } from './tournoiViews.jsx';
import { TournoiStep, useTournoiSteps } from './tournoiFlow.jsx';
import { roundDone } from '../../lib/tournoi.js';
import { SoireesList } from './chroniqueViews.jsx';
import { useSalleApi } from './salleViews.jsx';
import { startPhoneHost, stopPhoneHost, phoneHostBase } from '../../lib/salleHostBridge.js';

/**
 * Salle hébergée par CE téléphone : démarre son serveur (plugin RiftboundHost, routes
 * servies en Java par SalleHost.java) avant de créer la salle, et l'arrête quand l'hôte
 * la supprime. Les autres actions (démarrer, résultat, ronde, terminer) passent par la
 * même API que le PC. Le serveur répond écran éteint (ETUDE-hebergement-telephone.md § 7 quater).
 */
function phoneSalleApi(salle, notify) {
  return {
    ...salle,
    heberger: async (name) => {
      try {
        await startPhoneHost();
      } catch (e) {
        notify?.(t('cercle.serveur_du_telephone_impossible', { m: String(e?.message || e) }), 'error');
        return null;
      }
      return salle.heberger(name, phoneHostBase());
    },
    supprimer: async () => {
      await salle.supprimer();
      await stopPhoneHost().catch(() => {});
    },
  };
}

/**
 * Tournoi, téléphone (PLAN-jeux-pages.md § 5, maquette arene-mobile.html
 * « Tournoi en cours ») : la soirée en cours en colonne — minuteur, ta table
 * avec saisie Bo3, classement. Sans soirée locale : héberger une salle sur ce
 * téléphone, ou rejoindre une salle hébergée par un PC ou un autre téléphone (QR).
 */
export default function TournoiTab({ org, showNotification }) {
  const cercle = useCercle(org, [], null);
  const tv = useTournoi(org, showNotification);
  const salle = phoneSalleApi(useSalleApi(org, showNotification), showNotification);
  const flow = useTournoiSteps(tv, salle);
  return (
    <div className="jp cols">
      <Tabs tabs={flow.tabs} value={flow.step} onChange={flow.setStep} ariaLabel={t('nav.tournois')} />
      <TournoiStep flow={flow} tv={tv} salle={salle} cercle={cercle} org={org} notify={showNotification}
        canHost hostHint={t('tournois.wi_fi_local_telephone_hote')} localRounds={tv.t && <PhoneRounds tv={tv} />} />
      <SoireesList cercle={cercle} notify={showNotification} />
      <MesTournois org={org} />
    </div>
  );
}

/** Les rondes jouées sur ce téléphone : minuteur, ta table en grand, les autres repliées. */
function PhoneRounds({ tv }) {
  const tt = tv.t;
  const myPair = tt.pairs.find(p => p.a === 'me' || p.b === 'me');
  const myIdx = tt.pairs.indexOf(myPair);
  const A = myPair ? tv.playersById.get(myPair.a) : null;
  const B = myPair?.b ? tv.playersById.get(myPair.b) : null;
  const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <Chip c>{tt.name}</Chip>
        <Chip>{t('tournois.suisse_bo3')}</Chip>
      </div>
      <div className="clk">
        <b>{mmss(tt.left)}</b>
        <div>
          <small>{t('cercle.ronde', { r: tt.round + 1, of: tt.rounds })}</small>
        </div>
        <Grow />
        <button type="button" className="a-btn ghost" style={{ padding: '7px 12px' }} aria-label={tt.paused ? t('tournois.reprendre') : t('tournois.pause')} onClick={tv.pause}>{tt.paused ? <Play size={16} /> : <Pause size={16} />}</button>
        {tt.round >= tt.rounds - 1
          ? <button type="button" className="a-btn" style={{ padding: '7px 10px', fontSize: 12 }} disabled={!roundDone(tt)} onClick={tv.finish}>{t('tournois.terminer')}</button>
          : <button type="button" className="a-btn" style={{ padding: '7px 10px', fontSize: 12 }} disabled={!roundDone(tt)} onClick={tv.next}>{t('tournois.ronde')}</button>}
      </div>
      {myPair?.b && (
        <div className="a-card">
          <H>{t('tournois.ta_table')} <span>· {myIdx + 1}</span></H>
          <div className="mytab">
            <div className="p">{A ? <Av p={A} /> : null}{A?.name || '—'}</div>
            <b style={{ textAlign: 'center', font: "italic 700 18px 'Barlow Condensed', sans-serif" }}>VS</b>
            <div className="p">{B ? <Av p={B} /> : null}{B?.name || t('cercle.bye')}</div>
          </div>
          <div className="res4">
            {BO3.map(v => (
              <button key={v} type="button" className={myPair.score === v ? 'on' : undefined} onClick={() => tv.setScore(myIdx, v)}>{v}</button>
            ))}
          </div>
        </div>
      )}
      {tt.pairs.some(p => p !== myPair && p.b) && (
        <details className="ch-lg" open={tt.round >= tt.rounds - 1}>
          <summary>{t('tournois.les_autres_tables')}</summary>
          <Pairs t={tt} playersById={tv.playersById} onScore={tv.setScore} skip={myIdx} />
        </details>
      )}
      <Stand t={tt} compact />
      <button type="button" className="a-btn ghost" onClick={tv.abandon}>{t('tournois.abandonner_le_tournoi')}</button>
    </>
  );
}
