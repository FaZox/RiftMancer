import React from 'react';

import { tx } from '../../lib/i18n.js';

import { BO3 } from '../../lib/swiss.js';
import { Av, Chip, Grow, H } from './bits.jsx';
import { useCercle } from './cercleViews.jsx';
import { useTournoi, Stand, CreateTournoi, MesTournois } from './tournoiViews.jsx';
import { useSalleApi, SalleLobby, SalleRoom } from './salleViews.jsx';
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
        notify?.(tx('Serveur du téléphone impossible : {m}', { m: String(e?.message || e) }), 'error');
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
  const salle = useSalleApi(org, showNotification);
  const phone = phoneSalleApi(salle, showNotification);
  const t = tv.t;

  if (!t) {
    return (
      <div className="jp cols">
        <CreateTournoi players={cercle.players} onCreate={tv.create} />
        {salle.room
          ? <SalleRoom room={salle.room} api={phone} />
          : <SalleLobby api={phone} notify={showNotification} canHost hostLabel={tx('Héberger une salle sur ce téléphone')} hostSub={tx('Wi-Fi local · téléphone hôte')} />}
        <MesTournois org={org} />
      </div>
    );
  }

  const myPair = t.pairs.find(p => p.a === 'me' || p.b === 'me');
  const myIdx = t.pairs.indexOf(myPair);
  const A = myPair ? tv.playersById.get(myPair.a) : null;
  const B = myPair?.b ? tv.playersById.get(myPair.b) : null;
  const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="jp cols">
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <Chip c>{t.name}</Chip>
        <Chip>{tx('Suisse · Bo3')}</Chip>
      </div>
      <div className="clk">
        <b>{mmss(t.left)}</b>
        <div>
          <small>{tx('RONDE {r} / {of}', { r: t.round + 1, of: t.rounds })}</small>
          <div style={{ fontSize: 11, color: '#9aa1ad' }}>{tx('hébergé sur cet appareil')}</div>
        </div>
        <Grow />
        <button type="button" className="a-btn ghost" style={{ padding: '7px 10px', fontSize: 11 }} onClick={tv.pause}>{t.paused ? '▶' : '⏸'}</button>
        <button type="button" className="a-btn" style={{ padding: '7px 10px', fontSize: 11 }} onClick={tv.next}>{tx('RONDE ▶')}</button>
      </div>
      {myPair && (
        <div className="a-card">
          <H>{tx('TA TABLE')} <span>· T{t.round + 1}</span></H>
          <div className="mytab">
            <div className="p">{A ? <Av p={A} /> : null}{A?.name || '—'}</div>
            <b style={{ textAlign: 'center', font: "italic 700 18px 'Barlow Condensed', Bahnschrift, sans-serif" }}>VS</b>
            <div className="p">{B ? <Av p={B} /> : null}{B?.name || tx('bye')}</div>
          </div>
          <div className="res4">
            {BO3.map(v => (
              <button key={v} type="button" className={myPair.score === v ? 'on' : undefined} onClick={() => tv.setScore(myIdx, v)}>{v}</button>
            ))}
          </div>
        </div>
      )}
      <Stand t={t} compact />
    </div>
  );
}
