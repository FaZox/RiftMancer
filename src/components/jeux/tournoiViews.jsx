import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';

import { readTournoi, writeTournoi, newTournoi, standingsOf, nextRound, scoreTable, tick, togglePause, isLastRound, roundDone, proposeRounds } from '../../lib/tournoi.js';
import { useDialog } from '../common/Dialog.jsx';
import { BO3, formatLabel } from '../../lib/swiss.js';
import { computeStats } from '../../lib/matchStats.js';
import { readNextEvent } from '../../lib/arena.js';
import { ME_ID } from '../../lib/cercle.js';
import { saveSoiree, soireeFromTournoi } from '../../lib/soirees.js';
import { t, locale } from '../../lib/i18n.js';
import { readPlayStyle } from '../../lib/playStyle.js';
import { LegendSelect, useLegends } from '../matches/MatchesView.jsx';
import { Av, Chip, Grow, H, Head, Tabs } from './bits.jsx';

/**
 * Vues Tournois (PLAN-jeux-pages.md § 5, maquette arene-pages.html#tournois /
 * arene-mobile.html « Tournoi en cours ») : organiser (appariements suisses,
 * minuteur, saisie Bo3), classement, mes tournois. Le parcours commun aux deux
 * façons de jouer (un seul appareil, ou chacun son téléphone) est dans tournoiFlow.jsx.
 */

/** Soirée en cours + minuteur local (1 s) + actions. */
export function useTournoi(org, notify) {
  const { ask } = useDialog();
  const [tt, setT] = useState(() => tick(readTournoi()));
  useEffect(() => { writeTournoi(tt); }, [tt]);
  useEffect(() => {
    const iv = setInterval(() => setT(cur => tick(cur)), 1000);
    return () => clearInterval(iv);
  }, []);
  const playersById = useMemo(() => new Map((tt?.players || []).map(p => [p.id, p])), [tt]);

  const create = async (name, players, deck = null) => {
    if (tt && !(await ask({ title: t('tournois.remplacer_la_soiree', { name: tt.name }), message: t('tournois.la_soiree_en_cours_sera_perdue'), confirmLabel: t('tournois.remplacer'), destructive: true }))) return null;
    const nt = newTournoi({ name, players, deck });
    setT(nt);
    notify?.(t('tournois.soiree_creee_ronde_1_tiree_joueurs', { name: nt.name, n: players.length }), 'success');
    return nt;
  };
  const setScore = (i, score) => {
    if (!tt) return;
    const { tournoi, saved } = scoreTable(tt, i, score, org.matches, ME_ID);
    setT(cur => (cur ? { ...cur, pairs: tournoi.pairs } : cur));
    if (saved === 'new') notify?.(t('tournois.resultat_enregistre_dans_matchs', { score }), 'success');
    if (saved === 'updated') notify?.(t('tournois.resultat_corrige_dans_matchs', { score }), 'success');
  };
  const next = () => setT(cur => (cur ? nextRound(tick(cur)) : cur));
  const pause = () => setT(cur => (cur ? togglePause(cur) : cur));
  const finish = () => {
    saveSoiree(soireeFromTournoi(tt)); // les tables de tous, pour la Chronique
    setT(null);
    notify?.(t('tournois.soiree_terminee_les_resultats_sont_dans'), 'success');
  };
  const abandon = async () => {
    if (await ask({ title: t('tournois.abandonner_la_soiree', { name: tt.name }), message: t('tournois.les_rondes_seront_perdues'), confirmLabel: t('tournois.abandonner_le_tournoi'), destructive: true })) setT(null);
  };
  return { t: tt, playersById, create, setScore, next, pause, finish, abandon };
}

const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** Bloc minuteur + actions (maquette .clockb). */
export function ClockBar({ t: tt, onNext, onPause, onFinish }) {
  const last = isLastRound(tt);
  const allDone = roundDone(tt);
  return (
    <div className="clockb">
      <div className="tm">{mmss(tt.left)}<small>{t('tournois.ronde_temps_restant', { r: tt.round + 1, of: tt.rounds })}</small></div>
      <Grow />
      <button type="button" className="a-btn ghost" style={{ padding: '9px 14px', fontSize: 12 }} onClick={onPause}>{tt.paused ? '▶ ' : '⏸ '}{t('tournois.pause_2')}</button>
      {last
        ? <button type="button" className="a-btn" style={{ padding: '9px 14px', fontSize: 12 }} disabled={!allDone} onClick={onFinish}>{t('tournois.terminer')}</button>
        : <button type="button" className="a-btn" style={{ padding: '9px 14px', fontSize: 12 }} disabled={!allDone} title={allDone ? undefined : t('tournois.saisis_tous_les_scores')} onClick={onNext}>{t('tournois.ronde_suivante')}</button>}
    </div>
  );
}

