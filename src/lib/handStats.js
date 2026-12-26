// @ts-check
/**
 * Statistiques de mains (PLAN-10-SUR-10 L11) : N tirages avec `handSim`.
 * Pur et déterministe quand on passe une graine (`seededRand`).
 * « Avec mulligan » : stratégie simple et fixe — si la main n'a aucune carte de
 * coût ≤ LOW_COST, on remplace (au plus `game.mulliganMax`) les cartes les plus chères.
 */
import { GAME } from './probability.js';
import { newHand, mulligan, drawCard } from './handSim.js';

export const LOW_COST = 2;
export const DEFAULT_HANDS = 1000;

/** Générateur pseudo-aléatoire (mulberry32) : même graine → même suite. */
export function seededRand(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mulligan automatique : sans carte bon marché, on renvoie les cartes les plus chères. */
export function autoMulligan(state, costOf, { game = GAME } = /** @type {any} */ ({})) {
  const costs = state.hand.map(costOf);
  if (costs.some(c => c <= LOW_COST)) return state;
  const order = costs.map((c, i) => [c, i]).sort((a, b) => b[0] - a[0]).slice(0, game.mulliganMax).map(x => x[1]);
  return mulligan(state, order, { game });
}

const avg = (list) => (list.length ? list.reduce((s, x) => s + x, 0) / list.length : 0);

/**
 * @param {any} deck  deck de l'app ({ cards, championId })
 * @param {{ n?: number, rand?: () => number, costOf?: (id: string) => number, keyCards?: string[], turn?: number, onThePlay?: boolean, game?: any }} [opts]
 * opts.n:            nombre de mains (1 000 par défaut)
 * opts.rand:   générateur (graine fixe pour les tests)
 * opts.costOf:  coût d'une carte (énergie ; 0 si inconnu)
 * opts.keyCards:   cartes clés dont on veut la probabilité au tour `turn`
 * opts.turn:         tour pour les cartes clés (3 par défaut)
 * opts.onThePlay:   le premier joueur ne pioche pas au tour 1
 * opts.game:
 */
export function simulateHands(deck, { n = DEFAULT_HANDS, rand = Math.random, costOf = () => 0, keyCards = [], turn = 3, onThePlay = false, game = GAME } = /** @type {any} */ ({})) {
  const draws = Math.max(0, turn - (onThePlay ? 1 : 0));
  const hist = {};
  const costs = [];
  let low = 0, lowMull = 0;
  const key = { plain: new Map(keyCards.map(id => [id, 0])), mull: new Map(keyCards.map(id => [id, 0])) };
  for (let i = 0; i < n; i++) {
    const start = newHand(deck, { rand, game });
    const mean = avg(start.hand.map(costOf));
    costs.push(mean);
    const bucket = String(Math.min(6, Math.round(mean)));
    hist[bucket] = (hist[bucket] || 0) + 1;
    const kept = autoMulligan(start, costOf, { game });
    if (start.hand.some(id => costOf(id) <= LOW_COST)) low++;
    if (kept.hand.some(id => costOf(id) <= LOW_COST)) lowMull++;
    if (keyCards.length) {
      for (const [mode, state] of [['plain', start], ['mull', kept]]) {
        let s = state;
        for (let d = 0; d < draws; d++) s = drawCard(s);
        for (const id of keyCards) if (s.hand.includes(id)) key[mode].set(id, key[mode].get(id) + 1);
      }
    }
  }
  const p = (k) => (n ? k / n : 0);
  return {
    n,
    avgCost: avg(costs),
    costHistogram: Object.fromEntries(Object.entries(hist).map(([k, v]) => [k, p(v)])),
    lowCost: { plain: p(low), mulligan: p(lowMull) },
    keyCards: keyCards.map(id => ({ id, plain: p(key.plain.get(id)), mulligan: p(key.mull.get(id)) })),
    turn,
  };
}
