// @ts-check
/**
 * La Chronique (archive/maquettes/PLAN-chronique.md § 2, maquette A « Le
 * podium ») : ce que raconte l'affiche d'une soirée ou d'une saison, et la
 * version « Ma soirée ». Un titre par participant, jamais de bilan sans victoire.
 *
 * Pur : testé sous Node (tests/chronique.test.mjs).
 */
import { standings, parseBo3, bo3Result } from './swiss.js';
import { nemesis } from './elo.js';
import { matchesOf, challengesFor } from './challenges.js';
import { seasonOf, previousSeason, seasonRanking, seasonLabel } from './seasons.js';
import { mergeMatches } from './sceau.js';
import { ME_ID, localIdOf, normName } from './cercle.js';
import { t, locale } from './i18n.js';

const dayOf = (date) => new Date(date || 0).toISOString().slice(0, 10);
const mirror = (s) => String(s || '').split('-').reverse().join('-');
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);

export const placeLabel = (rank) => (rank === 1 ? t('meta.1re_place') : t('meta.e_place', { n: rank }));

/** L'id « Cercle » de chaque joueur d'une soirée (le mien est ME_ID). */
export function circleIds(soiree, players, myName = '') {
  return new Map(soiree.players.map(p => [p.id, p.id === soiree.meId ? ME_ID : localIdOf(p.name, players, myName) || `guest:${normName(p.name)}`]));
}

/** Les tables d'une soirée au format des matchs du Cercle. */
export function soireeMatches(soiree, ids, legends = {}) {
  return soiree.results.map(r => ({
    id: `${soiree.id}:${r.round}:${r.a}`,
    date: soiree.date,
    me: ids.get(r.a),
    opp: ids.get(r.b),
    result: bo3Result(r.score),
    myLegendId: legends[r.a] || null,
    oppLegendId: legends[r.b] || null,
    eventName: soiree.name,
    round: r.round + 1,
    rounds: soiree.rounds,
  })).filter(m => m.me && m.opp && m.result);
}

const sameEvent = (m, soiree) => m.eventName === soiree.name && dayOf(m.date) === dayOf(soiree.date);

/**
 * Tout ce que l'appareil sait : les matchs du Cercle et ceux des soirées
 * archivées (les tables entre les autres n'existent que là).
 */
export function knownMatches(all, soirees, players, myName = '') {
  return mergeMatches(all, ...(soirees || []).map(s => soireeMatches(s, circleIds(s, players, myName))));
}

/** La Légende la plus récente connue d'un joueur parmi ces matchs. */
function lastLegend(list, cid) {
  return matchesOf(list, cid).map(m => m.legend).filter(Boolean).at(-1) || null;
}

/**
 * Les Légendes proposées pour l'affiche : le choix à la main, sinon celle notée
 * pour cette soirée, sinon la dernière connue du joueur.
 * ids : idAffiche → id du Cercle ; fallback : id du Cercle → idLégende (decks des sceaux).
 */
export function guessLegends(ids, matches, { soiree = null, picks = {}, fallback = new Map() } = {}) {
  const evening = soiree ? matches.filter(m => sameEvent(m, soiree)) : [];
  const out = {};
  for (const [pid, cid] of ids) {
    const found = pid in picks ? picks[pid] : lastLegend(evening, cid) || lastLegend(matches, cid) || fallback.get(cid) || null;
    if (found) out[pid] = found;
  }
  return out;
}

/** Chaque règle : [clé, titre, (joueur) → { score, line } | null]. L'ordre est la priorité. */
function assignTitles(people, rules, fallback) {
  const titled = new Map();
  // Première passe : un titre différent pour chacun, au meilleur prétendant
  for (const rule of rules) {
    let best = null;
    for (const p of people) {
      if (titled.has(p.id)) continue;
      const hit = rule.test(p);
      if (hit && (!best || hit.score > best.hit.score)) best = { p, hit };
    }
    if (best) titled.set(best.p.id, { key: rule.key, title: rule.title(best.p), line: best.hit.line });
  }
  // Ceux qui restent : le repli une fois, puis le premier titre qui s'applique, même déjà donné
  let spare = true;
  for (const p of people) {
    if (titled.has(p.id)) continue;
    const rule = spare ? null : rules.find(r => r.test(p));
    spare = false;
    titled.set(p.id, rule ? { key: rule.key, title: rule.title(p), line: rule.test(p).line } : fallback(p));
  }
  return titled;
}

