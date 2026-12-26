// @ts-check
/**
 * Coach de deck (L5) : le deck joue-t-il bien ses premiers tours ?
 * Lit les coûts en énergie seulement, jamais les textes des cartes ni la Puissance.
 * L'énergie suit `energyAt` (celle de celui qui commence) ; tout le monde pioche à chaque tour.
 * Pur et déterministe (graine fixe).
 */
import { atLeast, cardsSeenByTurn } from './probability.js';
import { newHand, drawCard, expandLibrary } from './handSim.js';
import { autoMulligan, seededRand } from './handStats.js';
import { energyAt } from './limitedDeck.js';
import { RULES, cardKey, fitsLegend, isSignature, banStatus } from './deckRules.js';

export const TURNS = 5;
export const STUCK = { rate: 0.5, seen: 50, max: 3 };
const MIN_GAIN = 0.01;
const CANDIDATES = 12;

const costOfCard = (card) => card?.energy ?? 0;
const costFn = (getCard) => (id) => costOfCard(getCard(id));
const isToken = (c) => c.type === 'token' || (c.superTypes || []).some((s) => /token/i.test(s));
const mainSlots = (deck) => (deck.cards || []).filter((s) => s.zone === 'main');

/** Taille, coût moyen, courbe (0…7+) et types du deck principal. */
export function deckProfile(deck, getCard) {
  const curve = Array(8).fill(0);
  /** @type {Record<string, number>} */
  const types = {};
  let size = 0, sum = 0;
  for (const s of mainSlots(deck)) {
    const c = getCard(s.cardId);
    if (!c) continue;
    const cost = costOfCard(c);
    curve[Math.min(7, Math.max(0, cost))] += s.quantity;
    types[c.type] = (types[c.type] || 0) + s.quantity;
    size += s.quantity;
    sum += cost * s.quantity;
  }
  return { size, avg: size ? sum / size : 0, curve, types };
}

/** Chance d'avoir vu au moins une carte payable avec l'énergie de chaque tour. */
export function playableOdds(deck, getCard, { turns = 6 } = {}) {
  const costs = expandLibrary(deck).map(costFn(getCard));
  return Array.from({ length: turns }, (_, i) => {
    const turn = i + 1;
    const energy = energyAt(turn);
    const playable = costs.filter((c) => c <= energy).length;
    const p = costs.length ? atLeast(1, costs.length, playable, Math.min(costs.length, cardsSeenByTurn(turn))) : 0;
    return { turn, energy, p };
  });
}

/**
 * N parties : mulligan automatique, puis à chaque tour piocher et jouer la carte payable
 * la plus chère tant qu'il reste de l'énergie.
 */
export function simulateCurve(deck, getCard, { n = 1000, turns = TURNS, seed = 1 } = {}) {
  const costOf = costFn(getCard);
  const rand = seededRand(seed);
  const spent = Array(turns).fill(0);
  /** @type {Map<string, { seen: number, held: number }>} */
  const cards = new Map();
  const tally = (id) => {
    let row = cards.get(id);
    if (!row) { row = { seen: 0, held: 0 }; cards.set(id, row); }
    return row;
  };
  const games = expandLibrary(deck).length ? n : 0;
  let empty = 0;
  for (let i = 0; i < games; i++) {
    let state = autoMulligan(newHand(deck, { rand }), costOf);
    // vues = la main après mulligan, puis chaque pioche
    for (const id of state.hand) tally(id).seen++;
    const hand = [...state.hand];
    for (let t = 0; t < turns; t++) {
      if (state.library.length) {
        state = drawCard(state);
        const id = state.hand[state.hand.length - 1];
        tally(id).seen++;
        hand.push(id);
      }
      let energy = energyAt(t + 1);
      for (;;) {
        let best = -1;
        for (let k = 0; k < hand.length; k++) {
          const c = costOf(hand[k]);
          // coût 0 : joué aussi, il ne reste pas « bloqué »
          if (c <= energy && (best < 0 || c > costOf(hand[best]))) best = k;
        }
        if (best < 0) break;
        const c = costOf(hand[best]);
        energy -= c;
        spent[t] += c;
        hand.splice(best, 1);
      }
    }
    for (const id of hand) tally(id).held++;
    if (!hand.length) empty++;
  }
  const mean = spent.map((v) => (games ? v / games : 0));
  let available = 0;
  for (let t = 1; t <= turns; t++) available += energyAt(t);
  const usedRate = available ? mean.reduce((a, b) => a + b, 0) / available : 0;
  const stuck = [...cards]
    .map(([cardId, r]) => ({ cardId, seen: r.seen, rate: r.seen ? r.held / r.seen : 0 }))
    .filter((r) => r.rate >= STUCK.rate && r.seen >= STUCK.seen)
    .sort((a, b) => b.rate - a.rate || b.seen - a.seen)
    .slice(0, STUCK.max);
  return { spent: mean, usedRate, stuck, emptyRate: games ? empty / games : 0 };
}

