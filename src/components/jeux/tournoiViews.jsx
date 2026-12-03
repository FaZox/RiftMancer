import React, { useEffect, useMemo, useState } from 'react';

import QRCode from 'qrcode';

import { readTournoi, writeTournoi, newTournoi, standingsOf, nextRound, addScore, matchRecordOf, roomQrPayload, proposeRounds } from '../../lib/tournoi.js';
import { BO3, formatLabel } from '../../lib/swiss.js';
import { computeStats } from '../../lib/matchStats.js';
import { readNextEvent } from '../../lib/arena.js';
import { validateDeck } from '../../lib/deckRules.js';
import { deckOfTheMoment } from '../../lib/arena.js';
import { h2h } from '../../lib/elo.js';
import { ME_ID } from '../../lib/cercle.js';
import { tx, locale } from '../../lib/i18n.js';
import { Av, Chip, Grow, H, Head, Qr, Tabs } from './bits.jsx';

/**
 * Vues Tournois (PLAN-jeux-pages.md § 5, maquette arene-pages.html#tournois /
 * arene-mobile.html « Tournoi en cours ») : organiser (appariements suisses,
 * minuteur, saisie Bo3), classement, hébergement local (QR), mes tournois,
 * préparation. Partagées PC (TournoisPage) et téléphone (TournoiTab).
 */

/** Soirée en cours + minuteur local (1 s) + actions. */
export function useTournoi(org, notify) {
  const [t, setT] = useState(() => readTournoi());
  useEffect(() => { writeTournoi(t); }, [t]);
  useEffect(() => {
    const iv = setInterval(() => setT(cur => (cur && !cur.paused && cur.left > 0 ? { ...cur, left: cur.left - 1 } : cur)), 1000);
    return () => clearInterval(iv);
  }, []);
  const playersById = useMemo(() => new Map((t?.players || []).map(p => [p.id, p])), [t]);

  const create = (name, players) => {
    const nt = newTournoi({ name, players });
    setT(nt);
    notify?.(tx('Soirée « {name} » créée : ronde 1 tirée, {n} joueurs.', { name: nt.name, n: players.length }), 'success');
    return nt;
  };
  const setScore = (i, score) => {
    setT(cur => {
      if (!cur) return cur;
      const nt = addScore(cur, i, score);
      const rec = matchRecordOf(nt, i, ME_ID);
      if (rec && !cur.pairs[i]?.saved) {
        org.matches.save(rec);
        notify?.(tx('Résultat {score} enregistré dans Matchs.', { score }), 'success');
        nt.pairs[i] = { ...nt.pairs[i], saved: true };
      }
      return nt;
    });
  };
  const next = () => setT(cur => (cur ? nextRound(cur) : cur));
  const pause = () => setT(cur => (cur ? { ...cur, paused: !cur.paused } : cur));
  const finish = () => { setT(null); notify?.(tx('Soirée terminée : les résultats sont dans Matchs.'), 'success'); };
  return { t, playersById, create, setScore, next, pause, finish };
}

const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** Bloc minuteur + actions (maquette .clockb). */
export function ClockBar({ t, onNext, onPause, onFinish }) {
  const last = t.round >= t.rounds - 1;
  const allDone = t.pairs.every(p => p.score);
  return (
    <div className="clockb">
      <div className="tm">{mmss(t.left)}<small>{tx('RONDE {r} / {of} · TEMPS RESTANT', { r: t.round + 1, of: t.rounds })}</small></div>
      <Grow />
      <button type="button" className="a-btn ghost" style={{ padding: '9px 14px', fontSize: 12 }} onClick={onPause}>{t.paused ? '▶ ' : '⏸ '}{tx('PAUSE')}</button>
      {last && allDone
        ? <button type="button" className="a-btn" style={{ padding: '9px 14px', fontSize: 12 }} onClick={onFinish}>{tx('TERMINER ▶')}</button>
        : <button type="button" className="a-btn" style={{ padding: '9px 14px', fontSize: 12 }} onClick={onNext}>{tx('RONDE SUIVANTE ▶')}</button>}
    </div>
  );
}

