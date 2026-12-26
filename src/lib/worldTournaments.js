// @ts-check
/**
 * Lignes « Tournois du monde » — PLAN-tournois-monde.md § 5.2.
 *
 * Pur (aucune lecture réseau, aucune dépendance React), testé sous Node
 * (tests/worldTournaments.test.mjs), utilisé par le PC et le téléphone :
 *   - tournamentRows : la liste des tournois passés avec résultats
 *     (S/A riftboundfrance + « competitive » OpenRift terminés) ;
 *   - winnerOf / eventLegendShares / topDecks : bandeau vainqueur,
 *     légendes jouées, decks publiés d'un tournoi ;
 *   - deckCollectionSummary : une decklist face à la collection (prix au
 *     marché, cartes manquantes par oracle — toutes impressions de la même
 *     carte ensemble, décision § 11 Q1 —, side inclus, décision § 11 Q2).
 *
 * Rien de propre à l'utilisateur n'est stocké dans la couche « monde » :
 * le prix et le manque sont calculés ici, dans l'app.
 */
import { rfrCodeToEntries, rfrIdToCardId, isoDay } from './worldSources.js';
import { unitPrice, priceRef, basePrintOf } from './prices.js';
import { groupKey } from './cardsBrowser.js';

/** Tiers montrés dans la liste, dans cet ordre de priorité. */
export const LIST_TIERS = { S: 0, A: 1, competitive: 2 };

// Slug de decklist lisible : « deck-… » ou slug d'article des City Challenges (vérifié 2026-12-01)
const DECK_SLUG = /^[a-z0-9-]{5,120}$/;

/**
 * Vainqueur d'un tournoi : le deck publié au rang 1 du détail, sinon le rang 1
 * du top 8 de l'événement, sinon null. `deckSlug` seulement s'il est lisible
 * sous /decks/<slug> (forme [a-z0-9-]{5,120}).
 * → { player, legend, deckSlug } | null
 */
export function winnerOf(event, detail) {
  const deck = (detail?.decks || []).find(d => d.placementNum === 1 && d.playerName);
  if (deck) {
    return { player: deck.playerName, legend: deck.legendName || null, deckSlug: DECK_SLUG.test(deck.slug || '') ? deck.slug : null };
  }
  const t = (event?.top8 || []).find(t => t.rank === 1 && t.player);
  if (t) {
    return { player: t.player, legend: t.legend || null, deckSlug: DECK_SLUG.test(t.deckSlug || '') ? t.deckSlug : null };
  }
  return null;
}

/**
 * Parts de légendes d'un tournoi, triées par count décroissant.
 * Base = detail.fieldLegends si présent (sample 'field', total fieldTotal),
 * sinon detail.legends (sample 'decks', total = Σ counts).
 * → { sample: 'field'|'decks', total, legends: [{ name, count, share }] }
 */
export function eventLegendShares(detail) {
  if (!detail) return { sample: null, total: 0, legends: [] };
  const field = Array.isArray(detail.fieldLegends) && detail.fieldLegends.length ? detail.fieldLegends : null;
  const base = field || detail.legends || [];
  const total = base.reduce((s, l) => s + (l.count || 0), 0);
  const legends = base
    .map(l => ({ name: l.name, count: l.count || 0, share: total > 0 ? (l.count || 0) / total : 0 }))
    .sort((a, b) => b.count - a.count || String(a.name).localeCompare(String(b.name)));
  return {
    sample: field ? 'field' : (base[0]?.sample === 'field' ? 'field' : 'decks'),
    total: field && detail.fieldTotal != null ? detail.fieldTotal : total,
    legends,
  };
}

/**
 * Lignes de la liste Tournois.
 * Garde : date ≤ today ; tier ∈ LIST_TIERS ; zone filtrée ; « avec résultats » =
 * vainqueur connu (winnerOf ≠ null) OU détail avec ≥ 1 légende.
 * Tri : date desc, puis tier (S, A, competitive), puis joueurs desc.
 * @returns [{ event, detail, winner, legends3, published, players, hasDetail }]
 */
export function tournamentRows(events, details, { today = null, zone = 'ALL', days = null } = {}) {
  const todayIso = today || new Date().toISOString().slice(0, 10);
  const from = days ? isoDay(Date.parse(`${todayIso}T12:00:00Z`) - days * 864e5) : null;
  const out = [];
  for (const e of events || []) {
    if (!(e.tier in LIST_TIERS)) continue;
    if (!e.date || e.date > todayIso) continue;
    if (from && e.date < from) continue;
    if (zone !== 'ALL' && e.zone !== zone) continue;
    const detail = (details || {})[e.id] || null;
    const winner = winnerOf(e, detail);
    const shares = detail ? eventLegendShares(detail) : null;
    if (!winner && !(shares && shares.legends.length > 0)) continue;   // seulement les tournois AVEC résultats
    out.push({
      event: e,
      detail,
      winner,
      legends3: shares ? shares.legends.slice(0, 3) : [],   // pastilles seulement si le détail est lu
      published: Array.isArray(detail?.decks) ? detail.decks.length : 0,
      players: e.players ?? detail?.players ?? null,
      hasDetail: !!detail,
    });
  }
  return out.sort((a, b) =>
    b.event.date.localeCompare(a.event.date)
    || (LIST_TIERS[a.event.tier] ?? 9) - (LIST_TIERS[b.event.tier] ?? 9)
    || (b.players || 0) - (a.players || 0)
    || String(a.event.name || '').localeCompare(String(b.event.name || '')));
}

