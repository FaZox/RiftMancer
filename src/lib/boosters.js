// @ts-check
/**
 * Boosters virtuels : composition et chances par extension, tirage pur à graine (même code → mêmes cartes).
 * Rien n'est écrit ici : ni collection, ni synchro.
 *
 * Emplacements (pages officielles de Riot, lues le 24/12/2026) : 7 communes, 3 peu communes, 1 brillante,
 * 2 rares ou mieux, 1 jeton ou rune.
 *   OGN https://playriftbound.com/en-us/news/announcements/collectability-in-riftbound-origins/
 *   UNL https://playriftbound.com/en-us/news/announcements/the-unleashed-overview/
 *   VEN https://playriftbound.com/en-us/news/announcements/the-vendetta-overview/
 *   RAD https://playriftbound.com/en-us/news/announcements/the-radiance-overview/ (une seule des deux rares peut être spéciale)
 *   SFD : aucune page officielle trouvée, relevés de https://tcgodds.pages.dev/riftbound/spiritforged/pull-rates/
 * Chances : Riot n'en publie que pour OGN et pour les Ultimes (UNL « < 0,1 % », RAD « 0,025 % ») ; les autres sont des
 * relevés de joueurs (https://tcgtalk.com/guides/<extension>-riftbound-pull-rates-box-opening) : `official: false`.
 * Jamais publiés, donc estimés ici (ESTIMATED) : le contenu de la brillante et le partage jeton / rune.
 */
import { isBaseCard } from './catalog.js';
import { seededRand } from './handStats.js';

const OFFICIAL = 'https://playriftbound.com/en-us/news/announcements/';
const GUIDE = (set) => `https://tcgtalk.com/guides/${set}-riftbound-pull-rates-box-opening`;
const PER_BOX = 1 / 24;

/**
 * `rates` : nombre moyen par booster. `signedShare` : part des hors-série qui sont signées (Origins : une sur dix, officiel).
 * `wild` : emplacements qui acceptent les cartes spéciales ; `rares` : emplacements limités à rare ou épique.
 */
export const BOOSTER_SETS = {
  OGN: { rares: 0, wild: 2, slotsOfficial: true, source: `${OFFICIAL}collectability-in-riftbound-origins/`,
    rates: { epic: 0.25, alt: 2 * PER_BOX, over: PER_BOX / 3 }, official: ['epic', 'alt', 'over', 'signed'] },
  SFD: { rares: 0, wild: 2, slotsOfficial: false, source: 'https://tcgodds.pages.dev/riftbound/spiritforged/pull-rates/',
    rates: { epic: 0.25, alt: 2.5 * PER_BOX, over: PER_BOX / 2.5 }, official: [] },
  UNL: { rares: 0, wild: 2, slotsOfficial: true, source: `${OFFICIAL}the-unleashed-overview/`, ratesSource: GUIDE('unleashed'),
    rates: { epic: 0.27, alt: 0.1, over: 0.017, ultimate: 0.0005 }, ultimate: /baron nashor/i, official: [] },
  VEN: { rares: 0, wild: 2, slotsOfficial: true, source: `${OFFICIAL}the-vendetta-overview/`, ratesSource: GUIDE('vendetta'),
    rates: { epic: 0.27, alt: 0.09, over: 0.02 }, official: [] },
  RAD: { rares: 1, wild: 1, slotsOfficial: true, source: `${OFFICIAL}the-radiance-overview/`, ratesSource: GUIDE('radiance'),
    rates: { epic: 0.27, alt: 0.09, over: 0.012, ultimate: 0.00025 }, ultimate: /packed amphitheat/i, official: ['ultimate'] },
};
const SIGNED_SHARE = 0.1;
const ESTIMATED = { foil: { common: 0.7, uncommon: 0.25, rare: 0.04, epic: 0.01 }, rune: 0.5, altRune: 0.04 };

/** Du plus courant au plus rare ; sert à garder la meilleure carte pour la fin. */
export const TIERS = ['token', 'rune', 'common', 'uncommon', 'altRune', 'rare', 'epic', 'alt', 'over', 'signed', 'ultimate'];
export const tierRank = (tier) => TIERS.indexOf(tier);

const isToken = (c) => c.type === 'token' || (c.superTypes || []).some(s => /token/i.test(s));

/** Cartes d'une extension rangées par emplacement possible. */
export function boosterPools(cards, set) {
  const spec = BOOSTER_SETS[set];
  const pools = Object.fromEntries(TIERS.map(k => [k, /** @type {any[]} */ ([])]));
  const mainRunes = [];
  for (const c of cards || []) {
    const kind = c.variant || 'base';
    if (c.type === 'rune' && kind === 'base') mainRunes.push(c);
    if (c.set !== set || kind === 'promo') continue;
    if (c.type === 'rune') pools[kind === 'base' ? 'rune' : 'altRune'].push(c);
    else if (isToken(c)) pools.token.push(c);
    else if (spec?.ultimate && kind !== 'signature' && !isBaseCard(c) && spec.ultimate.test(`${c.nameEn || ''} ${c.name || ''}`)) pools.ultimate.push(c);
    else if (kind === 'signature') pools.signed.push(c);
    else if (kind === 'overnumbered') pools.over.push(c);
    else if (kind === 'alternate' || kind === 'showcase') pools.alt.push(c);
    else if (isBaseCard(c) && ['common', 'uncommon', 'rare', 'epic'].includes(c.rarity)) pools[c.rarity].push(c);
  }
  if (!pools.rune.length) { // extension sans rune à elle : une rune de base de chaque domaine
    const seen = new Set();
    pools.rune = mainRunes.filter(c => { const d = (c.domains || [c.domain])[0]; return d && !seen.has(d) && !!seen.add(d); });
  }
  for (const k of TIERS) pools[k].sort((a, b) => (a.id < b.id ? -1 : 1));
  return pools;
}