/** Appariements de la ronde en cours, saisie Bo3 (maquette .pairs/.pair). */
export function Pairs({ t, playersById, onScore, meId = ME_ID }) {
  return (
    <div className="pairs">
      {t.pairs.map((p, i) => {
        const A = playersById.get(p.a);
        const B = p.b ? playersById.get(p.b) : null;
        return (
          <div className="pair" key={i}>
            <div className="tb">T{t.round + 1}</div>
            <div className="pl">{A ? <Av p={A} sm /> : null}<div>{A?.name || p.a}{p.b == null ? <small>{tx('bye')}</small> : null}</div></div>
            <div className="res">
              {p.score
                ? <span className="done">{p.score}</span>
                : BO3.map(v => <button key={v} type="button" className={p.score === v ? 'on' : undefined} onClick={() => onScore(i, v)}>{v}</button>)}
            </div>
            <div className="pl r">{B ? <Av p={B} sm /> : null}<div>{B?.name || '—'}</div></div>
          </div>
        );
      })}
    </div>
  );
}

/** Classement (maquette .stand). */
export function Stand({ t, meId = ME_ID, compact = false }) {
  const rows = standingsOf(t);
  return (
    <div className="stand">
      <H>{tx('CLASSEMENT')} <span>{tx('points · bilan · OMW%')}</span></H>
      <div className="r h"><span>#</span><span /><span>{tx('JOUEUR')}</span><span>PTS</span><span className={compact ? 'hide-m' : undefined}>V-D</span><span className={compact ? 'hide-m' : undefined}>OMW</span></div>
      {rows.map((x, k) => {
        const p = t.players.find(pl => pl.id === x.id);
        return (
          <div className={`r${x.id === meId ? ' me' : ''}`} key={x.id}>
            <b>{k + 1}</b>
            <Av p={p} sm />
            <span>{x.name}</span>
            <b>{x.pts}</b>
            <span className={`jp-mono${compact ? ' hide-m' : ''}`} style={{ color: '#7f8694' }}>{x.w}-{x.l}</span>
            <span className={`jp-mono${compact ? ' hide-m' : ''}`} style={{ color: '#7f8694' }}>{x.omw}%</span>
          </div>
        );
      })}
    </div>
  );
}

/** Bloc « hébergé sur cet appareil » + QR (maquette .host). */
export function HostBox({ t }) {
  const [qr, setQr] = useState(null);
  useEffect(() => {
    let alive = true;
    const host = typeof location !== 'undefined' ? location.hostname : '';
    QRCode.toDataURL(roomQrPayload(t, host), { margin: 1, width: 200, errorCorrectionLevel: 'M' })
      .then((u) => { if (alive) setQr(u); }).catch(() => { if (alive) setQr(null); });
    return () => { alive = false; };
  }, [t]);
  return (
    <div className="host">
      <Qr dataUrl={qr} label={tx('QR code de la salle')} />
      <div>
        <H>{tx('HÉBERGÉ SUR CET APPAREIL')} <span>· {tx('PC ou téléphone')}</span></H>
        <div style={{ fontSize: 12.5, color: '#9aa1ad', marginTop: 4 }}>
          {tx('Wi-Fi local ·')} <b className="cy">{tx('{n} joueurs inscrits', { n: t.players.length })}</b>. {tx('Les amis scannent le QR avec RiftMancer : appariements, minuteur et résultats, sans serveur ni compte.')}
        </div>
      </div>
    </div>
  );
}

/** Formulaire de création d'une soirée (joueurs du Cercle, rondes proposées). */
export function CreateTournoi({ players, onCreate }) {
  const ev = readNextEvent();
  const [name, setName] = useState(ev?.name || tx('Soirée du Cercle'));
  const [sel, setSel] = useState(() => new Set(players.map(p => p.id)));
  const chosen = players.filter(p => sel.has(p.id));
  const rounds = proposeRounds(chosen.length);
  return (
    <div className="a-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <H>{tx('NOUVELLE SOIRÉE')} <span>{formatLabel(rounds)}</span></H>
      <label style={{ display: 'grid', gap: 4, fontSize: 13, color: '#7f8694' }}>
        {tx('Nom')}
        <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {players.map(p => (
          <button key={p.id} type="button" className={`a-btn${sel.has(p.id) ? '' : ' ghost'}`} style={{ padding: '7px 12px', fontSize: 12 }} aria-pressed={sel.has(p.id)}
            onClick={() => setSel(s => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })}>
            {p.name}
          </button>
        ))}
      </div>
      <div>
        <button type="button" className="a-btn" disabled={chosen.length < 2} onClick={() => onCreate(name.trim() || tx('Soirée'), chosen)}>
          {tx('CRÉER · {n} JOUEURS · {r} RONDES · BO3', { n: chosen.length, r: rounds })}
        </button>
      </div>
    </div>
  );
}

