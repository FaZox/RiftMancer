import React, { useEffect, useRef, useState } from 'react';

import { t } from '../../lib/i18n.js';
import { BO3, bo3Result } from '../../lib/swiss.js';
import { mirrorScore, timeLeft } from '../../lib/salleClient.js';
import { H } from './bits.jsx';
import { DuelExpress, useCodex } from './codexViews.jsx';

/**
 * « Ma ronde » et appel arbitre (archive/maquettes/PLAN-ma-ronde.md, maquette A
 * « Le chrono ») : l'écran du joueur d'une salle, les alertes de l'hôte, et les
 * vibrations (nouvelle ronde, 5 dernières minutes).
 */

export const WARN_S = 5 * 60;
export const ROUND_S = 50 * 60;

export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

const vibrate = (pattern) => { try { navigator.vibrate?.(pattern); } catch { /* sans vibreur */ } };

/** Deux notes brèves (alerte de l'hôte). */
function beep() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    for (const [at, freq] of [[0, 880], [0.22, 660]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.18, ctx.currentTime + at);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 0.2);
    }
    setTimeout(() => ctx.close(), 800);
  } catch { /* sans son */ }
}

/**
 * Vibrations de la ronde et alerte des appels (hôte). L'écran reste allumé
 * pendant la ronde quand le navigateur le permet (écran éteint : pas de vibration).
 */
export function useRoundAlerts(salle, isHost) {
  const running = salle?.status === 'running';
  const roundKey = running ? `${salle.code}:${salle.round}` : null;
  const left = running ? timeLeft(salle) : 0;
  const seenRound = useRef(roundKey);
  const warned = useRef(null);
  const seenCalls = useRef(new Set());

  useEffect(() => {
    if (roundKey && seenRound.current !== roundKey) vibrate([200, 100, 200]);
    seenRound.current = roundKey;
  }, [roundKey]);

  const warn = running && left > 0 && left <= WARN_S;
  useEffect(() => {
    if (!warn || warned.current === roundKey) return;
    warned.current = roundKey;
    vibrate([400, 150, 400, 150, 400]);
  }, [warn, roundKey]);

  const calls = running ? salle.calls || [] : [];
  const callKeys = calls.map(c => `${salle.round}:${c.match}:${c.at}`).join('|');
  useEffect(() => {
    if (!isHost || !callKeys) return;
    const fresh = callKeys.split('|').filter(k => !seenCalls.current.has(k));
    fresh.forEach(k => seenCalls.current.add(k));
    if (fresh.length) { beep(); vibrate([300, 100, 300]); }
  }, [isHost, callKeys]);

  useEffect(() => {
    if (!running) return undefined;
    let lock = null;
    let on = true;
    const keep = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const l = await navigator.wakeLock?.request('screen');
        if (on) lock = l; else l?.release();
      } catch { /* refusé : l'écran suit les réglages du téléphone */ }
    };
    keep();
    document.addEventListener('visibilitychange', keep);
    return () => { on = false; document.removeEventListener('visibilitychange', keep); lock?.release().catch(() => {}); };
  }, [running]);
}

/** Bandeaux de l'hôte : un par appel ou contestation. */
export function HostCalls({ salle, nameOf, api }) {
  const calls = salle.calls || [];
  if (salle.status !== 'running' || !calls.length) return null;
  const now = Date.now() + (salle.skew || 0);
  return calls.map(c => {
    const p = salle.pairs[c.match];
    const s = Math.max(0, Math.round((now - c.at) / 1000));
    return (
      <div className="mr-alert" role="alert" key={c.match}>
        <b>{c.reason === 'dispute' ? t('commun.table_resultat_conteste', { n: c.match + 1 }) : t('commun.table_appelle', { n: c.match + 1 })}</b>
        <span>{nameOf(p?.a)} vs {nameOf(p?.b)} · {s < 60 ? t('commun.il_y_a_s', { s }) : t('commun.il_y_a_min', { m: Math.floor(s / 60) })}</span>
        <button type="button" disabled={api.busy} onClick={() => api.finAppel(c.match)}>{t('commun.j_y_vais')}</button>
      </div>
    );
  });
}

function ScoreGrid({ onPick, busy }) {
  return (
    <div className="mr-scores">
      {BO3.map(s => (
        <button key={s} type="button" disabled={busy} className={bo3Result(s) === 'win' ? '' : 'l'} onClick={() => onPick(s)}>
          <b>{s}</b><small>{bo3Result(s) === 'win' ? t('commun.j_ai_gagne') : t('commun.j_ai_perdu')}</small>
        </button>
      ))}
    </div>
  );
}

