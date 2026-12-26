// @ts-check
/**
 * Tournoi scellé d'entraînement : règles du format, deck proposé, tirage gardé sur l'appareil.
 * Règles : Tournament Rules de Riot, section 602.4.a (révision du 09/10/2026, texte repris sur https://riftbound.gg/tournament-rules/) :
 * 6 boosters ; deck principal d'au moins 25 cartes, sans limite d'exemplaires ; trois domaines, ou un domaine en plus de ceux de
 * la Légende ; Légende et champion facultatifs (sans Légende, une carte de plus au premier tour) ; runes de base fournies ;
 * champs de bataille du tirage ou vierges ; cartes bannies en construit autorisées.
 * Le deck a la même forme que ceux de l'éditeur ({ legendId, championId, cards }) pour réutiliser handSim, mais n'est jamais enregistré avec eux.
 */
import { cardDomains } from './deckRules.js';
import { drawCard } from './handSim.js';

export const LIMITED = { packs: 6, mainMin: 25, runes: 12, battlefields: 3, domains: 3 };
export const DOMAINS = ['fury', 'calm', 'mind', 'body', 'chaos', 'order'];
const MAIN_TYPES = new Set(['unit', 'spell', 'gear']);

export const isMain = (c) => MAIN_TYPES.has(c?.type) && !(c.superTypes || []).some(s => /token/i.test(s));
export const isChampion = (c) => c?.type === 'unit' && (c.superTypes || []).includes('champion');
export const emptyDeck = () => ({ legendId: null, championId: null, cards: [], runes: {} });

/** Réserve : exemplaires tirés par carte, jetons et runes écartés. Map id → n. */
export function poolOf(packs, getCard) {
  const out = new Map();
  for (const { id } of packs.flat()) {
    const c = getCard(id);
    if (c && (isMain(c) || c.type === 'legend' || c.type === 'battlefield')) out.set(id, (out.get(id) || 0) + 1);
  }
  return out;
}

export const countIn = (deck, id) => deck.cards.find(s => s.cardId === id)?.quantity || 0;
export const mainCount = (deck) => deck.cards.reduce((n, s) => n + (s.zone === 'main' ? s.quantity : 0), 0);

/** Change le nombre d'exemplaires d'une carte, borné par la réserve ; une carte retirée n'est plus champion. */
export function setCount(deck, card, n, have) {
  const max = card.type === 'battlefield' ? Math.min(1, have) : have;
  const quantity = Math.max(0, Math.min(max, n));
  const zone = card.type === 'battlefield' ? 'battlefield' : 'main';
  if (zone === 'battlefield' && quantity && !countIn(deck, card.id) && deck.cards.filter(s => s.zone === zone).length >= LIMITED.battlefields) return deck;
  const exists = deck.cards.some(s => s.cardId === card.id);
  const cards = !exists && quantity ? [...deck.cards, { cardId: card.id, zone, quantity }]
    : deck.cards.map(s => (s.cardId === card.id ? { ...s, quantity } : s)).filter(s => s.quantity > 0);
  return { ...deck, cards, championId: !quantity && deck.championId === card.id ? null : deck.championId };
}

/** Domaines du deck : ceux de la Légende et des cartes du deck principal. */
export function deckDomains(deck, getCard) {
  const set = new Set(cardDomains(getCard(deck.legendId)));
  for (const s of deck.cards) if (s.zone === 'main') for (const d of cardDomains(getCard(s.cardId))) set.add(d);
  return DOMAINS.filter(d => set.has(d));
}

export const runeTotal = (deck) => Object.values(deck.runes || {}).reduce((a, b) => a + b, 0);

/** Répartit les 12 runes selon le coût en puissance des cartes, au moins une par domaine utilisé. */
export function autoRunes(deck, getCard) {
  const domains = deckDomains(deck, getCard);
  if (!domains.length) return {};
  const weight = Object.fromEntries(domains.map(d => [d, 0]));
  for (const s of deck.cards) {
    const c = getCard(s.cardId);
    const ds = s.zone === 'main' ? cardDomains(c) : [];
    for (const d of ds) weight[d] += (s.quantity * (1 + (Number(c.power) || 0))) / ds.length;
  }
  const total = Object.values(weight).reduce((a, b) => a + b, 0) || 1;
  const free = Math.max(0, LIMITED.runes - domains.length);
  const share = domains.map(d => ({ d, x: (weight[d] / total) * free }));
  const runes = Object.fromEntries(share.map(({ d, x }) => [d, 1 + Math.floor(x)]));
  const left = LIMITED.runes - Object.values(runes).reduce((a, b) => a + b, 0);
  share.sort((a, b) => (b.x % 1) - (a.x % 1) || weight[b.d] - weight[a.d]);
  for (let i = 0; i < left; i++) runes[share[i % share.length].d]++;
  return runes;
}

