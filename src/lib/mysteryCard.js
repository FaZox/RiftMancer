// @ts-check
/**
 * « Carte mystère » : une carte par jour à deviner en six essais, d'après un morceau d'illustration qui
 * s'agrandit et des indices comparés à la réponse. Tout est local : aucune requête, aucune synchro.
 */
import { localDay } from './collectionStats.js';

export const MAX_TRIES = 6;
export const MYSTERY_KEY = 'rf_mystery';
/** Largeur de l'illustration visible (part de la largeur de la carte) après 0, 1, 2… essais. */
export const REVEAL = [0.16, 0.22, 0.3, 0.4, 0.5, 0.6];

/** Position de l'illustration : une fenêtre carrée centrée sur le dessin, large de `r` fois la carte. */
export const artTransform = (r) => `translate(${50 - 50 / r}%, ${(50 - 40.6 / r) / 1.4}%) scale(${1 / r})`;

/** Prévenu quand une partie avance (l'accueil Jeux affiche l'état du jour). */
export const MYSTERY_CHANGED = 'rf:mystery';

const TYPES = new Set(['unit', 'spell', 'gear']);
export const cardName = (c) => c?.nameEn || c?.name || '';
const sameCard = (a, b) => a.id === b.id || (!!a.oracle && a.oracle === b.oracle) || (!!cardName(a) && cardName(a) === cardName(b));

/** Cartes possibles : unités, sorts et équipements, une seule impression par carte, ordre stable. */
export function mysteryPool(cards, isBase = (_c) => true) {
  const seen = new Set();
  const out = [];
  for (const c of [...(cards || [])].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const name = cardName(c);
    if (!TYPES.has(c.type) || !name || !isBase(c) || seen.has(name)) continue;
    seen.add(name);
    out.push(c);
  }
  return out;
}

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}

/** Carte du jour (jour local) : la même pour tous ceux qui ont le même catalogue. */
export function cardOfDay(pool, day) {
  return pool.length ? pool[hash(`riftmancer:${day}`) % pool.length] : null;
}

const domainsOf = (c) => [...(c.domains || (c.domain ? [c.domain] : []))].sort();
const numberHint = (guess, answer) => {
  const g = guess ?? null; const a = answer ?? null;
  if (g === a) return 'same';
  if (g == null || a == null) return 'no';
  return a > g ? 'up' : 'down';
};

/** Indices d'un essai : 'same' | 'part' (un domaine commun) | 'no' | 'up' / 'down' (la réponse est plus haute / basse). */
export function compareCards(guess, answer) {
  const g = domainsOf(guess); const a = domainsOf(answer);
  return {
    correct: sameCard(guess, answer),
    set: guess.set === answer.set ? 'same' : 'no',
    type: guess.type === answer.type ? 'same' : 'no',
    domain: g.join() === a.join() ? 'same' : g.some(d => a.includes(d)) ? 'part' : 'no',
    rarity: guess.rarity === answer.rarity ? 'same' : 'no',
    energy: numberHint(guess.energy, answer.energy),
    might: numberHint(guess.might, answer.might),
  };
}

const EMPTY = { day: '', cardId: null, guesses: [], done: null, stats: { played: 0, won: 0, streak: 0, best: 0, lastWin: '' } };

/** État enregistré, remis à zéro (statistiques gardées) quand le jour change. La carte du jour est figée au premier affichage. */
export function readMystery(pool, now = Date.now(), storage = globalThis.localStorage) {
  let s = null;
  try { s = JSON.parse(storage?.getItem(MYSTERY_KEY) || 'null'); } catch { /* illisible : on repart de zéro */ }
  const stats = { ...EMPTY.stats, ...(s?.stats || {}) };
  const day = localDay(now);
  const known = s?.day === day && Array.isArray(s.guesses) && pool.some(c => c.id === s.cardId);
  if (known) return { ...s, stats };
  return { day, cardId: cardOfDay(pool, day)?.id || null, guesses: [], done: null, stats };
}

export function writeMystery(state, storage = globalThis.localStorage) {
  try { storage?.setItem(MYSTERY_KEY, JSON.stringify(state)); } catch { /* stockage plein : partie non gardée */ }
  globalThis.dispatchEvent?.(new Event(MYSTERY_CHANGED));
}

const dayBefore = (day) => { const [y, m, d] = day.split('-').map(Number); return localDay(new Date(y, m - 1, d - 1, 12).getTime()); };

/** Série en cours : elle tombe si ni aujourd'hui ni hier n'a été gagné. */
export const currentStreak = (state) => {
  const { streak, lastWin } = state.stats;
  return lastWin === state.day || lastWin === dayBefore(state.day) ? streak : 0;
};

/** Joue une carte → nouvel état (inchangé si la partie est finie ou la carte déjà proposée). */
export function playGuess(state, guess, answer) {
  if (state.done || !guess || !answer || state.guesses.includes(guess.id)) return state;
  const guesses = [...state.guesses, guess.id];
  const won = sameCard(guess, answer);
  if (!won && guesses.length < MAX_TRIES) return { ...state, guesses };
  const streak = won ? currentStreak(state) + 1 : 0;
  return {
    ...state, guesses, done: won ? 'won' : 'lost',
    stats: {
      played: state.stats.played + 1, won: state.stats.won + (won ? 1 : 0), streak,
      best: Math.max(state.stats.best, streak), lastWin: won ? state.day : state.stats.lastWin,
    },
  };
}

const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ');

/** Propositions pour une saisie : début de nom d'abord. `nameOf` donne le nom affiché ; le nom anglais marche aussi. */
export function suggest(pool, query, { nameOf = cardName, exclude = [], max = 8 } = {}) {
  const q = fold(query).trim();
  if (q.length < 2) return [];
  const hits = [];
  for (const c of pool) {
    if (exclude.includes(c.id)) continue;
    const names = [fold(nameOf(c)), fold(cardName(c))];
    const rank = names.some(n => n.startsWith(q)) ? 0 : names.some(n => n.includes(` ${q}`)) ? 1 : names.some(n => n.includes(q)) ? 2 : -1;
    if (rank >= 0) hits.push({ c, rank });
  }
  return hits.sort((a, b) => a.rank - b.rank).slice(0, max).map(h => h.c);
}

const SQUARE = { same: '🟩', part: '🟨', no: '⬛', up: '🔼', down: '🔽' };
/** Résultat à partager, sans dévoiler la carte. */
export function shareText(state, guesses, answer, title) {
  const rows = guesses.map(g => {
    const h = compareCards(g, answer);
    return h.correct ? '🟩'.repeat(6) : [h.set, h.type, h.domain, h.rarity, h.energy, h.might].map(v => SQUARE[v]).join('');
  });
  return [`${title} ${state.day} · ${state.done === 'won' ? guesses.length : 'X'}/${MAX_TRIES}`, ...rows].join('\n');
}
