// @ts-check
// Decks de démarrage officiels, tirés des listes du catalogue des produits scellés
// (public/data/sealed-catalog.json : identifiants et quantités seulement).
import { rankBuildable } from './buildableDecks.js';
import { isChampionFor } from './deckRules.js';
import { loadSealedCatalog } from './sealedCatalog.js';

const pairs = list => (Array.isArray(list) ? list : [])
  .filter(p => Array.isArray(p) && typeof p[0] === 'string' && Number.isInteger(p[1]) && p[1] > 0);

/** Filtre les entrées invalides ; `getCard` écarte aussi les identifiants inconnus du catalogue. */
export function parseStarters(raw, getCard = (...args) => true) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(s => s && typeof s.id === 'string' && typeof s.name === 'string' && typeof s.legend === 'string')
    .map(s => ({
      id: s.id, name: s.name, set: s.set ?? '', releasedAt: s.releasedAt ?? '', source: s.source ?? '',
      legend: s.legend, champion: s.champion ?? null,
      main: pairs(s.main), runes: pairs(s.runes), battlefields: pairs(s.battlefields),
    }))
    .filter(s => getCard(s.legend) && s.main.length > 0 && [...s.main, ...s.runes, ...s.battlefields].every(([id]) => getCard(id)));
}

/**
 * Produits scellés à liste connue → starters bruts (voir parseStarters). Un seul deck par produit :
 * les coffrets à deux Légendes (« Showdown ») sont écartés, leur liste ne dit pas quelle carte va où.
 */
export function startersFromSealed(products, getCard) {
  const out = [];
  for (const [id, p] of Object.entries(products || {})) {
    const list = (p?.contents?.decklist || []).map(x => ({ card: getCard(x.cardId), pair: [x.cardId, x.n] }));
    if (p?.kind !== 'deck' || !list.length || list.some(x => !x.card)) continue;
    const of = (type) => list.filter(x => x.card.type === type).map(x => x.pair);
    const legends = list.filter(x => x.card.type === 'legend');
    if (legends.length !== 1) continue;
    out.push({
      id, name: p.name, set: p.set, releasedAt: p.dateAdded, legend: legends[0].pair[0],
      champion: list.find(x => isChampionFor(x.card, legends[0].card))?.pair[0] ?? null,
      main: list.filter(x => !['legend', 'rune', 'battlefield'].includes(x.card.type)).map(x => x.pair),
      runes: of('rune'), battlefields: of('battlefield'),
    });
  }
  return out;
}

/** Deck au format de l'éditeur (legendId, championId, cards avec zone). */
export function starterToDeck(starter) {
  const zone = (list, z) => list.map(([cardId, quantity]) => ({ cardId, quantity, zone: z }));
  return {
    legendId: starter.legend, championId: starter.champion || null,
    cards: [...zone(starter.main, 'main'), ...zone(starter.runes, 'rune'), ...zone(starter.battlefields, 'battlefield')],
  };
}

/** Exemplaires à ajouter à la collection, déjà affectés au deck `deckId`. */
export function starterCopyEntries(starter, deckId) {
  const total = new Map();
  const add = (id, qty) => total.set(id, (total.get(id) ?? 0) + qty);
  add(starter.legend, 1);
  for (const [id, qty] of [...starter.main, ...starter.runes, ...starter.battlefields]) add(id, qty);
  return [...total].map(([cardId, quantity]) => ({ cardId, quantity, deckId }));
}

/**
 * « Ce que je peux jouer ce soir » : mes decks, les starters et les decks publiés, triés par cartes
 * manquantes (0 en premier). Chaque ligne porte `kind` : 'mine' | 'starter' | 'world'.
 */
export function rankTonight({ myDecks = [], starters = [], worldDecks = [] }, opts) {
  const entries = [
    ...myDecks.filter(d => !d.deleted && d.legendId).map(d => ({ id: d.id, title: d.name, deck: d, kind: 'mine', source: 'mine' })),
    ...starters.map(s => ({ id: `starter:${s.id}`, title: s.name, deck: { id: `starter:${s.id}`, ...starterToDeck(s) }, kind: 'starter', source: 'starter' })),
    ...worldDecks.filter(d => d.code).map(d => ({ ...d, kind: 'world' })),
  ];
  return rankBuildable(entries, opts).map(row => ({ ...row, kind: row.entry.kind }));
}

export async function loadStarters(getCard) {
  return parseStarters(startersFromSealed(await loadSealedCatalog(), getCard), getCard);
}