/** Le résultat de ma table : saisie, attente, confirmation. Scores montrés de mon point de vue. */
function MyResult({ table, oppName, playerId, api }) {
  const [edit, setEdit] = useState(false);
  const { i, pair, iAmA, call } = table;
  const view = (s) => (iAmA ? s : mirrorScore(s));
  const send = (mine) => { setEdit(false); api.resultat(i, view(mine)); };
  const big = (s, note) => <p className="mr-big"><b>{s}</b> <span>{note}</span></p>;

  if (pair.score) {
    const s = view(pair.score);
    return (
      <div className="a-card">
        <H>{t('commun.resultat_confirme')}</H>
        {big(s, bo3Result(s) === 'win' ? t('commun.tu_as_gagne') : t('commun.tu_as_perdu'))}
      </div>
    );
  }
  if (pair.pending && pair.by !== playerId) {
    const theirs = mirrorScore(view(pair.pending));
    return (
      <div className="a-card">
        <H>{t('commun.annonce_un_resultat', { name: oppName })}</H>
        {big(theirs, bo3Result(theirs) === 'win' ? t('commun.pour_tu_as_perdu', { name: oppName }) : t('commun.pour_tu_as_gagne', { name: oppName }))}
        <div className="mr-row">
          <button type="button" className="a-btn" disabled={api.busy} onClick={() => api.confirmer(i, true)}><span className="a-unskew">{t('commun.confirmer')}</span></button>
          <button type="button" className="a-btn ghost" disabled={api.busy} onClick={() => api.confirmer(i, false)}><span className="a-unskew">{t('commun.contester')}</span></button>
        </div>
        <p className="mr-note">{t('commun.contester_efface_la_saisie_et_previent')}</p>
      </div>
    );
  }
  if (pair.pending && !edit) {
    return (
      <div className="a-card">
        <H>{t('commun.resultat_envoye')}</H>
        {big(view(pair.pending), t('commun.pour_toi'))}
        <p className="mr-wait">{t('commun.en_attente_de_la_confirmation_de', { name: oppName })}</p>
        <p className="mr-note">{t('commun.l_hote_peut_aussi_valider_a')}</p>
        <button type="button" className="a-btn ghost mr-small" onClick={() => setEdit(true)}><span className="a-unskew">{t('collection.modifier')}</span></button>
      </div>
    );
  }
  return (
    <div className="a-card">
      <H>{t('commun.resultat_du_match')}</H>
      {call?.reason === 'dispute' && <p className="mr-wait">{t('commun.resultat_conteste_mettez_vous_d_accord')}</p>}
      <ScoreGrid onPick={send} busy={api.busy} />
    </div>
  );
}

/** Consigne et arbitrage express, tant que mon appel est ouvert. */
function Called({ table, mine, oppName, api }) {
  const { catalog, rulings } = useCodex();
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);
  return (
    <>
      <div className="a-card mr-called">
        <span className="a-tag pink"><span className="a-unskew">{t('commun.arbitre_appele')}</span></span>
        <p>{mine
          ? t('commun.table_l_hote_est_prevenu_restez', { n: table.i + 1 })
          : t('commun.a_appele_l_arbitre_restez_assis', { name: oppName })}</p>
        {mine && <button type="button" className="a-btn ghost mr-small" disabled={api.busy} onClick={() => api.finAppel(table.i)}><span className="a-unskew">{t('commun.annuler_l_appel')}</span></button>}
      </div>
      <DuelExpress catalog={catalog} rulings={rulings} a={a} b={b} onA={setA} onB={setB} sub={t('commun.en_attendant')} />
    </>
  );
}

/** L'écran du joueur : table, adversaire, grand chrono, résultat, appel arbitre. */
export function MaRonde({ salle, table, playerId, nameOf, api }) {
  const left = timeLeft(salle);
  const warn = left <= WARN_S;
  const oppName = table.opp ? nameOf(table.opp) : null;
  const called = table.call?.reason === 'call' ? table.call : null;
  const chrono = (
    <div className={`a-card mr-clock${warn ? ' warn' : ''}${called ? ' small' : ''}`}>
      {!called && (
        <div className="mr-who">{oppName
          ? <>{t('nav.table')} <b className="cy">{table.i + 1}</b> · {t('commun.contre')} <b>{oppName}</b></>
          : t('commun.pas_d_adversaire_cette_ronde')}
        </div>
      )}
      <div className="mr-time" role="timer">{mmss(left)}</div>
      {called ? <span className="mr-note">{t('commun.le_chrono_continue')}</span> : (
        <>
          <div className="mr-prog" aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * left) / ROUND_S)}%` }} /></div>
          <div className="mr-note">{left === 0 ? t('commun.temps_ecoule_suivez_les_consignes_de') : warn ? t('commun.moins_de_5_minutes_terminez_la') : t('commun.restantes_sur_50_minutes')}</div>
        </>
      )}
    </div>
  );
  if (!oppName) return <div className="mr">{chrono}</div>;
  return (
    <div className="mr">
      {called
        ? <><Called table={table} mine={called.by === playerId} oppName={oppName} api={api} />{chrono}</>
        : <>{chrono}<MyResult key={`${salle.round}`} table={table} oppName={oppName} playerId={playerId} api={api} /></>}
      {!called && (
        <button type="button" className="a-btn mr-judge" disabled={api.busy || !!table.call} onClick={api.appeler}>
          <span className="a-unskew">{table.call ? t('commun.l_hote_est_prevenu') : t('commun.appel_arbitre')}</span>
        </button>
      )}
    </div>
  );
}