/** Extensions que le catalogue permet d'ouvrir, la plus récente d'abord. */
export const openableSets = (cards) => Object.keys(BOOSTER_SETS).reverse()
  .filter(set => { const p = boosterPools(cards, set); return p.common.length >= 7 && p.uncommon.length >= 3 && p.rare.length > 1; });

const pickTier = (rand, weights) => {
  let r = rand();
  for (const [tier, p] of weights) { if (r < p) return tier; r -= p; }
  return null;
};

/** Chances d'un emplacement « rare ou mieux » : [[tier, p], …] ; le reste est une rare. */
function slotWeights(spec, pools, wild) {
  const { epic, alt, over, ultimate = 0 } = spec.rates;
  const special = wild ? [
    ['ultimate', ultimate / spec.wild],
    ['signed', (over * SIGNED_SHARE) / spec.wild],
    ['over', (over * (1 - SIGNED_SHARE)) / spec.wild],
    ['alt', alt / spec.wild],
  ] : [];
  return [...special, ['epic', epic / (spec.wild + spec.rares)]].filter(([tier]) => pools[tier].length);
}

/** Un booster : 14 cartes { id, slot, tier, foil }, dans l'ordre des emplacements. */
export function openBooster(pools, set, rand) {
  const spec = BOOSTER_SETS[set];
  const used = new Set();
  const out = [];
  const add = (slot, tier, foil) => {
    const pool = pools[tier];
    let list = pool.filter(c => !used.has(c.id)); // jamais deux fois la même carte dans un booster
    if (!list.length) list = pool;
    const card = list[Math.floor(rand() * list.length)];
    if (!card) return;
    used.add(card.id);
    out.push({ id: card.id, slot, tier, foil });
  };
  for (let i = 0; i < 7; i++) add('common', 'common', false);
  for (let i = 0; i < 3; i++) add('uncommon', 'uncommon', false);
  add('foil', pickTier(rand, Object.entries(ESTIMATED.foil).filter(([k]) => pools[k].length)) || 'common', true);
  for (let i = 0; i < spec.rares + spec.wild; i++) {
    let weights = slotWeights(spec, pools, i >= spec.rares);
    if (out.some(c => c.tier === 'ultimate')) weights = weights.filter(([k]) => k !== 'ultimate');
    add('rare', pickTier(rand, weights) || 'rare', true);
  }
  const r = rand();
  const last = pools.altRune.length && r < ESTIMATED.altRune ? 'altRune' : pools.token.length && r >= ESTIMATED.rune ? 'token' : 'rune';
  add('rune', last, last === 'altRune');
  return out;
}

/** Ordre de découverte : les dix premières ensemble, puis les quatre autres de la plus courante à la plus rare. */
export function revealOrder(pack) {
  const plain = pack.filter(c => c.slot === 'common' || c.slot === 'uncommon');
  const special = pack.filter(c => !plain.includes(c)).sort((a, b) => tierRank(a.tier) - tierRank(b.tier));
  return { plain, special };
}

/** Lignes du tableau des chances : nombre moyen par booster, et provenance du chiffre. */
export function oddsRows(set, pools) {
  const spec = BOOSTER_SETS[set];
  const { over, ...rates } = spec.rates;
  const all = { ...rates, over: over * (1 - SIGNED_SHARE), signed: over * SIGNED_SHARE };
  return ['epic', 'alt', 'over', 'signed', 'ultimate'].filter(k => all[k] && (!pools || pools[k].length))
    .map(tier => ({ tier, perPack: all[tier], oneIn: Math.round(1 / all[tier]), official: spec.official.includes(tier) }));
}

/** Bilan d'un tirage face à la moyenne attendue. */
export function pullSummary(packs, set, pools) {
  const cards = packs.flat().filter(c => c.slot === 'rare');
  return oddsRows(set, pools).map(r => ({ ...r, got: cards.filter(c => c.tier === r.tier).length, expected: r.perPack * packs.length }))
    .filter(r => r.got || r.expected >= 0.3);
}

// ---- Code de tirage : « RAD-3K9XQ2 ». Donné à un ami, il ouvre les mêmes boosters (à catalogue égal).
const SEED_MAX = 36 ** 6;
export const newSeed = (rand = Math.random) => Math.floor(rand() * SEED_MAX);
export const drawCode = (set, seed) => `${set}-${seed.toString(36).toUpperCase().padStart(6, '0')}`;
export function parseDrawCode(text) {
  const m = /^\s*([a-z]{3})\s*[- ]\s*([0-9a-z]{6})\s*$/i.exec(String(text || ''));
  const set = m?.[1].toUpperCase();
  return m && set && BOOSTER_SETS[set] ? { set, seed: parseInt(m[2], 36) } : null;
}

/** `count` boosters d'un même code. */
export function openBoosters(cards, set, seed, count) {
  const pools = boosterPools(cards, set);
  const rand = seededRand(seed);
  return Array.from({ length: count }, () => openBooster(pools, set, rand));
}
