import React from 'react';

import { t } from '../../../lib/i18n.js';

import { useCercle } from '../../../components/jeux/cercleViews.jsx';
import { useTournoi, ClockBar, Pairs, Stand, MesTournois, TourHead } from '../../../components/jeux/tournoiViews.jsx';
import { useSalleApi } from '../../../components/jeux/salleViews.jsx';
import { TournoiStep, useTournoiSteps } from '../../../components/jeux/tournoiFlow.jsx';
import { SoireesList } from '../../../components/jeux/chroniqueViews.jsx';

/**
 * Tournois, PC : parcours 1 Créer · 2 Joueurs · 3 Rondes (tournoiFlow.jsx), le même
 * pour une soirée sur ce PC et pour une salle où chacun a son téléphone. L'historique
 * est une colonne à droite. Mêmes écrans en « Entre amis » et en « Compétition ».
 */
export default function TournoisPage({ org, showNotification }) {
  const cercle = useCercle(org, [], null);
  const tv = useTournoi(org, showNotification);
  const salle = useSalleApi(org, showNotification);
  const flow = useTournoiSteps(tv, salle);
  const cur = ['create', 'invite', 'rounds'].indexOf(flow.step) + 1;
  const col = { display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0, overflowY: 'auto' };

  return (
    <div className="jp jp-tour rt-tour" data-step={cur}>
      <TourHead tabs={flow.tabs} value={flow.step} onChange={flow.setStep} t={flow.kind === 'salle' ? salle.room.salle : tv.t} />
      <div className="rt-main" style={col}>
        <TournoiStep flow={flow} tv={tv} salle={salle} cercle={cercle} org={org} notify={showNotification}
          canHost={!!(typeof window !== 'undefined' && window.riftboundDesktop)}
          localRounds={tv.t && (
            <>
              <ClockBar t={tv.t} onNext={tv.next} onPause={tv.pause} onFinish={tv.finish} />
              <Pairs t={tv.t} playersById={tv.playersById} onScore={tv.setScore} />
              <Stand t={tv.t} />
              <div><button type="button" className="a-btn ghost" onClick={tv.abandon}>{t('tournois.abandonner_le_tournoi')}</button></div>
            </>
          )} />
      </div>
      <aside className="rt-hist" style={col} aria-label={t('tournois.mes_tournois_2')}>
        <SoireesList cercle={cercle} notify={showNotification} max={30} showEmpty />
        <MesTournois org={org} />
      </aside>
    </div>
  );
}
