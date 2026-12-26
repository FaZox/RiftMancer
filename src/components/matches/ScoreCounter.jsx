import React, { useEffect, useRef, useState } from 'react';
import { X, Minus, Plus, Dice5, RotateCcw, Save, StickyNote, Undo2, MoreHorizontal, Timer, Play, Pause, BookOpen } from 'lucide-react';
import { GAME } from '../../lib/probability.js';
import { keepAwake } from '../../lib/keepAwake.js';
import { useBackHandler } from '../../lib/backButton.js';
import { getCardThumbUrl } from '../../lib/cardMatcher.js';
import { LegendSelect, legendName, canonicalLegend } from './MatchesView.jsx';
import { recentOppLegends } from '../../lib/oppLegend.js';
import { OpponentPlanSheet } from '../organize/OpponentNotes.jsx';
import Dialog from '../common/Dialog.jsx';
import Sheet from '../common/Sheet.jsx';
import CodexTab from '../jeux/CodexTab.jsx';
import {
  MODES, sidesOf, scoreOf, addPoint, removePoint, undoLast, leader, scoreText, packLog,
  loadRunning, saveRunning, clearRunning, resumable,
  newRound, roundRemaining, roundStatus, roundTone, startRound, pauseRound, resetRound, ROUND_MINUTES,
} from '../../lib/scoreGame.js';
import { t, locale } from '../../lib/i18n.js';
import usePlayedMatch, { capturePlayedVersion } from './usePlayedMatch.js';
import { newId } from '../../lib/collectionDB.js';
import { useDialog } from '../common/Dialog.jsx';
import { newQuickEvening } from '../../lib/quickEvening.js';
import { saveSoiree } from '../../lib/soirees.js';
import { readPlayStyle } from '../../lib/playStyle.js';
import { LegendArt } from '../jeux/DuelPoster.jsx';

// Objectif de points in 1v1, also set in Réglages → Jeu
export const COUNTER_TARGET_KEY = 'rb.counter.target';
const TARGET_KEY = COUNTER_TARGET_KEY;
const readTarget = () => {
  try { return Number(localStorage.getItem(TARGET_KEY)) || GAME.victoryScore; } catch { return GAME.victoryScore; }
};
const targetFor = (mode) => (mode === '1v1' ? readTarget() : MODES[mode].target);

// One colour per player: the history's diamonds and the tint of each zone (tel-06)
const SIDE_COLORS = ['#9b5de5', '#3a8fd9', '#e2463a', '#3fb68b'];
// Même principe que maRonde.jsx : une vibration brève si l'appareil sait vibrer
const vibrate = (pattern) => { try { navigator.vibrate?.(pattern); } catch { /* sans vibreur */ } };
const Diamond = ({ side, size = 8 }) => (
  <i aria-hidden="true" className="inline-block flex-shrink-0" style={{ width: size, height: size, transform: 'rotate(45deg)', background: SIDE_COLORS[side] }} />
);

/**
 * Score counter for a game (full screen, made for the phone placed between
 * the players: the others' zones are upside down). Modes 1v1 / 2v2 /
 * chacun pour soi (lot 7.5, B.6.4), point by point history in the middle
 * (a long press opens the list and « Annuler le dernier point »), random
 * first player, Bo1 / Bo3, screen kept on, a game in progress kept and
 * offered again (« Reprendre la partie en cours (5 – 3) ? »).
 * At the end: « Enregistrer le match » creates the match (MatchesView).
 */
/** Contrôles du minuteur de ronde (extraits de ScoreCounter ; le moteur scoreGame est inchangé). */
function RoundTimerControls({ round, now, toggleRound, roundDo, roundRunning, roundOver }) {
  return (
    <div className="mt-2 border border-rift-700 p-2 text-xs">
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button onClick={toggleRound} aria-pressed={!!round} className="chip h-9 px-2"><Timer className="w-4 h-4" /> {t('tournois.minuteur_de_ronde')}</button>
        {round && ROUND_MINUTES.map(m => (
          <button key={m} onClick={() => roundDo(() => newRound(m))} disabled={roundStatus(round, now) !== 'idle'} aria-pressed={round.minutes === m} className="chip h-9 px-2">{m} min</button>
        ))}
      </div>
      {round && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
          <button onClick={() => roundDo((r, t) => (roundStatus(r, t) === 'running' ? pauseRound(r, t) : startRound(r, t)))} disabled={roundOver} className="btn-secondary h-9 px-2">
            {roundRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />} {roundRunning ? t('tournois.pause') : roundStatus(round, now) === 'paused' ? t('matchs.reprendre') : t('matchs.demarrer')}
          </button>
          <button onClick={() => roundDo(resetRound)} className="btn-ghost h-9 px-2"><RotateCcw className="w-4 h-4" /> {t('matchs.remettre_le_minuteur_a_zero')}</button>
        </div>
      )}
    </div>
  );
}

