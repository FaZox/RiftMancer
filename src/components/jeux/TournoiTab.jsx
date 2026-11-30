import React from 'react';

import { tx } from '../../lib/i18n.js';

import { BO3 } from '../../lib/swiss.js';
import { Av, Chip, Grow, H } from './bits.jsx';
import { useCercle } from './cercleViews.jsx';
import { useTournoi, Stand, CreateTournoi, MesTournois } from './tournoiViews.jsx';
import { useSalleApi, SalleLobby, SalleRoom } from './salleViews.jsx';
import { startPhoneHost, stopPhoneHost, setPhoneSalle } from '../../lib/salleHostBridge.js';
import { createSalle } from '../../lib/salleHost.js';

/** PROTOTYPE (ETUDE-hebergement-telephone.md § 7) : héberger une salle sur ce téléphone, pour test sur appareil. */
function PhoneHostProto({ notify }) {
  const [info, setInfo] = React.useState(null);
  const start = async () => {
    try {
      const r = await startPhoneHost({ port: 47322 });
      const salle = createSalle({ hostId: `proto-hote-${Date.now()}`, hostName: 'Téléphone', name: 'Test téléphone' });
      setPhoneSalle(salle);
      setInfo({ host: r.host, port: r.port, code: salle.code });
    } catch (e) {
      notify?.(String(e?.message || e));
    }
  };
  const stop = async () => {
    await stopPhoneHost();
    setPhoneSalle(null);
    setInfo(null);
  };
  return (
    <div className="a-card">
      <H>{tx('HÉBERGER · PROTOTYPE')}</H>
      {info ? (
        <>
          <div style={{ fontSize: 12 }}>{tx('Adresse')} : <b>{info.host || '—'}:{info.port}</b></div>
          <div style={{ fontSize: 12 }}>{tx('Code')} : <b>{info.code}</b></div>
          <button type="button" className="a-btn ghost" style={{ padding: '7px 10px', fontSize: 11, marginTop: 6 }} onClick={stop}>{tx('Arrêter')}</button>
        </>
      ) : (
        <button type="button" className="a-btn" style={{ padding: '7px 10px', fontSize: 11 }} onClick={start}>{tx('Démarrer le serveur')}</button>
      )}
    </div>
  );
}

/**
 * Tournoi, téléphone (PLAN-jeux-pages.md § 5, maquette arene-mobile.html
 * « Tournoi en cours ») : la soirée en cours en colonne — minuteur, ta table
 * avec saisie Bo3, classement. Sans soirée locale : rejoindre une salle hébergée
 * par un PC du Wi-Fi (QR), la salle PC étant prioritaire (décision « PC d'abord »).
 */
export default function TournoiTab({ org, showNotification }) {
  const cercle = useCercle(org, [], null);
  const tv = useTournoi(org, showNotification);
  const salle = useSalleApi(org, showNotification);
  const t = tv.t;

  if (!t) {
    return (
      <div className="jp cols">
        <CreateTournoi players={cercle.players} onCreate={tv.create} />
        <PhoneHostProto notify={showNotification} />
        {salle.room
          ? <SalleRoom room={salle.room} api={salle} />
          : <SalleLobby api={salle} notify={showNotification} canHost={false} />}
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