/** « Mes tournois » : historique depuis les matchs enregistrés (eventName). */
export function MesTournois({ org }) {
  const stats = useMemo(() => computeStats(org.matches.items), [org.matches.items]);
  if (!stats.events.length) {
    return <div className="stand"><H>{tx('MES TOURNOIS')} <span>{tx('historique')}</span></H><p className="a-where">{tx('Aucun tournoi enregistré pour l’instant : les résultats des soirées y apparaissent.')}</p></div>;
  }
  return (
    <div className="stand" style={{ gridColumn: '1 / -1' }}>
      <H>{tx('MES TOURNOIS')} <span>{tx('historique et notes')}</span></H>
      {stats.events.map(ev => (
        <div className="r" key={ev.key}>
          <b className="jp-mono">{ev.matches.length}</b>
          <span />
          <span>{ev.name} <small style={{ color: '#7f8694' }}>· {new Date(ev.date).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })} · {ev.w}-{ev.l}{ev.d ? `-${ev.d}` : ''}</small></span>
          <b>{ev.w}-{ev.l}</b>
          <span className="jp-mono" style={{ color: '#7f8694' }}>{ev.n} {tx('matchs')}</span>
          <span />
        </div>
      ))}
    </div>
  );
}

/** « Préparer » : checklist + adversaires probables du Cercle (maquette onglet prep). */
export function Preparer({ org, cercle }) {
  const deck = useMemo(() => deckOfTheMoment(org.decks.items, org.matches.items), [org.decks.items, org.matches.items]);
  const legal = deck ? validateDeck(deck).ok : false;
  const adv = useMemo(() => {
    const n = new Map();
    for (const m of cercle.all) if (m.me === ME_ID && m.opp) n.set(m.opp, (n.get(m.opp) || 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id]) => cercle.byId.get(id)).filter(Boolean);
  }, [cercle]);
  const checks = [
    deck ? tx('Deck « {name} » enregistré et légal', { name: deck.name }) : tx('Créer un deck d’abord'),
    legal,
    tx('Feuille de deck PDF imprimée'), false,
    tx('Sleeves (60 + 10)'), false,
    tx('Dés et compteurs'), false,
  ];
  return (
    <>
      <div className="stand">
        <H>{tx('CHECKLIST')}</H>
        {checks.map(([label, ok], i) => (
          <div className="r" key={i}><b className={ok ? 'cy' : ''}>{ok ? '✓' : '○'}</b><span /><span>{label}</span><span /><span /><span /></div>
        ))}
      </div>
      <div className="stand">
        <H>{tx('TES ADVERSAIRES PROBABLES')}</H>
        {adv.length === 0 && <p className="a-where">{tx('Joue contre des amis nommés pour voir tes bilans directs ici.')}</p>}
        {adv.map(p => {
          const r = h2h(cercle.all, ME_ID, p.id);
          return (
            <div className="r" key={p.id}>
              <Av p={p} sm /><span />
              <span>{p.name}</span>
              <b className={r && r[0] >= r[1] ? 'cy' : 'pk'}>{r ? (r[0] >= r[1] ? '+' : '−') : ''}</b>
              <span className="jp-mono">{r ? r.join('-') : '—'}</span>
              <span />
            </div>
          );
        })}
      </div>
    </>
  );
}

/** En-tête commun des pages tournoi (maquette .head : onglets + nom + format). */
export function TourHead({ tabs, value, onChange, t }) {
  return (
    <Head>
      <Tabs tabs={tabs} value={value} onChange={onChange} ariaLabel={tx('Tournois')} />
      <Grow />
      {t && <Chip c>{t.name}</Chip>}
      <Chip>{formatLabel(t?.rounds || 3)}</Chip>
    </Head>
  );
}
