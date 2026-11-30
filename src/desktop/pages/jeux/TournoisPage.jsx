import React, { useState } from 'react';

import { tx } from '../../../lib/i18n.js';

import { Src } from '../../../components/jeux/bits.jsx';
import { useCercle } from '../../../components/jeux/cercleViews.jsx';
import { useTournoi, ClockBar, Pairs, Stand, HostBox, CreateTournoi, MesTournois, Preparer, TourHead } from '../../../components/jeux/tournoiViews.jsx';
import { useSalleApi, SalleLobby, SalleRoom } from '../../../components/jeux/salleViews.jsx';

/**
 * Tournois, PC (PLAN-jeux-pages.md § 5, maquette archive/maquettes/jeux/arene-pages.html#tournois) :
 * onglets Organiser (suisses + minuteur + saisie Bo3 + classement + QR de la
 * salle) / Salle (hébergée par ce PC, rejointe par QR) / Mes tournois /
 * Préparer. Décision retenue : Bo3 ; la salle Wi-Fi est hébergée par le PC
 * d'abord (téléphone hôte : étude ultérieure).
 */
export default function TournoisPage({ org, showNotification }) {
  const [tab, setTab] = useState('org');
  const cercle = useCercle(org, [], null);
  const tv = useTournoi(org, showNotification);
  const salle = useSalleApi(org, showNotification);
  const tabs = [['org', tx('Organiser')], ['salle', tx('Salle')], ['mine', tx('Mes tournois')], ['prep', tx('Préparer')]];

  return (
    <div className="jp jp-tour" data-help="jeux.tournois">
      <TourHead tabs={tabs} value={tab} onChange={setTab} t={tv.t} />
      {tab === 'org' && (
        tv.t ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0, overflow: 'hidden' }}>
              <ClockBar t={tv.t} onNext={tv.next} onPause={tv.pause} onFinish={tv.finish} />
              <Pairs t={tv.t} playersById={tv.playersById} onScore={tv.setScore} />
              <Src>{tx('Chaque joueur peut aussi saisir son résultat depuis son téléphone · l’hôte valide')}</Src>
            </div>
            <div style={{ minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <Stand t={tv.t} />
              <HostBox t={tv.t} />
            </div>
          </>
        ) : (
          <>
            <CreateTournoi players={cercle.players} onCreate={tv.create} />
            <MesTournois org={org} />
          </>
        )
      )}
      {tab === 'salle' && (
        <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0, overflowY: 'auto' }}>
          {salle.room
            ? <SalleRoom room={salle.room} api={salle} />
            : <SalleLobby api={salle} notify={showNotification} canHost={!!(typeof window !== 'undefined' && window.riftboundDesktop)} />}
        </div>
      )}
      {tab === 'mine' && <MesTournois org={org} />}
      {tab === 'prep' && <Preparer org={org} cercle={cercle} />}
    </div>
  );
}