function bestRun(list) {
  let run = 0;
  let best = 0;
  for (const m of list) { run = m.result === 'win' ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}

const allWon = (list, min) => list.length >= min && list.every(m => m.result === 'win');

const uniqueLegendRule = (people, legendName) => ({
  key: 'unique',
  title: (p) => t('meta.seul_avec', { legend: legendName(p.legend) }),
  test: (p) => (p.legend && people.filter(x => x.legend === p.legend).length === 1 && people.filter(x => x.legend).length > 2
    ? { score: 1, line: t('meta.personne_d_autre_ne_jouait', { legend: legendName(p.legend) }) } : null),
});

const firstWinRule = {
  key: 'first',
  title: () => t('meta.premiere_victoire'),
  test: (p) => (p.prior.length > 0 && !p.prior.some(m => m.result === 'win') && p.list.some(m => m.result === 'win')
    ? { score: p.prior.length, line: t('meta.son_premier_match_de_tournoi_gagne') } : null),
};

function soireeRules(soiree, people, legendName) {
  const top = people.slice(0, 2).map(p => p.id);
  return [
    {
      key: 'unbeaten', title: () => t('matchs.inarretable'),
      test: (p) => (allWon(p.list, 2) ? { score: p.list.length, line: t('matchs.victoires_d_affilee', { n: p.list.length }) } : null),
    },
    {
      key: 'comeback', title: () => t('meta.la_remontee'),
      test: (p) => (p.list.length >= 2 && p.list[0].result === 'loss' && p.list.slice(1).every(m => m.result === 'win')
        ? { score: p.list.length, line: t('meta.battu_d_entree_invaincu_ensuite') } : null),
    },
    firstWinRule,
    {
      key: 'decider', title: () => t('meta.la_plus_disputee'),
      test: (p) => {
        const d = p.list.filter(m => m.gw + m.gl === 3);
        if (!d.length) return null;
        const won = d.find(m => m.result === 'win');
        return {
          score: d.length * 10 + (won ? 1 : 0),
          line: won ? t('meta.arrache_a_en_manche_decisive', { score: won.score, opp: won.oppName })
            : t('meta.a_emmene_jusqu_a_la_manche', { opp: d[0].oppName }),
        };
      },
    },
    {
      key: 'wall', title: () => t('meta.mur_de_la_soiree'),
      test: (p) => {
        const n = sum(p.list.filter(m => top.includes(m.opp)), m => m.gw);
        if (!n || people.length < 4) return null;
        return { score: n, line: n > 1 ? t('meta.manches_prises_aux_deux_premiers', { n }) : t('meta.1_manche_prise_aux_deux_premiers') };
      },
    },
    uniqueLegendRule(people, legendName),
    {
      key: 'clean', title: () => t('meta.sans_trembler'),
      test: (p) => {
        const c = p.list.filter(m => m.gw === 2 && m.gl === 0);
        return c.length ? { score: c.length, line: t('meta.2_0_contre', { opp: c[0].oppName }) } : null;
      },
    },
    {
      key: 'finish', title: () => t('matchs.jusqu_au_bout'),
      test: (p) => {
        if (p.list.length < soiree.rounds) return null;
        const won = p.list.filter(m => m.gw > 0);
        const n = sum(won, m => m.gw);
        let line = t('meta.rondes_jouees', { n: p.list.length });
        if (n === 1) line = t('meta.rondes_jouees_une_manche_prise_a', { n: p.list.length, opp: won[0].oppName });
        else if (n > 1) line = t('meta.rondes_jouees_manches_gagnees', { n: p.list.length, g: n });
        return { score: n, line };
      },
    },
  ];
}

const spirit = (p) => ({
  key: 'spirit',
  title: t('meta.l_esprit_de_la_soiree'),
  line: p.list.length > 1 ? t('meta.adversaires_affrontes', { n: new Set(p.list.map(m => m.opp)).size }) : t('meta.a_fait_vivre_la_table'),
});

function legendFact(people, legendName) {
  const count = new Map();
  for (const p of people) if (p.legend) count.set(legendName(p.legend), (count.get(legendName(p.legend)) || 0) + 1);
  if (!count.size) return null;
  const [name, n] = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (n >= 2) return { key: 'legend', label: t('meta.legende_la_plus_jouee'), big: name, sub: t('meta.joueurs_sur', { n, total: people.length }) };
  return count.size === people.length ? { key: 'legend', label: t('meta.les_legendes'), big: t('meta.differentes', { n: count.size }), sub: t('meta.aucune_en_double') } : null;
}

function streakFact(people) {
  const best = people.map(p => ({ p, n: bestRun(p.list) })).sort((a, b) => b.n - a.n)[0];
  return best && best.n >= 2 ? { key: 'streak', label: t('meta.plus_belle_serie'), big: `${best.p.name} ×${best.n}`, sub: t('matchs.victoires_d_affilee', { n: best.n }) } : null;
}

/** Le duel qui dure : la némésis d'un participant parmi les participants. */
function duelFact(people, matches) {
  const byCid = new Map(people.map(p => [p.cid, p]));
  let best = null;
  for (const p of people) {
    const mine = matchesOf(matches, p.cid);
    const n = nemesis(mine, p.cid);
    if (!n || n.l <= n.w || !byCid.has(n.opp)) continue;
    if (!best || n.n > best.n.n) best = { p, n, since: mine.find(m => m.opp === n.opp).date };
  }
  if (!best) return null;
  const month = new Date(best.since).toLocaleDateString(locale(), { month: 'long', timeZone: 'UTC' });
  return {
    key: 'duel', label: t('meta.nemesis'), big: `${byCid.get(best.n.opp).name} › ${best.p.name}`,
    sub: t('meta.depuis', { w: best.n.l, l: best.n.w, month }),
  };
}

const facts = (people, matches, legendName, filler) => {
  const list = [legendFact(people, legendName), streakFact(people), duelFact(people, matches)].filter(Boolean);
  return list.length < 3 ? [...list, filler] : list;
};

const podiumOf = (people) => people.slice(0, 3).map(p => ({ id: p.id, name: p.name, legend: p.legend, rank: p.rank, label: placeLabel(p.rank) }));

const badgesFor = (matches, cid, season, declared) => [...new Set([
  ...challengesFor(matches, cid, season).filter(c => c.done).map(c => c.id),
  ...(declared.get(cid)?.[season] || []),
])];

const longDate = (at) => new Date(at).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * L'affiche d'une soirée.
 * matches : knownMatches() ; legends : { idJoueur: idLégende } ;
 * declared : id du Cercle → badges d'un sceau ({ 'AAAA-MM': [id] }).
 */
export function soireeChronicle(soiree, { players = [], myName = '', matches = [], legends = {}, legendName = (id) => id, declared = new Map() } = {}) {
  const ids = circleIds(soiree, players, myName);
  // les tables de la soirée avec leurs Légendes passent devant celles déjà connues
  const known = mergeMatches(soireeMatches(soiree, ids, legends), matches);
  const season = seasonOf(soiree.date);
  const table = standings(soiree.players, soiree.results);
  const nameOf = new Map(soiree.players.map(p => [p.id, p.name]));
  const people = table.map((row, k) => {
    const cid = ids.get(row.id);
    const list = soiree.results.filter(r => r.a === row.id || r.b === row.id).sort((a, b) => a.round - b.round).map(r => {
      const first = r.a === row.id;
      const score = first ? r.score : mirror(r.score);
      const s = parseBo3(score);
      const opp = first ? r.b : r.a;
      return { round: r.round, opp, oppName: nameOf.get(opp) || opp, score, gw: s?.w || 0, gl: s?.l || 0, result: bo3Result(score) };
    });
    const prior = matchesOf(known, cid).filter(m => m.event && dayOf(m.date) < dayOf(soiree.date));
    return { id: row.id, cid, name: row.name, rank: k + 1, legend: legends[row.id] || null, list, prior };
  });
  const titles = assignTitles(people, soireeRules(soiree, people, legendName), spirit);
  const games = sum(soiree.results, r => { const s = parseBo3(r.score); return s ? s.w + s.l : 0; });
  return {
    kind: 'soiree',
    id: soiree.id,
    date: longDate(soiree.date),
    kicker: soiree.name,
    heading: t('meta.le_podium'),
    podium: podiumOf(people),
    facts: facts(people, known, legendName, { key: 'evening', label: t('meta.la_soiree'), big: t('meta.matchs', { n: soiree.results.length }), sub: t('meta.manches_jouees', { n: games }) }),
    people: people.map(p => ({ ...p, ...titles.get(p.id), badges: badgesFor(known, p.cid, season, declared) })),
    foot: t('meta.joueurs_rondes_bo3', { p: people.length, r: soiree.rounds }),
    meId: soiree.meId,
    slug: soiree.name,
    day: soiree.date,
  };
}

/** L'affiche d'une saison (un mois) : null tant que personne n'a joué. */
export function seasonChronicle(season, { players = [], matches = [], legends = {}, legendName = (id) => id, declared = new Map(), resetAt = null } = {}) {
  const rows = seasonRanking(players, matches, season, { resetAt }).filter(r => r.played);
  if (!rows.length) return null;
  const people = rows.map((row, k) => {
    const all = matchesOf(matches, row.id);
    const list = all.filter(m => seasonOf(m.date) === season);
    return { id: row.id, cid: row.id, name: row.name, rank: k + 1, legend: legends[row.id] || null, list, prior: all.filter(m => seasonOf(m.date) < season) };
  });
  const days = (p) => new Set(p.list.map(m => dayOf(m.date))).size;
  const opps = (p) => new Set(p.list.map(m => m.opp)).size;
  const faces = (p) => new Set(p.list.map(m => m.legend).filter(Boolean)).size;
  const atLeast = (n, min, line) => (n >= min ? { score: n, line: line(n) } : null);
  const rules = [
    { key: 'unbeaten', title: () => t('matchs.inarretable'), test: (p) => (allWon(p.list, 3) ? { score: p.list.length, line: t('matchs.victoires_d_affilee', { n: p.list.length }) } : null) },
    { key: 'streak', title: () => t('meta.en_feu'), test: (p) => atLeast(bestRun(p.list), 3, n => t('matchs.victoires_d_affilee', { n })) },
    firstWinRule,
    {
      key: 'revenge', title: () => t('meta.la_revanche'),
      test: (p) => (challengesFor(matches, p.cid, season).some(c => c.id === 'revenge' && c.done) ? { score: 1, line: t('meta.a_battu_sa_nemesis') } : null),
    },
    { key: 'regular', title: () => t('meta.le_plus_fidele'), test: (p) => atLeast(days(p), 2, n => t('meta.jours_de_jeu', { n })) },
    { key: 'table', title: () => t('matchs.tour_de_table'), test: (p) => atLeast(opps(p), 3, n => t('meta.adversaires_affrontes', { n })) },
    { key: 'faces', title: () => t('meta.tous_les_visages'), test: (p) => atLeast(faces(p), 2, n => t('meta.legendes_jouees', { n })) },
    uniqueLegendRule(people, legendName),
  ];
  const titles = assignTitles(people, rules, (p) => ({
    key: 'spirit', title: t('meta.l_esprit_de_la_saison'), line: p.list.length > 1 ? t('meta.matchs_joues', { n: p.list.length }) : t('meta.1_match_joue'),
  }));
  const total = Math.round(sum(people, p => p.list.length) / 2);
  const label = seasonLabel(season);
  return {
    kind: 'season',
    id: `season:${season}`,
    season,
    date: label,
    kicker: t('meta.saison', { month: label }),
    heading: t('meta.le_podium'),
    podium: podiumOf(people),
    facts: facts(people, matches, legendName, { key: 'evening', label: t('meta.la_saison'), big: t('meta.joueurs', { n: people.length }), sub: t('meta.au_classement') }),
    people: people.map(p => ({ ...p, ...titles.get(p.id), badges: badgesFor(matches, p.cid, season, declared) })),
    foot: total > 1 ? t('meta.joueurs_matchs', { p: people.length, n: total }) : t('meta.joueurs_2', { p: people.length }),
    meId: ME_ID,
    slug: season,
    day: null,
  };
}

function bestMatch(model, me) {
  if (model.kind === 'season') {
    const rank = new Map(model.people.map(p => [p.cid, p]));
    const pool = me.list.filter(m => m.result === 'win' && rank.has(m.opp)).sort((a, b) => rank.get(a.opp).rank - rank.get(b.opp).rank);
    return pool[0] ? t('meta.ta_victoire_contre', { opp: rank.get(pool[0].opp).name }) : null;
  }
  const rank = new Map(model.people.map(p => [p.id, p.rank]));
  const byRank = (list) => [...list].sort((a, b) => rank.get(a.opp) - rank.get(b.opp))[0];
  const won = byRank(me.list.filter(m => m.result === 'win'));
  if (won) return t('meta.contre_ronde_victoire', { opp: won.oppName, r: won.round + 1, score: won.score });
  const close = byRank(me.list.filter(m => m.gw + m.gl === 3));
  if (close) return t('meta.contre_ronde_tu_l_emmenes_jusqu', { opp: close.oppName, r: close.round + 1 });
  const top = byRank(me.list);
  return top ? t('meta.contre_ronde_ta_table_la_plus', { opp: top.oppName, r: top.round + 1 }) : null;
}

/** Les manches gagnées de la soirée archivée précédant `soiree` où `name` jouait, ou null. */
export function previousGames(soiree, soirees, name) {
  const before = (soirees || []).filter(s => s.id !== soiree.id && s.date < soiree.date).sort((a, b) => b.date - a.date);
  for (const s of before) {
    const p = s.players.find(x => (name === null ? x.id === s.meId : normName(x.name) === normName(name)));
    if (!p || !s.results.some(r => r.a === p.id || r.b === p.id)) continue; // inscrit sans jouer
    return sum(s.results, r => {
      const sc = parseBo3(r.score);
      if (!sc) return 0;
      if (r.a === p.id) return sc.w;
      return r.b === p.id ? sc.l : 0;
    });
  }
  return null;
}

/**
 * « Ma soirée » / « Ma saison » du joueur `id` de l'affiche : trois chiffres
 * jamais nuls, ma meilleure partie, mes badges. null s'il n'y était pas.
 * previous : manches (soirée) ou victoires (saison) de la fois d'avant.
 */
export function personalChronicle(model, id = model.meId, { previous = null } = {}) {
  const me = model.people.find(p => p.id === id);
  if (!me) return null;
  const season = model.kind === 'season';
  const wins = me.list.filter(m => m.result === 'win').length;
  const opponents = new Set(me.list.map(m => m.opp)).size;
  const opp = { big: String(opponents), small: t('meta.adversaires_affrontes_2') };
  const cells = [];
  if (season) {
    const prevWins = previous ?? me.prior.filter(m => seasonOf(m.date) === previousSeason(model.season) && m.result === 'win').length;
    const hadPrevious = previous !== null || me.prior.some(m => seasonOf(m.date) === previousSeason(model.season));
    cells.push(wins ? { big: String(wins), small: t('meta.matchs_gagnes') } : opp);
    cells.push({ big: String(new Set(me.list.map(m => dayOf(m.date))).size), small: t('meta.jours_de_jeu_2') });
    if (hadPrevious && wins > prevWins) cells.push({ big: `+${wins - prevWins}`, small: t('meta.victoires_de_plus_que_le_mois') });
    else cells.push(wins ? opp : { big: String(me.list.length), small: t('meta.matchs_joues_2') });
  } else {
    const games = sum(me.list, m => m.gw);
    const played = sum(me.list, m => m.gw + m.gl);
    const rounds = Math.max(...model.people.map(p => p.list.length), me.list.length);
    cells.push(games ? { big: String(games), small: t('meta.manches_gagnees') } : opp);
    cells.push({ big: `${me.list.length}/${rounds}`, small: t('meta.rondes_jouees_2') });
    if (previous !== null && games > previous) cells.push({ big: `+${games - previous}`, small: t('meta.manches_de_plus_que_la_derniere') });
    else if (wins) cells.push({ big: String(wins), small: t('meta.matchs_gagnes') });
    else cells.push(games ? opp : { big: String(played), small: t('meta.manches_disputees') });
  }
  return {
    kind: model.kind,
    date: model.date,
    kicker: season ? t('meta.ma_saison', { name: me.name }) : t('meta.ma_soiree', { name: me.name }),
    heading: me.title,
    legend: me.legend,
    cells,
    best: bestMatch(model, me),
    badges: me.badges,
    foot: model.kicker,
    slug: `${model.slug}-${me.name}`,
    day: model.day,
  };
}

/** chronique-<slug>-<AAAA-MM-JJ>.png */
export function chronicleFileName(model, now = Date.now()) {
  const slug = String(model.slug || 'soiree').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'soiree';
  return `chronique-${slug}-${dayOf(model.day || now)}.png`;
}
