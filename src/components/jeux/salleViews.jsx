import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';

import { t } from '../../lib/i18n.js';
import { useSalle, parseSalleQr, myTable, timeLeft } from '../../lib/salleClient.js';
import { Av, Chip, Grow, H, Qr } from './bits.jsx';
import { SoireeChronicleButton } from './chroniqueViews.jsx';
import QrScanner from '../settings/QrScanner.jsx';
import { useDialog } from '../common/Dialog.jsx';
import { LegendSelect, useLegends } from '../matches/MatchesView.jsx';
import { HostCalls, MaRonde, mmss, useRoundAlerts } from './maRonde.jsx';

/**
 * Salle de tournoi hébergée par un PC du Wi-Fi (PLAN § 5, décision « PC
 * d'abord ») : le PC héberge (QR avec adresse LAN + code), les téléphones
 * rejoignent en scannant le QR ou en saisissant le code. Appariements suisses
 * Bo3 calculés par le PC (electron/salle.cjs), état interrogé toutes les 2 s.
 *
 *   - JoinSalle  : rejoindre (QR ou code manuel) ; héberger : CreateTournoi, « Chacun son téléphone » ;
 *   - SalleRoom  : lobby (joueurs, démarrer), rondes (« Ma ronde » et appel
 *     arbitre de maRonde.jsx, tables, classement), clôture (résultats
 *     enregistrés dans Matchs).
 */

export function useSalleApi(org, notify) {
  return useSalle(org, notify);
}

/** Rejoindre la salle d'un ami : QR, ou code et adresse affichés sur l'appareil hôte. */
export function JoinSalle({ api, notify }) {
  const [scan, setScan] = useState(false);
  const [code, setCode] = useState('');
  const [addr, setAddr] = useState('');

  if (scan) {
    return (
      <QrScanner
        onResult={(tt) => {
          const q = parseSalleQr(tt);
          setScan(false);
          if (q) api.rejoindre(q);
          else notify?.(t('cercle.qr_invalide_ce_n_est_pas'), 'error');
        }}
        onClose={() => setScan(false)}
      />
    );
  }

  return (
    <div className="a-card tf-form">
      <H>{t('tournois.rejoindre_une_soiree')} <span>{t('tournois.wi_fi_local')}</span></H>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="input-field jp-mono" style={{ width: 110, textTransform: 'uppercase' }} maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC23K" aria-label={t('cercle.code_de_la_salle')} />
        <input className="input-field jp-mono" style={{ width: 190 }} value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="192.168.1.10:47321" aria-label={t('cercle.adresse_du_pc_hote')} />
        <button type="button" className="a-btn" disabled={api.busy || code.length !== 6 || !addr.trim()}
          onClick={() => {
            const m = /^([\w.-]+):(\d+)$/.exec(addr.trim());
            if (!m) { notify?.(t('cercle.adresse_invalide_192_168_1_10'), 'error'); return; }
            api.rejoindre({ code: code.trim(), host: m[1], port: Number(m[2]) });
          }}>
          <span className="a-unskew">{t('cercle.rejoindre')}</span>
        </button>
        <button type="button" className="a-btn ghost" disabled={api.busy} onClick={() => setScan(true)}>
          <span className="a-unskew">{t('cercle.scanner_le_qr')}</span>
        </button>
      </div>
      {api.err && <p className="a-where" style={{ color: '#ff8a80' }}>{api.err}</p>}
      <p className="a-where">{t('cercle.le_pc_hote_partage_le_qr')}</p>
    </div>
  );
}