/** Appariements de la ronde en cours, saisie Bo3 (maquette .pairs/.pair). */
export function Pairs({ t: tt, playersById, onScore, meId = ME_ID, skip = -1 }) {
  const [editing, setEditing] = useState(null); // « ronde:table » dont on corrige le score
  return (
    <div className="pairs">
      {tt.pairs.map((p, i) => {
        const A = playersById.get(p.a);
        const B = p.b ? playersById.get(p.b) : null;
        if (i === skip) return null; // déjà affichée dans « Ta table »
        return (
          <div className="pair" key={i}>
            <div className="tb" title={`${t('nav.table')} ${i + 1}`}>{i + 1}</div>
            <div className="pl">{A ? <Av p={A} sm /> : null}<div>{A?.name || p.a}{p.b == null ? <small>{t('cercle.bye')}</small> : null}</div></div>
            <div className="res">
              {!p.b ? <span className="done">—</span>
                : p.score && editing !== `${tt.round}:${i}`
                  ? <><span className="done">{p.score}</span><button type="button" onClick={() => setEditing(`${tt.round}:${i}`)}>{t('tournois.corriger')}</button></>
                  : BO3.map(v => <button key={v} type="button" className={p.score === v ? 'on' : undefined} onClick={() => { onScore(i, v); setEditing(null); }}>{v}</button>)}
            </div>
            <div className="pl r">{B ? <Av p={B} sm /> : null}<div>{B?.name || '—'}</div></div>
          </div>
        );
      })}
    </div>
  );
}