/** Contrôle du deck : { ok, main, domains, runes, blanks, issues: [{ code, n?, max?, domain? }] }. */
export function checkLimited(deck, getCard) {
  const main = mainCount(deck);
  const domains = deckDomains(deck, getCard);
  const runes = runeTotal(deck);
  /** @type {{ code: string, n?: number, max?: number, domain?: string }[]} */
  const issues = [];
  if (main < LIMITED.mainMin) issues.push({ code: 'main', n: LIMITED.mainMin - main });
  if (domains.length > LIMITED.domains) issues.push({ code: 'domains', n: domains.length, max: LIMITED.domains });
  if (runes !== LIMITED.runes) issues.push({ code: 'runes', n: runes, max: LIMITED.runes });
  for (const d of Object.keys(deck.runes || {})) if (deck.runes[d] > 0 && !domains.includes(d)) issues.push({ code: 'runeOut', domain: d });
  const blanks = LIMITED.battlefields - deck.cards.filter(s => s.zone === 'battlefield').length;
  return { ok: !issues.length, main, domains, runes, blanks, issues };
}

const VALUE = { common: 1, uncommon: 1.35, rare: 1.9, epic: 2.4 };
const cardValue = (c) => (VALUE[c.rarity] || 2) + (c.type === 'unit' ? 0.35 : 0) + (isChampion(c) ? 0.2 : 0) - ((c.energy ?? 0) >= 6 ? 0.35 : 0);

/** Les 25 meilleures cartes jouables dans ces domaines, avec une courbe tenable (au plus 5 cartes à 6 ou plus, 9 sorts et équipements). */
function bestMain(copies, allowed) {
  const pick = [];
  const spare = [];
  let heavy = 0; let other = 0;
  for (const c of copies) {
    if (!cardDomains(c).every(d => allowed.has(d))) continue;
    const isHeavy = (c.energy ?? 0) >= 6; const isOther = c.type !== 'unit';
    if (pick.length < LIMITED.mainMin && !(isHeavy && heavy >= 5) && !(isOther && other >= 9)) {
      pick.push(c); heavy += isHeavy ? 1 : 0; other += isOther ? 1 : 0;
    } else spare.push(c);
  }
  while (pick.length < LIMITED.mainMin && spare.length) pick.push(spare.shift());
  return pick;
}

/** Deck proposé : essaie chaque Légende tirée avec chaque troisième domaine, et les trios sans Légende ; garde le plus fort. */
export function suggestDeck(pool, getCard) {
  const cards = [...pool].map(([id, n]) => ({ c: getCard(id), n })).filter(x => x.c);
  const copies = cards.filter(x => isMain(x.c)).flatMap(x => Array(x.n).fill(x.c))
    .sort((a, b) => cardValue(b) - cardValue(a) || (a.energy ?? 0) - (b.energy ?? 0) || (a.id < b.id ? -1 : 1));
  const plans = [];
  for (const { c } of cards.filter(x => x.c.type === 'legend')) {
    const own = cardDomains(c);
    for (const d of DOMAINS) if (!own.includes(d)) plans.push({ legend: c, allowed: new Set([...own, d]) });
  }
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) for (let k = j + 1; k < 6; k++) plans.push({ legend: null, allowed: new Set([DOMAINS[i], DOMAINS[j], DOMAINS[k]]) });
  let best = null;
  for (const p of plans) {
    const main = bestMain(copies, p.allowed);
    const score = main.reduce((s, c) => s + cardValue(c), 0) + (p.legend ? 3 : 0);
    if (!best || score > best.score) best = { ...p, main, score };
  }
  let deck = emptyDeck();
  if (!best) return deck;
  deck.legendId = best.legend?.id || null;
  for (const c of best.main) deck = setCount(deck, c, countIn(deck, c.id) + 1, pool.get(c.id));
  for (const { c, n } of cards.filter(x => x.c.type === 'battlefield')) deck = setCount(deck, c, 1, n);
  deck.championId = best.main.find(isChampion)?.id || null;
  return { ...deck, runes: autoRunes(deck, getCard) };
}

/** Tour suivant : une carte, et une de plus au premier tour d'un deck sans Légende. */
export function nextTurn(state, hasLegend) {
  const first = drawCard(state);
  return state.turn === 0 && !hasLegend ? { ...drawCard(first), turn: 1 } : first;
}

/** Énergie disponible au tour n pour celui qui commence : deux runes de plus par tour. */
export const energyAt = (turn) => Math.min(LIMITED.runes, 2 * turn);

// ---- Tirage en cours, sur cet appareil seulement
export const RUN_KEY = 'rf_limited_run';
export function readRun(getCard, store = globalThis.localStorage) {
  try {
    const run = JSON.parse(store.getItem(RUN_KEY) || 'null');
    if (run?.v !== 1 || !Array.isArray(run.packs) || run.packs.length !== LIMITED.packs || !Array.isArray(run.deck?.cards)) return null;
    return run.packs.flat().every(c => getCard(c.id)) ? run : null; // catalogue changé : tirage abandonné
  } catch { return null; }
}
export function writeRun(run, store = globalThis.localStorage) {
  try { store.setItem(RUN_KEY, JSON.stringify({ v: 1, ...run })); } catch { /* stockage plein : la partie continue sans reprise */ }
}