/** La salle : lobby, rondes en cours, clôture. */
export function SalleRoom({ room, api, cercle, notify, decks = [] }) {
  const { ask } = useDialog();
  const [qrUrl, setQrUrl] = useState(null);
  const [, setTick] = useState(0);
  const s = room.salle;
  const isHost = !!s && room.playerId === s.hostId;
  const legends = useLegends();
  const address = useMemo(() => { const q = room.qr ? parseSalleQr(room.qr) : null; return q ? `${q.host}:${q.port}` : null; }, [room.qr]);

  useEffect(() => {
    let on = true;
    if (room.qr) QRCode.toDataURL(room.qr, { margin: 1, width: 240, errorCorrectionLevel: 'M' }).then(u => { if (on) setQrUrl(u); }).catch(() => {});
    return () => { on = false; };
  }, [room.qr]);

  useEffect(() => {
    const tt = setInterval(() => setTick(x => x + 1), 1000);
    return () => clearInterval(tt);
  }, []);

  const playersById = useMemo(() => new Map((s?.players || []).map(p => [p.id, p])), [s]);
  const allScored = !!s?.pairs?.every(p => !p.b || p.score);
  useRoundAlerts(s, isHost);

  if (!s) return null;

  const running = s.status === 'running';
  const nameOf = (id) => playersById.get(id)?.name || id;
  const table = myTable(s, room.playerId);
  const last = s.round >= s.rounds - 1;
  const finish = async () => {
    if ((!last || !allScored) && !(await ask({ title: t('cercle.terminer_avant_la_fin'), message: t('cercle.terminer_avant_la_fin_aide', { r: s.round + 1, of: s.rounds }), confirmLabel: t('cercle.terminer_le_tournoi'), destructive: true }))) return;
    api.terminer();
  };
  const leave = async () => {
    if (running && !(await ask({ title: t('cercle.quitter_la_salle'), message: t('cercle.quitter_la_salle_aide'), confirmLabel: t('cercle.quitter'), destructive: true }))) return;
    api.quitter();
  };
  // Mon deck et la Légende d'en face : ajoutés à mes matchs à la clôture, pour les statistiques
  const mineInfo = room.mine || {};
  const myDecks = decks.filter(d => !d.deleted);
  const myInfo = (
    <div className="a-card tf-form">
      <H>{t('cercle.pour_mes_statistiques')} <span>{t('cercle.facultatif')}</span></H>
      <div className="tf-row">
        <label className="tf-field"><span>{t('matchs.mon_deck')}</span>
          <select className="input-field" value={mineInfo.deckId || ''} onChange={(e) => { const d = myDecks.find(x => x.id === e.target.value); api.setMine({ deckId: d?.id || null, myLegendId: d?.legendId || null }); }}>
            <option value="">{t('matchs.sans_deck')}</option>
            {myDecks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        {table?.opp && <label className="tf-field"><span>{t('tournois.legende_de', { name: nameOf(table.opp) })}</span>
          <LegendSelect legends={legends} value={mineInfo.oppLegends?.[table.opp] || null} onChange={(id) => api.setMine({ oppLegends: { ...mineInfo.oppLegends, [table.opp]: id } })} />
        </label>}
      </div>
    </div>
  );
  const mine = table && <MaRonde salle={s} table={table} playerId={room.playerId} nameOf={nameOf} api={api} />;

  return (
    <>
      {isHost && <HostCalls salle={s} nameOf={nameOf} api={api} />}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <Chip c>{s.name}</Chip>
        <Chip>{s.status === 'lobby' ? t('cercle.lobby') : s.status === 'running' ? t('cercle.ronde', { r: s.round + 1, of: s.rounds }) : t('cercle.termine')}</Chip>
        {running && isHost && <b className={`mr-hosttime${timeLeft(s) <= 300 ? ' warn' : ''}`} role="timer">{mmss(timeLeft(s))}</b>}
        <Grow />
        <button type="button" className="a-btn ghost" style={{ padding: '7px 10px', fontSize: 12 }} onClick={leave}>{t('cercle.quitter')}</button>
      </div>

      {isHost && room.qr && s.status === 'lobby' && (
        <div className="a-card" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          {qrUrl && <Qr dataUrl={qrUrl} label={t('cercle.qr_de_la_salle')} />}
          <div>
            <H>{t('cercle.partage_ce_qr')} <span>· {t('cercle.code', { code: s.code })}</span></H>
            <p className="a-where" style={{ margin: '4px 0 0' }}>{t('cercle.les_appareils_du_meme_wi_fi')}</p>
            {address && <p className="a-where" style={{ margin: '4px 0 0' }}>{t('cercle.sans_qr_code_et_adresse')} <b className="jp-mono cy">{s.code}</b> · <b className="jp-mono cy">{address}</b></p>}
          </div>
        </div>
      )}

      {s.status !== 'done' && myInfo}

      {!isHost && mine}

      {s.status === 'lobby' && (
      <div className="a-card">
        <H>{t('cercle.joueurs', { n: s.players.length })}</H>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {s.players.map(p => <Chip key={p.id}>{p.host ? '★ ' : ''}{p.name}</Chip>)}
        </div>
        {isHost && s.status === 'lobby' && (
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button type="button" className="a-btn" disabled={api.busy || s.players.length < 2} onClick={api.demarrer}>
              <span className="a-unskew">{t('cercle.demarrer_la_ronde_1')}</span>
            </button>
            <button type="button" className="a-btn ghost" disabled={api.busy} onClick={async () => {
              if (await ask({ title: t('cercle.supprimer_la_salle'), message: t('cercle.les_joueurs_inscrits_seront_deconnectes'), confirmLabel: t('collection.supprimer'), destructive: true })) api.supprimer();
            }}>{t('cercle.supprimer_la_salle')}</button>
          </div>
        )}
        {!isHost && s.status === 'lobby' && <p className="a-where" style={{ margin: '10px 0 0' }}>{t('cercle.en_attente_de_l_hote')}</p>}
      </div>
      )}

      {s.status !== 'lobby' && (
        <>
          <div className="a-card">
            <H>{t('cercle.tables')} <span>· {t('cercle.ronde', { r: s.round + 1, of: s.rounds })}</span></H>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
              {s.pairs.map((p, i) => {
                const A = playersById.get(p.a);
                const B = p.b ? playersById.get(p.b) : null;
                const isMine = p.a === room.playerId || p.b === room.playerId;
                const call = running ? (s.calls || []).find(c => c.match === i) : null;
                return (
                  <div className={`rline${isMine ? ' me' : ''}${call ? ' mr-call' : ''}`} key={i}>
                    <span className="jp-mono" style={{ width: 16 }}>{i + 1}</span>
                    <Av p={A} sm />
                    <b>{A?.name || p.a}</b>
                    <span style={{ fontStyle: 'italic', fontWeight: 700, color: '#7f8694' }}>VS</span>
                    {B ? (<><Av p={B} sm /><b>{B.name}</b></>) : <b>{t('cercle.bye')}</b>}
                    <span className="e">
                      {call?.reason === 'call' && <em className="pk">{t('cercle.appelle_l_arbitre')}</em>}
                      {call?.reason === 'dispute' && <em className="pk">{t('cercle.conteste')}</em>}
                      {p.score ? <b className="cy">{p.score}</b> : p.pending ? (
                        <>
                          <b className="mr-wait">{p.pending}</b>
                          <span className="mr-note">{t('cercle.a_confirmer')}</span>
                          {isHost && <button type="button" className="a-btn ghost mr-small" disabled={api.busy} onClick={() => api.confirmer(i, true)}><span className="a-unskew">{t('cercle.valider')}</span></button>}
                        </>
                      ) : !call && B ? <span className="mr-note">{t('cercle.en_cours')}</span> : null}
                    </span>
                  </div>
                );
              })}
            </div>
            {isHost && s.status === 'running' && (
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                {!last && <button type="button" className="a-btn" disabled={api.busy || !allScored} title={allScored ? undefined : t('tournois.saisis_tous_les_scores')} onClick={api.ronde}>
                  <span className="a-unskew">{t('cercle.ronde_suivante')}</span>
                </button>}
                <button type="button" className={`a-btn${last && allScored ? '' : ' ghost'}`} disabled={api.busy} onClick={finish}>{t('cercle.terminer_le_tournoi')}</button>
              </div>
            )}
          </div>

          {isHost && mine}

          <div className="a-card">
            <H>{t('meta.classement')}</H>
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 6 }}>
              {(s.standings || []).map((r, i) => (
                <div className="rline" key={r.id}>
                  <span className="jp-mono" style={{ width: 22 }}>{i + 1}</span>
                  <Av p={playersById.get(r.id) || { name: r.name }} sm />
                  <b>{r.name}</b>
                  <span className="jp-src" style={{ marginLeft: 8 }}>{t('cercle.omw_gw', { omw: r.omw, gwp: r.gwp })}</span>
                  <span className="e cy">{r.pts} pts</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {s.status === 'done' && (
        <div className="a-card" style={{ textAlign: 'center' }}>
          <H>{t('cercle.termine')}</H>
          <p className="a-where" style={{ margin: '6px 0 0' }}>{(s.results || []).length ? t('cercle.matchs_joues_tes_resultats_sont', { n: s.results.length }) : t('cercle.aucun_resultat_saisi')}</p>
          {cercle && (s.results || []).length > 0 && <SoireeChronicleButton cercle={cercle} id={`salle:${s.code}`} notify={notify} />}
        </div>
      )}
    </>
  );
}