/** La ligne a-t-elle des decklists à ouvrir (détail lu, ou top 8 avec liste) ? */
export function hasDecklists(row) {
  return topDecks(row.event, row.detail, Infinity).some(d => d.slug);
}

/**
 * Tournoi ouvert par défaut : le plus récent dont le détail lu publie des decks
 * (tableau rempli tout de suite), sinon le plus récent avec des listes, sinon
 * le plus récent. `rows` = tournamentRows (déjà triées par date).
 */
export function defaultTournament(rows) {
  return rows.find(r => r.published > 0 && hasDecklists(r)) || rows.find(hasDecklists) || rows[0] || null;
}

/**
 * Meilleurs decks publiés (n = 8) : detail.decks triés par placementNum
 * (null en dernier), repli sur event.top8 si pas de détail.
 * → [{ rank, player, legend, slug|null }]
 */
export function topDecks(event, detail, n = 8) {
  if (Array.isArray(detail?.decks) && detail.decks.length) {
    return [...detail.decks]
      .sort((a, b) => (a.placementNum ?? Infinity) - (b.placementNum ?? Infinity))
      .slice(0, n)
      .map(d => ({ rank: d.placementNum ?? null, player: d.playerName || '', legend: d.legendName || null, slug: DECK_SLUG.test(d.slug || '') ? d.slug : null }));
  }
  return [...(event?.top8 || [])]
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity))
    .slice(0, n)
    .map(t => ({
      rank: t.rank ?? null,
      player: t.player || '',
      legend: t.legend || null,
      slug: DECK_SLUG.test(t.deckSlug || '') ? t.deckSlug : null,
    }));
}

/**
 * « Construisible avec ma collection » : 0 carte manquante d'abord, puis par nombre
 * de manquantes (non reconnues comprises) et coût ; listes non lues à la fin.
 * `sumOf` = (deck) => résumé deckCollectionSummary | null.
 */
export function sortByBuildable(decks, sumOf) {
  const key = (d) => { const s = sumOf(d); return s ? [s.missing + s.unknown, s.missingCost] : [Infinity, Infinity]; };
  const cmp = (a, b) => (a === b ? 0 : a - b);
  return decks.map(d => [d, key(d)])
    .sort((a, b) => cmp(a[1][0], b[1][0]) || cmp(a[1][1], b[1][1]))
    .map(x => x[0]);
}

/**
 * Résumé d'une decklist face à la collection.
 * `deck` = entrée meta.decks (code rfr) ; `owned` = Map<cardId, n> OU une
 * fonction (cardId) => n (la vue passe le comptage par oracle, § 5.3) ;
 * `prices` = cache prices.js ; `getCard` = getMatcher().getCardData.
 * Périmètre « deck complet » : légende + champion + main + runes + champs de
 * bataille + side (décision § 11 Q2 ; includeSide:false reste possible).
 * Prix unitaire non foil de l'impression NORMALE de la carte (jamais promo ni
 * illustration alternative) à la référence de prix de l'utilisateur (§ 11 Q3).
 * → { cards, total, price, unpriced, unknown, missing, missingCost, complete }
 */
export function deckCollectionSummary(deck, owned, prices, getCard, opts = {}) {
  const includeSide = opts.includeSide !== false;
  const ownedOf = typeof owned === 'function' ? owned : ((id) => owned?.get(id) || 0);
  const ref = opts.priceRef || priceRef();
  const has = (id) => !!getCard(id);
  const entries = rfrCodeToEntries(deck?.code || '');
  const zones = includeSide
    ? ['legend', 'champion', 'main', 'rune', 'battlefield', 'side']
    : ['legend', 'champion', 'main', 'rune', 'battlefield'];
  const cards = [];
  let total = 0;
  let price = 0;
  let unpriced = 0;
  let unknown = 0;
  let missing = 0;
  let missingCost = 0;
  const remaining = new Map();
  for (const z of zones) {
    for (const e of entries[z] || []) {
      total += e.qty;
      const cardId = rfrIdToCardId(e.id, has);
      if (!cardId) { unknown += e.qty; continue; }   // entrée du code non reconnue dans le catalogue
      // The RFR format splits the champion from the other main-deck copies.
      const key = groupKey(getCard(cardId));
      const consumes = z === 'champion' || z === 'main' || z === 'side';
      const own = consumes && remaining.has(key) ? remaining.get(key) : Math.max(0, ownedOf(cardId) || 0);
      if (consumes) remaining.set(key, Math.max(0, own - e.qty));
      // prix de l'impression normale : une promo / illustration alternative de la liste est tarifée comme la carte normale
      const unit = unitPrice(prices, basePrintOf(cardId)?.id || cardId, false, ref);
      const miss = Math.max(0, e.qty - own);
      if (unit == null) unpriced += e.qty; else price += e.qty * unit;
      missing += miss;
      if (unit != null) missingCost += miss * unit;
      cards.push({ cardId, quantity: e.qty, zone: z, owned: Math.min(own, e.qty), missing: miss, unit: unit ?? null });
    }
  }
  return { cards, total, price, unpriced, unknown, missing, missingCost, complete: missing === 0 && unknown === 0 };
}
