import React, { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import EmptyState from '../common/EmptyState.jsx';

import { t } from '../../lib/i18n.js';
import { readTournoi } from '../../lib/tournoi.js';
import { loadRoom } from '../../lib/salleClient.js';
import { Av, H } from './bits.jsx';
import { CreateTournoi } from './tournoiViews.jsx';
import { JoinSalle, SalleRoom } from './salleViews.jsx';

/**
 * Parcours d'une soirée, commun au PC et au téléphone : 1 Créer · 2 Joueurs · 3 Rondes.
 * Une seule soirée à la fois, jouée sur un seul appareil (`tv`, useTournoi) ou dans une salle
 * Wi-Fi (`salle`, useSalleApi) : les trois étapes montrent toujours celle qui est en cours.
 */

/** Une soirée ou une salle est-elle en cours sur cet appareil ? (QG : « Ouvrir ma ronde ») */
export const tournoiRunning = () => !!(readTournoi() || loadRoom());

export function useTournoiSteps(tv, salle) {
  const status = salle.room?.salle?.status || null;
  const kind = status ? 'salle' : tv.t ? 'local' : null;
  // l'étape qui correspond à la soirée en cours
  const natural = kind === 'local' || status === 'running' || status === 'done' ? 'rounds' : status === 'lobby' ? 'invite' : 'create';
  const [step, setStep] = useState(natural);
  const seen = useRef(natural);
  useEffect(() => {
    if (seen.current === natural) return;
    seen.current = natural;
    setStep(natural);
  }, [natural]);
  const tabs = [['create', `1 · ${t('tournois.creer')}`], ['invite', `2 · ${t('tournois.joueurs')}`], ['rounds', `3 · ${t('tournois.rondes')}`]];
  return { step, setStep, tabs, kind, status };
}

/** Le contenu de l'étape. `localRounds` : les rondes jouées sur cet appareil (mise en page PC ou téléphone). */
export function TournoiStep({ flow, tv, salle, cercle, org, notify, canHost, hostHint, localRounds }) {
  const { step, setStep, kind, status } = flow;
  const room = kind === 'salle' && <SalleRoom room={salle.room} api={salle} cercle={cercle} notify={notify} decks={org.decks.items} />;
  const name = kind === 'salle' ? salle.room.salle.name : tv.t?.name;
  const none = <EmptyState icon={Trophy} title={t('tournois.cree_d_abord_une_soiree_etape')} actionLabel={t('tournois.creer')} onAction={() => setStep('create')} />;

  if (step === 'create') {
    if (kind) {
      return (
        <div className="a-card tf-form">
          <H>{t('tournois.soiree_en_cours')} <span>{name}</span></H>
          <p className="a-where">{t('tournois.une_seule_soiree_a_la_fois')}</p>
          <div className="tf-actions">
            <button type="button" className="a-btn" onClick={() => setStep(status === 'lobby' ? 'invite' : 'rounds')}>{t('tournois.reprendre_la_soiree')}</button>
            {kind === 'local' && <button type="button" className="a-btn ghost" onClick={tv.abandon}>{t('tournois.abandonner_le_tournoi')}</button>}
          </div>
        </div>
      );
    }
    return (
      <>
        <CreateTournoi players={cercle.players} decks={org.decks.items} busy={salle.busy} hostHint={hostHint}
          onCreate={(n, players, deck) => tv.create(n, players, deck)}
          onHost={canHost ? async (n, deck) => { if (await salle.heberger(n) && deck) salle.setMine({ deckId: deck.id, myLegendId: deck.legendId || null }); } : null} />
        <JoinSalle api={salle} notify={notify} />
      </>
    );
  }
  if (step === 'invite') {
    if (status === 'lobby') return room;
    if (!kind) return none;
    const players = kind === 'salle' ? salle.room.salle.players : tv.t.players;
    return (
      <div className="a-card tf-form">
        <H>{t('cercle.joueurs', { n: players.length })} <span>{name}</span></H>
        <ul className="tf-players">{players.map(p => <li key={p.id} className="on"><span className="tf-who"><Av p={cercle.byId.get(p.id) || p} sm /> <b>{p.name}</b></span></li>)}</ul>
        <p className="a-where">{t('tournois.les_joueurs_sont_fixes')}</p>
        <div><button type="button" className="a-btn" onClick={() => setStep('rounds')}>{t('tournois.suivant_jouer_les_rondes')}</button></div>
      </div>
    );
  }
  if (status === 'lobby') {
    return <EmptyState icon={Trophy} title={t('tournois.la_ronde_1_n_est_pas_lancee')} actionLabel={t('tournois.voir_les_joueurs')} onAction={() => setStep('invite')} />;
  }
  return kind === 'salle' ? room : kind === 'local' ? localRounds : none;
}
