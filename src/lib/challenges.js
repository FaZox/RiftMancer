// @ts-check
/**
 * Les défis du Cercle (archive/maquettes/PLAN-saisons-defis.md § 1) : des
 * fonctions pures sur les matchs d'une saison. La moitié récompense la présence
 * et la découverte, pas la victoire.
 *
 * Pur : testé sous Node (tests/challenges.test.mjs).
 */
import { nemesis } from './elo.js';
import { seasonOf } from './seasons.js';
import { t } from './i18n.js';

const FLIP = { win: 'loss', loss: 'win', draw: 'draw' };
const SOIREES = 3;
const ADVERSAIRES = 5;
const RONDES = 3; // tournoi dont le nombre de rondes n'est pas noté
const LEGENDES = 3;
const SERIE = 5;

/** Mes matchs, vus de mon côté, du plus ancien au plus récent. */
export function matchesOf(matches, meId) {
  return (matches || [])
    .filter(m => m && !m.deleted && m.date && (m.me === meId || m.opp === meId))
    .map(m => {
      const first = m.me === meId;
      return {
        id: m.id || '', date: m.date, me: meId, opp: first ? m.opp : m.me,
        result: first ? m.result : FLIP[m.result],
        legend: (first ? m.myLegendId : m.oppLegendId) || null,
        oppLegend: (first ? m.oppLegendId : m.myLegendId) || null,
        event: m.eventName || null, round: m.round || null, rounds: m.rounds || null,
      };
    })
    .sort((a, b) => a.date - b.date || String(a.id).localeCompare(String(b.id)));
}

const day = (m) => new Date(m.date).toISOString().slice(0, 10);

function bestTournament(list) {
  const events = new Map();
  for (const m of list) {
    if (!m.event || !m.round) continue;
    const key = `${m.event}|${day(m)}`;
    const e = events.get(key) || { rounds: new Set(), total: 0 };
    e.rounds.add(m.round);
    e.total = Math.max(e.total, m.rounds || 0);
    events.set(key, e);
  }
  let best = { progress: 0, total: RONDES };
  for (const e of events.values()) {
    const total = e.total || RONDES;
    const progress = Math.min(total, e.rounds.size);
    if (progress / total > best.progress / best.total || !best.progress) best = { progress, total };
  }
  return best;
}

function revenge(season, all) {
  return season.some(m => m.result === 'win' && nemesis(all.filter(x => x.date < m.date), m.me)?.opp === m.opp);
}

function bestStreak(list) {
  let run = 0;
  let best = 0;
  for (const m of list) { run = m.result === 'win' ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}

/** group : 'part' (venir et découvrir) | 'perf' (performer). measure(saison, tous, avant) → n ou { progress, total }. */
export const CHALLENGES = [
  {
    id: 'discover', group: 'part', icon: '◆', total: 1, title: () => t('matchs.nouvelle_legende'), hint: () => t('matchs.jouer_une_legende_jamais_jouee'),
    measure: (season, all, before) => {
      const known = new Set(before.map(m => m.legend));
      return season.some(m => m.legend && !known.has(m.legend)) ? 1 : 0;
    },
  },
  { id: 'regular', group: 'part', icon: '⌂', total: SOIREES, title: () => t('matchs.habitue'), hint: () => t('matchs.jouer_jours_differents', { n: SOIREES }), measure: (s) => new Set(s.map(day)).size },
  { id: 'table', group: 'part', icon: '☍', total: ADVERSAIRES, title: () => t('matchs.tour_de_table'), hint: () => t('matchs.jouer_contre_membres_differents', { n: ADVERSAIRES }), measure: (s) => new Set(s.map(m => m.opp)).size },
  { id: 'finish', group: 'part', icon: '⚑', total: RONDES, title: () => t('matchs.jusqu_au_bout'), hint: () => t('matchs.jouer_toutes_les_rondes_d_un'), measure: (s) => bestTournament(s) },
  { id: 'faces', group: 'perf', icon: '✦', total: LEGENDES, title: () => t('matchs.trois_visages'), hint: () => t('matchs.gagner_avec_legendes_differentes', { n: LEGENDES }), measure: (s) => new Set(s.filter(m => m.result === 'win' && m.legend).map(m => m.legend)).size },
  {
    id: 'revenge', group: 'perf', icon: '⚔', total: 1, title: () => t('matchs.revanche'),
    hint: (nemesisName) => (nemesisName ? t('matchs.battre_ta_nemesis', { name: nemesisName }) : t('matchs.battre_ta_nemesis_2')),
    measure: (s, all) => (revenge(s, all) ? 1 : 0),
  },
  { id: 'streak', group: 'perf', icon: '▲', total: SERIE, title: () => t('matchs.inarretable'), hint: () => t('matchs.victoires_d_affilee', { n: SERIE }), measure: (s) => bestStreak(s) },
];

export const challengeById = (id) => CHALLENGES.find(c => c.id === id) || null;

/** Les défis d'un joueur pour une saison → [{ ...défi, progress, total, done }]. */
export function challengesFor(matches, meId, season) {
  const all = matchesOf(matches, meId);
  const now = all.filter(m => seasonOf(m.date) === season);
  const before = all.filter(m => seasonOf(m.date) < season);
  return CHALLENGES.map(c => {
    const r = c.measure(now, all, before);
    const { progress, total } = typeof r === 'number' ? { progress: r, total: c.total } : r;
    return { ...c, total, progress: Math.min(progress, total), done: progress >= total };
  });
}

/** Les badges gagnés, saison par saison : { 'AAAA-MM': [id] } (pour mon sceau). */
export function badgesBySeason(matches, meId) {
  const out = {};
  for (const season of new Set(matchesOf(matches, meId).map(m => seasonOf(m.date)))) {
    const ids = challengesFor(matches, meId, season).filter(c => c.done).map(c => c.id);
    if (ids.length) out[season] = ids;
  }
  return out;
}