/** Le deck avec un exemplaire de `from` remplacé par `to` ; l'ancien n'est pas modifié. */
export function applySwap(deck, { from, to, qty = 1 }) {
  let left = qty;
  const cards = [];
  for (const s of deck.cards || []) {
    if (s.zone === 'main' && s.cardId === from && left > 0) {
      const take = Math.min(left, s.quantity);
      left -= take;
      if (s.quantity > take) cards.push({ ...s, quantity: s.quantity - take });
    } else cards.push({ ...s });
  }
  const added = qty - left;
  if (!added) return { ...deck, cards };
  const slot = cards.find((s) => s.zone === 'main' && s.cardId === to);
  if (slot) slot.quantity += added;
  else cards.push({ cardId: to, zone: 'main', quantity: added });
  return { ...deck, cards };
}

/**
 * Échanges (1 à 3 exemplaires) qui font dépenser plus d'énergie, à partir des cartes bloquées.
 * `candidates` : cartes dont le joueur a un exemplaire libre. `limitOf` : copies permises.
 * `freeOf` : exemplaires libres de cette carte (même `cardKey`).
 * @param {any} deck
 * @param {(id: string) => any} getCard
 * @param {{ candidates?: any[], limitOf?: (card: any) => number, max?: number, n?: number, seed?: number, freeOf?: (card: any) => number }} [opts]
 */
export function suggestSwaps(deck, getCard, { candidates = [], limitOf = () => RULES.maxCopies, freeOf = () => 1, max = 3, n = 1000, seed = 1 } = {}) {
  const legend = deck.legendId ? getCard(deck.legendId) : null;
  const base = simulateCurve(deck, getCard, { n, seed });
  const copies = new Map();
  for (const s of deck.cards || []) {
    const c = getCard(s.cardId);
    if (c && (s.zone === 'main' || s.zone === 'side')) copies.set(cardKey(c), (copies.get(cardKey(c)) || 0) + s.quantity);
  }
  const room = (c) => Math.min(RULES.maxCopies, limitOf(c)) - (copies.get(cardKey(c)) || 0);
  const usable = new Map();
  for (const c of candidates) {
    if (!c || isToken(c) || isSignature(c) || !fitsLegend(c, legend)) continue;
    if (banStatus(c, undefined, deck.format || 'standard')?.banned) continue;
    const key = cardKey(c);
    if (room(c) < 1 || freeOf(c) < 1) continue;
    if (!usable.has(key)) usable.set(key, c);
  }
  const out = [];
  const used = new Set();
  // seconde graine : confirme que le gain ne vient pas du hasard de la première
  let baseCheck = null;
  for (const { cardId: from } of base.stuck) {
    const orig = getCard(from);
    // le champion choisi reste en zone de champion : on n'y touche pas
    if (!orig || from === deck.championId) continue;
    const cost = costOfCard(orig);
    const pool = [...usable.values()]
      .filter((c) => c.type === orig.type && costOfCard(c) < cost && !used.has(cardKey(c)) && cardKey(c) !== cardKey(orig))
      .sort((a, b) => costOfCard(b) - costOfCard(a) || String(a.id).localeCompare(String(b.id)))
      .slice(0, CANDIDATES);
    const inDeck = mainSlots(deck).filter((s) => s.cardId === from).reduce((a, s) => a + s.quantity, 0);
    let best = null;
    for (const c of pool) {
      const qty = Math.min(inDeck, freeOf(c), room(c), RULES.maxCopies);
      const after = simulateCurve(applySwap(deck, { from, to: c.id, qty }), getCard, { n, seed }).usedRate;
      if (after - base.usedRate >= MIN_GAIN && (!best || after > best.after)) best = { from, to: c.id, qty, before: base.usedRate, after };
    }
    if (best) {
      baseCheck ??= simulateCurve(deck, getCard, { n, seed: seed + 1 }).usedRate;
      const again = simulateCurve(applySwap(deck, best), getCard, { n, seed: seed + 1 }).usedRate;
      if ((best.after - best.before + again - baseCheck) / 2 >= MIN_GAIN) { out.push(best); used.add(cardKey(getCard(best.to))); }
    }
    if (out.length >= max) break;
  }
  return out;
}