/** Classement (maquette .stand). */
export function Stand({ t: tt, meId = ME_ID, compact = false }) {
  const rows = standingsOf(tt);
  return (
    <div className="stand">
      <H>{t('meta.classement')} <span>{readPlayStyle() === 'compet' ? t('tournois.points_bilan_omw') : t('tournois.points_bilan')}</span></H>
      <div className="r h"><span>#</span><span /><span>{t('tournois.joueur')}</span><span>PTS</span><span className={compact ? 'hide-m' : undefined}>V-D</span><span className={compact ? 'hide-m' : undefined}>OMW</span></div>
      {rows.map((x, k) => {
        const p = tt.players.find(pl => pl.id === x.id);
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

const guestId = () => `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/**
 * Création d'une soirée. Deux façons de jouer : un seul appareil (je note tous les scores) ou
 * chacun son téléphone (salle Wi-Fi, les joueurs s'inscrivent eux-mêmes).
 * `onCreate(nom, joueurs, deck)` ; `onHost(nom, deck)` absent = pas de salle possible ici.
 */
export function CreateTournoi({ players, decks = [], onCreate, onHost, busy = false, hostHint }) {
  const legends = useLegends();
  const [ev] = useState(() => readNextEvent(undefined, readPlayStyle() || 'amis'));
  const [name, setName] = useState(ev?.name || t('meta.soiree_du_cercle_2'));
  const [mode, setMode] = useState('local');
  const [sel, setSel] = useState(() => new Set(players.map(p => p.id)));
  const [guests, setGuests] = useState([]);
  const [guest, setGuest] = useState('');
  const [picks, setPicks] = useState({}); // idJoueur → Légende jouée
  const [deckId, setDeckId] = useState(ev?.deckId || '');
  const live = decks.filter(d => !d.deleted);
  const deck = live.find(d => d.id === deckId) || null;
  const everyone = [...players, ...guests];
  const chosen = everyone.filter(p => sel.has(p.id));
  const rounds = proposeRounds(chosen.length);
  const title = name.trim() || t('matchs.soiree');
  const toggle = (id) => setSel(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const add = () => {
    const nm = guest.trim();
    if (!nm) return;
    const known = everyone.find(p => p.name.toLocaleLowerCase() === nm.toLocaleLowerCase());
    const p = known || { id: guestId(), name: nm };
    if (!known) setGuests(g => [...g, p]);
    setSel(s => new Set(s).add(p.id));
    setGuest('');
  };
  const wifi = mode === 'wifi' && !!onHost;
  const legendOf = (p) => (p.id === ME_ID ? deck?.legendId : null) || picks[p.id] || null;
  return (
    <form className="a-card tf-form" onSubmit={(e) => {
      e.preventDefault();
      if (busy) return;
      if (wifi) onHost(title, deck);
      else if (chosen.length >= 2) onCreate(title, chosen.map(p => ({ ...p, legendId: legendOf(p) })), deck);
    }}>
      <H>{t('tournois.nouvelle_soiree')} <span>{wifi ? t('tournois.wi_fi_local') : formatLabel(rounds)}</span></H>
      {onHost && (
        <div className="tf-modes" role="radiogroup" aria-label={t('tournois.facon_de_jouer')}>
          {[['local', t('tournois.un_seul_appareil'), t('tournois.un_seul_appareil_aide')], ['wifi', t('tournois.chacun_son_telephone'), hostHint || t('tournois.chacun_son_telephone_aide')]].map(([id, label, hint]) => (
            <button key={id} type="button" role="radio" aria-checked={mode === id} className={mode === id ? 'on' : undefined} onClick={() => setMode(id)}><b>{label}</b><small>{hint}</small></button>
          ))}
        </div>
      )}
      <div className="tf-row">
        <label className="tf-field"><span>{t('cartes.nom')}</span>
          <input className="input-field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>
        {live.length > 0 && <label className="tf-field"><span>{t('matchs.mon_deck')}</span>
          <select className="input-field" value={deckId} onChange={(e) => setDeckId(e.target.value)}>
            <option value="">{t('matchs.sans_deck')}</option>
            {live.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>}
      </div>
      {!wifi && <>
        <ul className="tf-players">
          {everyone.map(p => {
            const on = sel.has(p.id);
            const mine = p.id === ME_ID && deck?.legendId;
            return (
              <li key={p.id} className={on ? 'on' : undefined}>
                <label className="tf-who"><input type="checkbox" checked={on} onChange={() => toggle(p.id)} /> <Av p={p} sm /> <b>{p.name}</b></label>
                <LegendSelect legends={legends} value={mine || picks[p.id] || null} onChange={(id) => setPicks(x => ({ ...x, [p.id]: id }))}
                  disabled={!on || !!mine} placeholder={t('tournois.legende_jouee_facultatif')} label={t('tournois.legende_de', { name: p.name })} />
                {guests.includes(p) && <button type="button" className="tf-x" aria-label={t('tournois.retirer_joueur', { name: p.name })} onClick={() => { setGuests(g => g.filter(x => x !== p)); setSel(s => { const n = new Set(s); n.delete(p.id); return n; }); }}><X size={16} /></button>}
              </li>
            );
          })}
        </ul>
        <div className="tf-add">
          <input className="input-field" value={guest} maxLength={40} placeholder={t('tournois.ajouter_un_joueur')} aria-label={t('tournois.ajouter_un_joueur')}
            onChange={(e) => setGuest(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
          <button type="button" className="a-btn ghost" disabled={!guest.trim()} onClick={add}>{t('collection.ajouter')}</button>
        </div>
      </>}
      <div>
        <button type="submit" className="a-btn" disabled={busy || (!wifi && chosen.length < 2)}>
          {wifi ? t('tournois.ouvrir_la_salle') : t('tournois.creer_joueurs_rondes_bo3', { n: rounds, p: chosen.length })}
        </button>
        {!wifi && chosen.length < 2 && <p className="a-where">{t('tournois.il_faut_deux_joueurs')}</p>}
      </div>
    </form>
  );
}

/** « Mes tournois » : historique depuis les matchs enregistrés (eventName). */
export function MesTournois({ org }) {
  const stats = useMemo(() => computeStats(org.matches.items), [org.matches.items]);
  if (!stats.events.length) {
    return <div className="stand"><H>{t('tournois.mes_tournois')} <span>{t('tournois.historique')}</span></H><p className="a-where">{t('tournois.aucun_tournoi_enregistre_pour_l_instant')}</p></div>;
  }
  return (
    <div className="stand" style={{ gridColumn: '1 / -1' }}>
      <H>{t('tournois.mes_tournois')} <span>{t('tournois.historique_et_notes')}</span></H>
      {stats.events.map(ev => (
        <div className="r" key={ev.key}>
          <b className="jp-mono">{ev.matches.length}</b>
          <span />
          <span>{ev.name} <small style={{ color: '#7f8694' }}>· {new Date(ev.date).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })} · {ev.n > 1 ? t('cercle.matchs', { n: ev.n }) : t('tournois.1_match')}</small></span>
          <b>{ev.win}-{ev.loss}{ev.draw ? `-${ev.draw}` : ''}</b>
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

/** En-tête commun des pages tournoi (maquette .head : onglets + nom + format). */
export function TourHead({ tabs, value, onChange, t: tt }) {
  return (
    <Head>
      <Tabs tabs={tabs} value={value} onChange={onChange} ariaLabel={t('nav.tournois')} />
      <Grow />
      {tt && <Chip c>{tt.name}</Chip>}
      {tt?.rounds > 0 && <Chip>{formatLabel(tt.rounds)}</Chip>}
    </Head>
  );
}
