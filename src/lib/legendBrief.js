// @ts-check
/**
 * Fiche « Conseils » d'une Légende (archive/maquettes/PLAN-conseils-legende.md § 1) :
 * ce que disent les listes du monde. Pur (aucun React, aucune lecture réseau),
 * testé sous Node (tests/legendBrief.test.mjs).
 */
import { legendKey, winRateOf, zoneVariation } from './worldMeta.js';
import { rfrCodeToEntries, rfrIdToCardId } from './worldSources.js';
import { groupKey } from './cardsBrowser.js';

const KEYWORD_RE = /\[([A-Z][A-Za-z'’-]+(?: [A-Z][A-Za-z'’-]+)*)(?: \d+)?\]/g;

/**
 * Les clés possibles d'une carte Légende du catalogue (« riven the exile »,
 * nom anglais). Une par étiquette : le champion n'est pas toujours la première
 * (Kennen : ["Yordle", "Kennen"]).
 */
export function legendKeysOfCard(card) {
  if (!card) return [];
  // `name` = le titre (« The Exile ») ; `nameEn` peut être le nom entier (« Riven - The Exile »,
  // catalogue complété par une mise à jour des cartes) ou « Riven, The Exile »
  const full = String(card.nameEn || '').replace(/\s+-\s+/, ', ');
  const titles = [...new Set([card.name, full].filter(Boolean))];
  return [...new Set((card.tags || []).flatMap(t => titles.map(title => legendKey(title.startsWith(`${t},`) ? title : `${t}, ${title}`))))];
}

const sameLegend = (name, keys) => keys.includes(legendKey(name));

/** Parts d'une Légende : présence (zone ALL), variation en points, taux de victoire. */
function worldNumbers(keys, { byZone, byZonePrev, winRates }) {
  const row = (byZone?.ALL?.legends || []).find(l => sameLegend(l.name, keys)) || null;
  let trend = null;
  if (row && byZonePrev?.ALL) {
    for (const [k, v] of zoneVariation(byZone.ALL, byZonePrev.ALL)) {
      if (sameLegend(k, keys)) trend = v?.delta ?? null;
    }
  }
  const rec = { n: 0, w: 0, l: 0, d: 0 };
  for (const zone of Object.values(winRates || {})) {
    for (const l of zone?.legends || []) {
      if (!sameLegend(l.name, keys)) continue;
      rec.n += l.n || 0; rec.w += l.w || 0; rec.l += l.l || 0; rec.d += l.d || 0;
    }
  }
  return { name: row?.name || null, share: row?.share ?? null, trend, winRate: winRateOf(rec) };
}

/**
 * → { name, n, avgCost, keywords, keyCards: [{ cardId, share, avgQty }],
 *     share, trend, winRate, lists: [{ slug, player, event, legend }] }
 * `keys` = une clé ou les clés possibles ; `key` rendue = celle trouvée dans le monde.
 * `decks` = meta.decks de la couche « monde » ; `getCard` = (cardId) => card | null.
 */
export function legendBrief(keyOrKeys, { decks, byZone, byZonePrev, winRates } = /** @type {any} */ ({}), getCard) {
  const keys = [].concat(keyOrKeys).filter(Boolean);
  const mine = Object.entries(decks || {}).filter(([, d]) => sameLegend(d?.legendName, keys));
  const has = (id) => !!getCard(id);
  const byOracle = new Map();
  const keywords = new Map();
  let costSum = 0;
  let costQty = 0;
  for (const [, deck] of mine) {
    const entries = rfrCodeToEntries(deck.code || '');
    const seen = new Map();   // oracle → { card, qty } dans cette liste
    for (const zone of ['champion', 'main', 'battlefield']) {
      for (const { id, qty } of entries[zone]) {
        const cardId = rfrIdToCardId(id, has);
        const card = cardId ? getCard(cardId) : null;
        if (!card || /rune|legend/i.test(card.type || '')) continue;
        const k = groupKey(card);
        const cur = seen.get(k) || { card, qty: 0 };
        cur.qty += qty;
        seen.set(k, cur);
        if (zone === 'battlefield') continue;
        if (Number.isFinite(card.energy)) { costSum += card.energy * qty; costQty += qty; }
        for (const m of String(card.text || '').matchAll(KEYWORD_RE)) keywords.set(m[1], (keywords.get(m[1]) || 0) + qty);
      }
    }
    for (const [k, { card, qty }] of seen) {
      const cur = byOracle.get(k) || { cardId: card.id, lists: 0, qty: 0 };
      cur.lists += 1;
      cur.qty += qty;
      byOracle.set(k, cur);
    }
  }
  const keyCards = [...byOracle.values()]
    .sort((a, b) => b.lists - a.lists || b.qty - a.qty || a.cardId.localeCompare(b.cardId))
    .slice(0, 4)
    .map(c => ({ cardId: c.cardId, share: c.lists / mine.length, avgQty: c.qty / c.lists }));
  const world = worldNumbers(keys, { byZone, byZonePrev, winRates });
  const name = world.name || mine[0]?.[1].legendName || null;
  return {
    ...world,
    name,
    key: name ? legendKey(name) : (keys[0] || ''),
    n: mine.length,
    avgCost: costQty ? costSum / costQty : null,
    keywords: [...keywords.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map(([k]) => k),
    keyCards,
    lists: mine.map(([slug, d]) => ({ slug, player: d.playerName || '', event: d.tournamentContext || d.title || '', deck: d })),
  };
}