export default function ScoreCounter({ deckStore, matches = [], legends, defaultDeckId, defaultMyLegendId, defaultOppLegendId, quick = false, onSave, onClose }) {
  // Entre amis : la partie rejoint une « soirée » (Chronique). En compétition : une partie d'entraînement, sans événement.
  const [friends] = useState(() => readPlayStyle() !== 'compet');
  const decks = deckStore.items;
  const { ask } = useDialog();
  const initialDeck = decks.find(d => d.id === defaultDeckId);
  const [g, setG] = useState(() => ({
    matchId: newId(), evening: quick ? { ...newQuickEvening(newId(), t('matchs.soiree_entre_amis')), solo: !friends } : null,
    mode: '1v1', players: 4, target: readTarget(), format: 'bo1',
    deckId: defaultDeckId || null, played: capturePlayedVersion(initialDeck), myLegendId: initialDeck?.legendId || defaultMyLegendId || null,
    partnerLegendId: null, oppLegendId: defaultOppLegendId || null, opp2LegendId: null,
    log: [], first: null, games: [], saved: false,
  }));
  const set = (patch) => setG(x => ({ ...x, ...(typeof patch === 'function' ? patch(x) : patch) }));
  // Le match tel qu'enregistré, tant qu'on peut encore demander la Légende adverse (une seule fois)
  const [askLegend, setAskLegend] = useState(null);
  const { save: saveMatch, busy } = usePlayedMatch(deckStore, async (match) => {
    await onSave(match);
    if (mode === '1v1' && !match.oppLegendId) setAskLegend(match);
    if (g.evening && !g.evening.solo) saveSoiree(g.evening);
  });
  const [setup, setSetup] = useState(quick);
  const [resume, setResume] = useState(() => { const r = loadRunning(); return resumable(r) ? r : null; });
  const [notes, setNotes] = useState(false);
  const [rules, setRules] = useState(false); // arbitrage : le compteur reste monté, le score n'est pas touché
  const [history, setHistory] = useState(false);
  const [panel, setPanel] = useState(false); // habillage Arène : la barre du milieu ouvre ce panneau (objectif, decks, enregistrer…)
  // Habillage Arène quand l'univers actif est « jeux » (data-universe sur <html>)
  const arena = typeof document !== 'undefined' && document.documentElement.dataset?.universe === 'jeux';
  const close = () => { if (!busy) onClose(); };
  useBackHandler(true, close);
  // Échap quitte la table (la partie est gardée et reprise au retour) ; un panneau ouvert se ferme d'abord
  const layerOpen = panel || history || rules || notes || setup || !!resume || !!askLegend;
  useEffect(() => {
    if (layerOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); if (!busy) onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [layerOpen, busy, onClose]);

  useEffect(() => {
    keepAwake(true);
    return () => { keepAwake(false); };
  }, []);
  useEffect(() => { if (g.mode === '1v1') { try { localStorage.setItem(TARGET_KEY, String(g.target)); } catch { /* ignore */ } } }, [g.mode, g.target]);
  // The game in progress, kept at every point (not while the resume question is open)
  useEffect(() => { if (!resume) saveRunning({ ...g, at: Date.now() }); }, [g, resume]);

  const { mode, target, format, log, games } = g;
  const sides = sidesOf(mode, g.players);
  const score = scoreOf(log, sides);
  const deck = decks.find(d => d.id === g.deckId);
  const started = log.length > 0 || games.length > 0;
  const wins = games.filter(x => x.result === 'win').length;
  const losses = games.filter(x => x.result === 'loss').length;
  const needed = format === 'bo3' ? 2 : 1;
  const over = wins >= needed || losses >= needed || (format === 'bo1' && games.length >= 1);
  const winner = leader(log, sides, target);

  const add = (side, d) => {
    if (over) return;
    set(x => ({ log: d > 0 ? addPoint(x.log, side, sides, x.target) : removePoint(x.log, side) }));
  };
  const resetScore = async () => {
    if (log.length && !(await ask({ title: t('collection.remettre_le_score_a_zero'), confirmLabel: t('matchs.remettre_a_0'), destructive: true }))) return;
    set({ log: [] });
  };
  const endGame = (result) => {
    const others = score.slice(1);
    const game = {
      result, wentFirst: g.first == null ? null : g.first === 0,
      myScore: score[0], oppScore: Math.max(0, ...others), points: packLog(log),
      ...(sides > 2 ? { scores: score } : {}),
    };
    // Next game of a Bo3: the loser usually chooses — toss again by default.
    set(x => ({ games: [...x.games, game], log: [], first: null }));
  };
  const toss = () => set({ first: Math.floor(Math.random() * sides) });
  const setMode = (m) => !started && set({ mode: m, target: targetFor(m), first: null });
  const save = async () => {
    if (g.saved) return;
    const result = wins > losses ? 'win' : losses > wins ? 'loss' : 'draw';
    const saved = await saveMatch({
      id: g.matchId, date: Date.now(), mode, ...(mode === 'ffa' ? { players: sides } : {}),
      ...(g.evening && !g.evening.solo ? { eventId: g.evening.id, eventName: g.evening.name } : {}),
      // sans le nom, la partie ne compterait ni dans le Cercle ni dans les duels
      ...(mode === '1v1' && g.evening?.players[1]?.name?.trim() ? { oppName: g.evening.players[1].name.trim() } : {}),
      deckId: deck?.id || null, myLegendId: g.myLegendId || deck?.legendId || null,
      oppLegendId: mode === 'ffa' ? null : g.oppLegendId,
      ...(mode === '2v2' ? { partnerLegendId: g.partnerLegendId, oppLegendIds: [g.oppLegendId, g.opp2LegendId].filter(Boolean) } : {}),
      wentFirst: games[0]?.wentFirst ?? null, result, format, games,
    }, {
      played: deck ? g.played ?? { state: 'none' } : { state: 'none' },
      onVersionResolved: (played) => set({ played }),
    });
    if (!saved) return;
    set({ saved: true });
    clearRunning();
  };

  const answerLegend = async (id) => {
    const match = askLegend;
    setAskLegend(null);
    if (!match || !id) return;
    set({ oppLegendId: id });
    try { await onSave({ ...match, oppLegendId: id }); } catch (error) { console.error('Opponent Legend save failed:', error); setAskLegend(match); }
  };
  const legendDialog = <Dialog open={!!askLegend} title={t('matchs.quelle_legende_en_face')} cancelLabel={t('matchs.passer')} confirmLabel={null} onCancel={() => setAskLegend(null)}>
    {askLegend && (
      <div className="play-tool grid gap-2">
        {recentOppLegends(matches, askLegend.oppName).map(id => (
          <button key={id} type="button" onClick={() => answerLegend(canonicalLegend(id))} className="btn-secondary min-h-[44px] justify-start">{legendName(id)}</button>
        ))}
        <LegendSelect value={null} onChange={answerLegend} legends={legends} placeholder={t('matchs.autre_legende')} label={t('matchs.autre_legende')} className="min-h-[44px]" />
      </div>
    )}
  </Dialog>;

  const defaultNames = mode === '1v1' ? [t('meta.moi'), t('matchs.adversaire_2')] : mode === '2v2' ? [t('matchs.mon_equipe'), t('matchs.equipe_adverse')] : [t('meta.moi'), t('matchs.joueur_2'), t('matchs.joueur_3'), t('matchs.joueur_4')];
  const names = defaultNames.map((name, i) => g.evening?.players[i]?.name || name);
  const legendsOf = (side) => (mode === '1v1' ? [side ? g.oppLegendId : g.myLegendId]
    : mode === '2v2' ? (side ? [g.oppLegendId, g.opp2LegendId] : [g.myLegendId, g.partnerLegendId]) : side ? [] : [g.myLegendId]);
  const compact = sides > 2;

  // Habillage Arène (univers « jeux », maquette identites.html phoneJ('A')) : minuteur de tour
  const [elapsed, setElapsed] = useState(0);
  const startedAtRef = useRef(null);
  const rematch = () => {
    startedAtRef.current = null;
    setElapsed(0);
    setAskLegend(null);
    set({ matchId: newId(), played: capturePlayedVersion(deck), log: [], games: [], first: null, round: null, saved: false });
    setPanel(false);
  };
  const resumeRunning = () => {
    setG({ ...resume, matchId: resume.matchId ?? newId(), saved: matches.some(match => match.id === resume.matchId) });
    setResume(null);
    setSetup(false);
  };
  const setupDialog = <Dialog open={setup && !resume} title={friends ? t('matchs.soiree_entre_amis') : t('matchs.nouvelle_partie')}
    confirmLabel={t('decks.jouer_maintenant')} onConfirm={() => setSetup(false)} onCancel={close}>
    <div className="event-fields play-tool grid gap-2.5">
      <label className="grid gap-1"><span>{t('matchs.mode_de_jeu')}</span><select className="input-field" value={mode} onChange={e => setMode(e.target.value)}>
        {Object.keys(MODES).map(id => <option key={id} value={id}>{MODES[id].label}</option>)}
      </select></label>
      {defaultNames.map((name, i) => <label key={i} className="grid gap-1">
        <span>{name}</span>
        <input className="input-field" maxLength={40} value={g.evening?.players[i]?.name ?? ''} placeholder={t('matchs.nom_facultatif')}
          onChange={e => {
            const players = [...(g.evening?.players ?? [])];
            players[i] = { id: i ? `guest-${i}` : 'me', name: e.target.value };
            set({ evening: { ...g.evening, players } });
          }} />
      </label>)}
      <label className="grid gap-1"><span>{t('matchs.mon_deck')}</span><select className="input-field" value={g.deckId ?? ''} onChange={e => {
        const selected = decks.find(d => d.id === e.target.value);
        set({ deckId: selected?.id ?? null, played: capturePlayedVersion(selected), myLegendId: selected?.legendId ?? null });
      }}><option value="">{t('matchs.sans_deck')}</option>{decks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
    </div>
  </Dialog>;
  useEffect(() => { if (log.length > 0 && !startedAtRef.current) startedAtRef.current = Date.now(); }, [log.length]);
  useEffect(() => {
    if (!startedAtRef.current || over) return undefined;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - (startedAtRef.current || Date.now())) / 1000)), 1000);
    return () => clearInterval(t);
  }, [over, log.length]);
  const clockTxt = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;

  // Minuteur de ronde (tournoi) : option du panneau « Partie », compte à rebours visible.
  // L'état (durée, heure de début, temps déjà joué) vit dans g.round, donc il est sauvegardé avec la partie.
  const round = g.round || null;
  const [now, setNow] = useState(() => Date.now());
  const roundRunning = !!round && roundStatus(round, now) === 'running';
  useEffect(() => {
    if (!roundRunning) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [roundRunning]);
  const roundLevel = round ? roundTone(round, now) : 'ok';
  const roundOver = roundLevel === 'over';
  const roundColor = roundOver ? '#e2463a' : roundLevel === 'alert' ? '#f5a524' : undefined;
  const roundTxt = roundOver ? t('matchs.temps') : (s => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`)(Math.ceil(roundRemaining(round || newRound(), now) / 1000));
  const roundWarned = useRef(roundOver);
  useEffect(() => {
    if (roundOver && !roundWarned.current) vibrate([200]);
    roundWarned.current = roundOver;
  }, [roundOver]);
  // Action sur le minuteur : l'heure est lue au moment du clic
  const roundDo = (fn) => { const t = Date.now(); setNow(t); set(x => ({ round: x.round && fn(x.round, t) })); };
  const toggleRound = () => set(x => ({ round: x.round ? null : newRound() }));

  // Les points en parallélogrammes inclinés (maquette .pA .pp)
  const pips = (side) => (
    <div className="pp" aria-hidden="true">
      {Array.from({ length: Math.max(1, Math.min(12, target)) }, (_, i) => <i key={i} className={i < score[side] ? 'on' : ''} />)}
    </div>
  );
  // Une moitié du compteur Arène (maquette .pA .ps) : clic = +1, clic droit ou « − » = −1
  const zoneA = (side, flipped) => {
    const artId = legendsOf(side).filter(Boolean)[0] || null;
    const label = `${names[side]}${mode === '1v1' && legendsOf(side)[0] ? ` · ${legendName(legendsOf(side)[0])}` : ''}${g.first === side ? ` · ${t('matchs.commence')}` : ''}`;
    return (
      <div className={`ps ${flipped ? 'opp' : 'me'}`}
        onClick={() => add(side, 1)}
        onContextMenu={(e) => { e.preventDefault(); add(side, -1); }}>
        {artId && <LegendArt id={artId} className="ps-art" />}
        {/* Zone cliquable à la souris/au doigt ; le clavier et les lecteurs d'écran passent par ce bouton (pas de bouton imbriqué) */}
        <button type="button" className="sr-only" onClick={(e) => { e.stopPropagation(); add(side, 1); }}>{`${names[side]} : un point de plus`}</button>
        {flipped ? (
          <><span className="nm">{label}</span><b className="sc">{score[side]}</b>{pips(side)}</>
        ) : (
          <>{pips(side)}<b className="sc">{score[side]}</b><span className="nm">{label}</span></>
        )}
        <button type="button" className="minus" aria-label={`${names[side]} : un point de moins`}
          onClick={(e) => { e.stopPropagation(); add(side, -1); }}>−</button>
      </div>
    );
  };

  const zone = (side, flipped = false) => (
    <div key={side} className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-2 ${compact ? 'p-2' : 'p-3'} ${flipped ? 'rotate-180 lg:rotate-0' : ''}`}
      style={{ background: `linear-gradient(${flipped ? '0deg' : '180deg'}, ${SIDE_COLORS[side]}33, transparent 70%), #0b1120` }}>
      <p className="flex items-center gap-1.5 text-[13px] text-rift-300">
        {legendsOf(side).filter(Boolean).map(id => <img key={id} src={getCardThumbUrl(id)} alt="" loading="lazy" className="w-7 h-7 object-cover object-top" />)}
        <span>{names[side]}{mode === '1v1' ? ` · ${legendName(legendsOf(side)[0])}` : ''}</span>
        {g.first === side && <span className="text-gold-400">{t('matchs.commence_2')}</span>}
      </p>
      <div className={`flex items-center ${compact ? 'gap-2' : 'gap-6'}`}>
        <button onClick={() => add(side, -1)} aria-label={`${names[side]} : un point de moins`}
          className={`${compact ? 'w-12 h-12' : 'w-20 h-20'} flex items-center justify-center border-2 border-rift-500 text-rift-100 active:bg-rift-700`}><Minus className={compact ? 'w-6 h-6' : 'w-10 h-10'} /></button>
        <span className={`${compact ? 'w-12 text-[48px]' : 'w-28 text-[84px]'} text-center font-display leading-none font-bold ${winner === side ? 'text-gold-400' : 'text-rift-100'}`}>{score[side]}</span>
        <button onClick={() => add(side, 1)} aria-label={`${names[side]} : un point de plus`}
          className={`${compact ? 'w-12 h-12' : 'w-20 h-20'} flex items-center justify-center border-2 border-gold-400 text-gold-400 active:bg-gold-500/20`}><Plus className={compact ? 'w-6 h-6' : 'w-10 h-10'} /></button>
      </div>
      <p className="flex flex-wrap justify-center gap-2 min-h-[10px] max-w-[260px]" aria-hidden="true">
        {Array.from({ length: score[side] }, (_, i) => <Diamond key={i} side={side} size={10} />)}
      </p>
    </div>
  );

  // Long press on the history: the list, and « Annuler le dernier point »
  const press = useRef(null);
  const holdStart = () => { press.current = setTimeout(() => setHistory(true), 450); };
  const holdEnd = () => clearTimeout(press.current);
  const frise = (
    <button type="button" aria-label={t('matchs.historique_des_points_point_appui_long', { n: log.length })}
      onPointerDown={holdStart} onPointerUp={holdEnd} onPointerLeave={holdEnd} onContextMenu={(e) => { e.preventDefault(); setHistory(true); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setHistory(true); } }}
      className="w-full flex items-center justify-center gap-1.5 min-h-[28px] px-2 select-none touch-none">
      {log.length ? log.map((s, i) => <Diamond key={i} side={s} />) : <span className="text-[12px] text-rift-500">{t('matchs.aucun_point_pour_l_instant')}</span>}
      <span className="ml-2 text-[12px] text-rift-500">{t('matchs.objectif')} {target}</span>
    </button>
  );

  const controls = (
    <div className="flex-shrink-0 bg-rift-800/90 border-y lg:border-y-0 lg:border-x border-gold-500/30 p-2 lg:w-[340px] lg:p-4 lg:overflow-y-auto">
      {frise}
      <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs mt-1">
        <button onClick={close} disabled={busy} aria-label={arena ? t('cercle.quitter') : t('collection.fermer')} className="btn-ghost h-9 px-2"><X className="w-4 h-4" /> {arena && t('cercle.quitter')}</button>
        <button onClick={toss} className="btn-secondary h-9 px-2"><Dice5 className="w-4 h-4" /> {t('matchs.qui_commence')}</button>
        <button onClick={resetScore} className="btn-ghost h-9 px-2"><RotateCcw className="w-4 h-4" /> {t('matchs.remettre_a_0')}</button>
        <button onClick={() => setRules(true)} className="btn-ghost h-9 px-2"><BookOpen className="w-4 h-4" /> {t('nav.regles')}</button>
        {mode !== 'ffa' && <button onClick={() => setNotes(true)} className="btn-ghost h-9 px-2"><StickyNote className="w-4 h-4" /> {t('collection.notes')}</button>}
        <label className="flex items-center gap-1 text-rift-300">{t('matchs.objectif_2')}
          <input type="number" min="1" max="30" value={target} onChange={(e) => set({ target: Math.max(1, Math.min(30, Number(e.target.value) || MODES[mode].target)) })}
            className="input-field mt-score" />
        </label>
        {[['bo1', t('matchs.bo1')], ['bo3', t('matchs.bo3_2')]].map(([v, l]) => (
          <button key={v} onClick={() => !games.length && set({ format: v })} aria-pressed={format === v} disabled={!!games.length} className="chip h-9 px-2">{l}</button>
        ))}
      </div>
      <RoundTimerControls round={round} now={now} toggleRound={toggleRound} roundDo={roundDo} roundRunning={roundRunning} roundOver={roundOver} />
      {!started ? (
        <div className="mt-2 space-y-1.5">
          <div className="seg" role="group" aria-label={t('matchs.mode_de_jeu')}>
            {Object.entries(MODES).map(([k, m]) => <button key={k} aria-pressed={mode === k} onClick={() => setMode(k)}>{m.label}</button>)}
          </div>
          {mode === 'ffa' && (
            <div className="seg" role="group" aria-label={t('matchs.nombre_de_joueurs')}>
              {[3, 4].map(n => <button key={n} aria-pressed={sides === n} onClick={() => set({ players: n })}>{n} {t('meta.joueurs_3')}</button>)}
            </div>
          )}
        </div>
      ) : mode !== '1v1' && <p className="mt-1 text-center text-[12px] text-rift-400">{MODES[mode].label}{mode === 'ffa' ? ` · ${sides} joueurs` : ''}</p>}
      <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
        <select value={g.deckId || ''} disabled={busy || g.saved} aria-label={t('matchs.mon_deck')} onChange={(e) => { const d = decks.find(x => x.id === e.target.value); set({ deckId: d?.id || null, played: started ? { state: 'none' } : capturePlayedVersion(d), ...(d?.legendId ? { myLegendId: d.legendId } : {}) }); }}
          className="bg-rift-900 border border-rift-600 text-rift-100 text-xs px-2 h-11">
          <option value="">{t('matchs.mon_deck_2')}</option>
          {decks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <LegendSelect value={g.myLegendId} onChange={(v) => set({ myLegendId: v })} legends={legends} placeholder={t('matchs.ma_legende_2')} className="min-h-[44px] text-xs" />
        {mode === '2v2' && <LegendSelect value={g.partnerLegendId} onChange={(v) => set({ partnerLegendId: v })} legends={legends} placeholder={t('matchs.legende_partenaire')} className="min-h-[44px] text-xs" />}
        {mode !== 'ffa' && <LegendSelect value={g.oppLegendId} onChange={(v) => set({ oppLegendId: v })} legends={legends} placeholder={t('matchs.legende_adverse_2')} className="min-h-[44px] text-xs" />}
        {mode === '2v2' && <LegendSelect value={g.opp2LegendId} onChange={(v) => set({ opp2LegendId: v })} legends={legends} placeholder={t('matchs.2e_legende_adverse')} className="min-h-[44px] text-xs" />}
      </div>
      <div className="mt-2 text-center text-xs text-rift-300">
        {format === 'bo3' && <p>{t('matchs.manches_2')} {wins} – {losses}</p>}
        {g.first != null && <p className="text-gold-400">{g.first === 0 ? t('matchs.vous_commencez') : `${names[g.first]} commence`}</p>}
      </div>
      {!over && winner != null && (
        <button onClick={() => endGame(winner === 0 ? 'win' : 'loss')} className="btn-primary w-full h-11 mt-2">
          {winner === 0 ? t('matchs.manche_gagnee') : t('matchs.manche_perdue')} {t('matchs.valider')}
        </button>
      )}
      {!over && winner == null && log.length > 0 && (
        <div className="grid grid-cols-3 gap-1 mt-2 text-[12px]">
          <button onClick={() => endGame('win')} className="btn-ghost h-8">{t('matchs.gagnee')}</button>
          <button onClick={() => endGame('loss')} className="btn-ghost h-8">{t('matchs.perdue')}</button>
          <button onClick={() => endGame('draw')} className="btn-ghost h-8">{t('matchs.nulle')}</button>
        </div>
      )}
      {over && !g.saved && (
        <button onClick={save} disabled={busy} className="btn-primary w-full h-11 mt-2"><Save className="w-4 h-4" /> {t('matchs.enregistrer_le_match')}{wins > losses ? t('matchs.victoire_2') : losses > wins ? t('matchs.defaite_2') : t('matchs.nul_2')})</button>
      )}
      {g.saved && <div className="mt-2 space-y-2">
        <p className="text-center text-sm text-state-ok">{t('matchs.match_enregistre')}</p>
        {g.evening && <button className="btn-primary min-h-[44px]" onClick={rematch}>{t('matchs.revanche')}</button>}
      </div>}
    </div>
  );

  // Habillage Arène (maquette identites.html phoneJ('A')) : moitié adverse retournée à 180°,
  // barre du milieu noire (dé, minuteur, panneau de la partie), score géant en JetBrains Mono.
  if (arena && sides === 2) {
    return (
      <div className="ac">
        {zoneA(1, true)}
        <div className="mid">
          <button type="button" onClick={toss} aria-label={t('matchs.qui_commence_lancer_de_de')}><Dice5 size={20} /></button>
          <div className="tm" style={round ? { color: roundColor } : undefined}>{round ? roundTxt : clockTxt}<small>{round ? t('matchs.minuteur_de_ronde') : t('matchs.tour', { n: games.length + 1, who: g.first == null ? '—' : names[g.first] })}</small></div>
          <button type="button" onClick={() => setPanel(true)} aria-label={t('matchs.reglages_de_la_partie')}><MoreHorizontal size={20} /></button>
        </div>
        {zoneA(0, false)}
        <div className="relative z-[90]">
          <Sheet z="z-[95]" open={panel} onClose={() => setPanel(false)} title={t('matchs.partie_2')}>{controls}</Sheet>
          <Sheet z="z-[95]" open={history} onClose={() => setHistory(false)} title={t('matchs.historique_des_points')}>
            {log.length ? (
              <ol className="panel divide-y divide-rift-700/60 max-h-[50vh] overflow-y-auto">
                {log.map((s, i) => {
                  const after = scoreOf(log.slice(0, i + 1), sides);
                  return (
                    <li key={i} className="flex items-center gap-3 px-3 py-2 text-[14px]">
                      <span className="w-6 text-right text-rift-400">{i + 1}</span>
                      <Diamond side={s} size={10} />
                      <span className="flex-1 text-rift-100">{names[s]} +1</span>
                      <span className="text-rift-400">{after.join(' – ')}</span>
                    </li>
                  );
                }).reverse()}
              </ol>
            ) : <p className="text-[14px] text-rift-400">{t('matchs.aucun_point_marque_dans_cette_manche')}</p>}
            <button onClick={() => set(x => ({ log: undoLast(x.log) }))} disabled={!log.length} className="btn-secondary w-full min-h-[44px] mt-3">
              <Undo2 className="w-4 h-4" /> {t('matchs.annuler_le_dernier_point')}
            </button>
          </Sheet>
          <Dialog open={!!resume} title={resume ? t('matchs.reprendre_la_partie_en_cours', { replace: scoreText(resume.log || [], sidesOf(resume.mode, resume.players)).replace(/ /g, ' ') }) : ''}
            confirmLabel={t('matchs.reprendre')} cancelLabel={t('matchs.nouvelle_partie')}
            onConfirm={resumeRunning}
            onCancel={() => { clearRunning(); setResume(null); }}>
            {resume && (
              <p className="text-[14px] text-rift-300">
                {MODES[resume.mode]?.label || '1v1'}{resume.games?.length ? t('matchs.manche_jouee', { n: resume.games.length }) : ''}
                {' · '}{t('matchs.interrompue_le')} {new Date(resume.at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </p>
            )}
          </Dialog>
        </div>
        <Sheet z="z-[95]" open={rules} onClose={() => setRules(false)} title={t('matchs.regles_et_arbitrage')}><CodexTab /></Sheet>
        <OpponentPlanSheet open={notes} deck={deck} legendId={g.oppLegendId} matches={matches} onClose={() => setNotes(false)} />
        {setupDialog}
        {legendDialog}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[80] bg-rift-900 flex flex-col lg:flex-row">
      {round && <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-[85] rounded-full border border-rift-600 bg-rift-900/90 px-3 py-1 font-mono text-lg font-bold" style={{ color: roundColor || '#f2f4f7' }}>{roundTxt}</div>}
      {sides === 2 ? (
        <>
          {zone(1, true)}
          {controls}
          {zone(0)}
        </>
      ) : (
        <>
          {/* Chacun pour soi: the others across the table, upside down; me (and the 4th player) on my side */}
          <div className="flex-1 flex min-h-0 lg:flex-col">{zone(1, true)}{zone(2, true)}</div>
          {controls}
          <div className="flex-1 flex min-h-0 lg:flex-col">{zone(0)}{sides === 4 && zone(3)}</div>
        </>
      )}

      {/* above the counter (z-80) */}
      <div className="relative z-[90]">
        <Sheet z="z-[95]" open={history} onClose={() => setHistory(false)} title={t('matchs.historique_des_points')}>
          {log.length ? (
            <ol className="panel divide-y divide-rift-700/60 max-h-[50vh] overflow-y-auto">
              {log.map((s, i) => {
                const after = scoreOf(log.slice(0, i + 1), sides);
                return (
                  <li key={i} className="flex items-center gap-3 px-3 py-2 text-[14px]">
                    <span className="w-6 text-right text-rift-400">{i + 1}</span>
                    <Diamond side={s} size={10} />
                    <span className="flex-1 text-rift-100">{names[s]} +1</span>
                    <span className="text-rift-400">{after.join(' – ')}</span>
                  </li>
                );
              }).reverse()}
            </ol>
          ) : <p className="text-[14px] text-rift-400">{t('matchs.aucun_point_marque_dans_cette_manche')}</p>}
          <button onClick={() => set(x => ({ log: undoLast(x.log) }))} disabled={!log.length} className="btn-secondary w-full min-h-[44px] mt-3">
            <Undo2 className="w-4 h-4" /> {t('matchs.annuler_le_dernier_point')}
          </button>
        </Sheet>
        <Dialog open={!!resume} title={resume ? t('matchs.reprendre_la_partie_en_cours', { replace: scoreText(resume.log || [], sidesOf(resume.mode, resume.players)).replace(/ /g, ' ') }) : ''}
          confirmLabel={t('matchs.reprendre')} cancelLabel={t('matchs.nouvelle_partie')}
          onConfirm={resumeRunning}
          onCancel={() => { clearRunning(); setResume(null); }}>
          {resume && (
            <p className="text-[14px] text-rift-300">
              {MODES[resume.mode]?.label || '1v1'}{resume.games?.length ? t('matchs.manche_jouee', { n: resume.games.length }) : ''}
              {' · '}{t('matchs.interrompue_le')} {new Date(resume.at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </p>
          )}
        </Dialog>
      </div>
      <Sheet z="z-[95]" open={rules} onClose={() => setRules(false)} title={t('matchs.regles_et_arbitrage')}><CodexTab /></Sheet>
      <OpponentPlanSheet open={notes} deck={deck} legendId={g.oppLegendId} matches={matches} onClose={() => setNotes(false)} />
      {setupDialog}
      {legendDialog}
    </div>
  );
}
