import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';

import { tx } from '../../lib/i18n.js';
import { BO3 } from '../../lib/swiss.js';
import { useSalle, parseSalleQr } from '../../lib/salleClient.js';
import { Av, Chip, Grow, H, Qr } from './bits.jsx';
import QrScanner from '../settings/QrScanner.jsx';

/**
 * Salle de tournoi hébergée par un PC du Wi-Fi (PLAN § 5, décision « PC
 * d'abord ») : le PC héberge (QR avec adresse LAN + code), les téléphones
 * rejoignent en scannant le QR ou en saisissant le code. Appariements suisses
 * Bo3 calculés par le PC (electron/salle.cjs), état interrogé toutes les 2 s.
 *
 *   - SalleLobby : héberger (PC) / rejoindre (QR ou code manuel) ;
 *   - SalleRoom  : lobby (joueurs, démarrer), rondes (minuteur, tables, saisie
 *     Bo3, classement), clôture (résultats enregistrés dans Matchs).
 */

export function useSalleApi(org, notify) {
  return useSalle(org, notify);
}

const mmss = (s) => `${String(Math.floor(Math.max(0, s) / 60)).padStart(2, '0')}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;

/** Lobby / rejoindre : héberger (PC) ou rejoindre par QR / code. */
/** hostLabel / hostSub : libellés de l'hôte (PC par défaut ; le téléphone passe les siens). */
export function SalleLobby({ api, notify, canHost, hostLabel, hostSub }) {
  const [scan, setScan] = useState(false);
  const [code, setCode] = useState('');
  const [addr, setAddr] = useState('');
  const [name, setName] = useState('');

  if (scan) {
    return (
      <QrScanner
        onResult={(t) => {
          const q = parseSalleQr(t);
          setScan(false);
          if (q) api.rejoindre(q);
          else notify?.(tx('QR invalide : ce n’est pas une salle RiftMancer.'), 'error');
        }}
        onClose={() => setScan(false)}
      />
    );
  }

  return (
    <div className="a-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <H>{tx('SALLE DE TOURNOI')} <span>{hostSub || tx('Wi-Fi local · PC hôte')}</span></H>
      {canHost && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input className="input-field" style={{ maxWidth: 220 }} value={name} onChange={(e) => setName(e.target.value)} placeholder={tx('Nom de la salle…')} aria-label={tx('Nom de la salle')} />
          <button type="button" className="a-btn" disabled={api.busy} onClick={() => api.heberger(name)} data-help="jeux.salle.host">
            <span className="a-unskew">{hostLabel || tx('Héberger une salle sur ce PC')}</span>
          </button>
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="input-field jp-mono" style={{ width: 90, textTransform: 'uppercase' }} maxLength={6} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC23K" aria-label={tx('Code de la salle')} />
        <input className="input-field jp-mono" style={{ width: 190 }} value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="192.168.1.10:47321" aria-label={tx('Adresse du PC hôte')} />
        <button type="button" className="a-btn" disabled={api.busy || code.length !== 6 || !addr.trim()}
          onClick={() => {
            const m = /^([\w.-]+):(\d+)$/.exec(addr.trim());
            if (!m) { notify?.(tx('Adresse invalide : « 192.168.1.10:47321 ».'), 'error'); return; }
            api.rejoindre({ code: code.trim(), host: m[1], port: Number(m[2]) });
          }}>
          <span className="a-unskew">{tx('Rejoindre')}</span>
        </button>
        <button type="button" className="a-btn ghost" disabled={api.busy} onClick={() => setScan(true)} data-help="jeux.salle.scan">
          <span className="a-unskew">{tx('Scanner le QR')}</span>
        </button>
      </div>
      {api.err && <p className="a-where" style={{ color: '#ff8a80' }}>{api.err}</p>}
      <p className="jp-src">{tx('Le PC hôte partage le QR : les appareils du même Wi-Fi rejoignent la salle. Rien ne sort du réseau local.')}</p>
    </div>
  );
}

/** La salle : lobby, rondes en cours, clôture. */
export function SalleRoom({ room, api }) {
  const [qrUrl, setQrUrl] = useState(null);
  const [, setTick] = useState(0);
  const s = room.salle;
  const isHost = !!s && room.playerId === s.hostId;

  useEffect(() => {
    let on = true;
    if (room.qr) QRCode.toDataURL(room.qr, { margin: 1, width: 240, errorCorrectionLevel: 'M' }).then(u => { if (on) setQrUrl(u); }).catch(() => {});
    return () => { on = false; };
  }, [room.qr]);

  useEffect(() => {
    const t = setInterval(() => setTick(x => x + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const playersById = useMemo(() => new Map((s?.players || []).map(p => [p.id, p])), [s]);
  const left = s?.timerEndsAt ? Math.round((s.timerEndsAt - Date.now()) / 1000) : 0;
  const allScored = !!s?.pairs?.every(p => !p.b || p.score);

  if (!s) return null;

  return (
    <>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <Chip c>{s.name}</Chip>
        <Chip>{s.status === 'lobby' ? tx('LOBBY') : s.status === 'running' ? tx('RONDE {r} / {of}', { r: s.round + 1, of: s.rounds }) : tx('TERMINÉ')}</Chip>
        {s.status === 'running' && <Chip p>{mmss(left)}</Chip>}
        <Grow />
        {isHost && room.qr && qrUrl && <Qr dataUrl={qrUrl} sm label={tx('QR de la salle')} />}
        {isHost && s.status === 'lobby' && <Chip>{tx('Code : {code}', { code: s.code })}</Chip>}
        <button type="button" className="a-btn ghost" style={{ padding: '7px 10px', fontSize: 11 }} onClick={api.quitter}>{tx('Quitter')}</button>
      </div>

      {isHost && room.qr && (
        <div className="a-card" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          {qrUrl && <Qr dataUrl={qrUrl} label={tx('QR de la salle')} />}
          <div>
            <H>{tx('PARTAGE CE QR')} <span>· {tx('Code : {code}', { code: s.code })}</span></H>
            <p className="a-where" style={{ margin: '4px 0 0' }}>{tx('Les appareils du même Wi-Fi scannent ce QR (Tournois → Salle) pour rejoindre.')}</p>
          </div>
        </div>
      )}

      <div className="a-card">
        <H>{tx('JOUEURS ({n})', { n: s.players.length })}</H>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {s.players.map(p => <Chip key={p.id}>{p.host ? '★ ' : ''}{p.name}</Chip>)}
        </div>
        {isHost && s.status === 'lobby' && (
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button type="button" className="a-btn" disabled={api.busy || s.players.length < 2} onClick={api.demarrer}>
              <span className="a-unskew">{tx('Démarrer la ronde 1')}</span>
            </button>
            <button type="button" className="a-btn ghost" disabled={api.busy} onClick={api.supprimer}>{tx('Supprimer la salle')}</button>
          </div>
        )}
        {!isHost && s.status === 'lobby' && <p className="a-where" style={{ margin: '10px 0 0' }}>{tx('En attente de l’hôte…')}</p>}
      </div>

      {s.status !== 'lobby' && (
        <>
          <div className="a-card">
            <H>{tx('TABLES')} <span>· {tx('RONDE {r} / {of}', { r: s.round + 1, of: s.rounds })}</span></H>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
              {s.pairs.map((p, i) => {
                const A = playersById.get(p.a);
                const B = p.b ? playersById.get(p.b) : null;
                const mine = p.a === room.playerId || p.b === room.playerId;
                return (
                  <div className="rline" key={i} style={mine ? { background: '#16e0ff11' } : undefined}>
                    <Av p={A} sm />
                    <b>{A?.name || p.a}</b>
                    <span style={{ fontStyle: 'italic', fontWeight: 700, color: '#7f8694' }}>VS</span>
                    {B ? (<><Av p={B} sm /><b>{B.name}</b></>) : <b>{tx('bye')}</b>}
                    <span className="e">
                      {p.score ? <b className="cy">{p.score}</b> : mine ? (
                        <span style={{ display: 'inline-flex', gap: 4 }}>
                          {BO3.map(v => (
                            <button key={v} type="button" className="a-btn ghost" style={{ padding: '3px 7px', fontSize: 11 }} disabled={api.busy} onClick={() => api.resultat(i, v)}>{v}</button>
                          ))}
                        </span>
                      ) : <span style={{ color: '#7f8694', fontSize: 11 }}>{tx('en cours')}</span>}
                    </span>
                  </div>
                );
              })}
            </div>
            {isHost && s.status === 'running' && (
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button type="button" className="a-btn" disabled={api.busy || !allScored} onClick={api.ronde}>
                  <span className="a-unskew">{tx('Ronde suivante')}</span>
                </button>
                <button type="button" className="a-btn ghost" disabled={api.busy} onClick={api.terminer}>{tx('Terminer le tournoi')}</button>
              </div>
            )}
          </div>

          <div className="a-card">
            <H>{tx('CLASSEMENT')}</H>
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 6 }}>
              {(s.standings || []).map((r, i) => (
                <div className="rline" key={r.id}>
                  <span className="jp-mono" style={{ width: 22 }}>{i + 1}</span>
                  <Av p={playersById.get(r.id) || { name: r.name }} sm />
                  <b>{r.name}</b>
                  <span className="jp-src" style={{ marginLeft: 8 }}>{tx('OMW {omw}% · GW {gwp}%', { omw: r.omw, gwp: r.gwp })}</span>
                  <span className="e cy">{r.pts} pts</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {s.status === 'done' && (
        <div className="a-card" style={{ textAlign: 'center' }}>
          <H>{tx('TERMINÉ')}</H>
          <p className="a-where" style={{ margin: '6px 0 0' }}>{tx('{n} matchs joués — tes résultats sont enregistrés dans Matchs.', { n: (s.results || []).length })}</p>
        </div>
      )}
    </>
  );
}
