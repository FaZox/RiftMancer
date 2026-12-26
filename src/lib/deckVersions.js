// @ts-check
import { matchResult } from './matchStats.js';

/**
 * Versions of a deck (lot 7.3, B.6.3): save a named version, compare two,
 * win rate per version. A version is a copy of the deck's list kept in the
 * deck record (`versions`, synced and backed up with it); a match keeps the
 * version played (`deckVersion`). Pure: tests/deckVersions.test.mjs.
 */

/** The deck's list as it is now: what a version keeps. */
const listOf = (deck) => ({
  legendId: deck.legendId || null,
  championId: deck.championId || null,
  format: deck.format || 'standard',
  cards: (deck.cards || []).map(s => ({ cardId: s.cardId, zone: s.zone, quantity: s.quantity })),
});

/** Number of the last saved version (0: none yet). */
export const currentVersion = (deck) => (deck?.versions?.length ? deck.versions.at(-1).n : 0);

/** The deck with a new version saved: « v{n} · {name} ». */
export function saveVersion(deck, name = '', now = Date.now()) {
  const versions = deck.versions || [];
  // `versionSeq` : un numéro supprimé ne sert plus (les matchs le citent encore)
  const n = Math.max(versions.at(-1)?.n || 0, deck.versionSeq || 0) + 1;
  return { ...deck, versions: [...versions, { n, name: String(name).trim().slice(0, 60), at: now, ...listOf(deck) }] };
}

/** The deck with version `n` renamed. */
export const renameVersion = (deck, n, name) => ({
  ...deck, versions: (deck.versions || []).map(v => (v.n === n ? { ...v, name: String(name).trim().slice(0, 60) } : v)),
});

/** The deck without version `n`. */
export function deleteVersion(deck, n) {
  const versions = deck.versions || [];
  return { ...deck, versionSeq: Math.max(deck.versionSeq || 0, versions.at(-1)?.n || 0), versions: versions.filter(v => v.n !== n) };
}

/** Has the deck changed since its last version? */
export function changedSinceVersion(deck) {
  const v = deck?.versions?.at(-1);
  return !v || !sameDeckList(deck, v);
}

function normalizedList(deck) {
  const list = listOf(deck);
  const quantities = new Map();
  for (const card of list.cards) {
    const id = JSON.stringify([card.zone || 'main', card.cardId]);
    quantities.set(id, (quantities.get(id) || 0) + (card.quantity ?? 1));
  }
  return { ...list, cards: [...quantities.keys()].sort().map(id => [id, quantities.get(id)]) };
}

export function sameDeckList(a, b) {
  return deckListKey(a) === deckListKey(b);
}

export const deckListKey = (deck) => JSON.stringify(normalizedList(deck));

export function resolvePlayedVersion(deck) {
  const n = currentVersion(deck);
  if (!n) return { state: 'none' };
  return changedSinceVersion(deck) ? { state: 'dirty' } : { state: 'clean', n };
}

const key = (s) => `${s.zone}|${s.cardId}`;
const count = (list) => {
  const m = new Map();
  for (const s of list.cards || []) m.set(key(s), { cardId: s.cardId, zone: s.zone, quantity: (m.get(key(s))?.quantity || 0) + (s.quantity || 0) });
  if (list.legendId) m.set(`legend|${list.legendId}`, { cardId: list.legendId, zone: 'legend', quantity: 1 });
  if (list.championId) m.set(`champion|${list.championId}`, { cardId: list.championId, zone: 'champion', quantity: 1 });
  return m;
};

/**
 * From version (or deck list) `a` to `b`: { added: [{ cardId, zone, quantity }],
 * removed: [...] } — a card going from 2 to 3 copies is « +1 ».
 */
export function diffVersions(a, b) {
  const A = count(a), B = count(b);
  const added = [], removed = [];
  for (const [k, s] of B) {
    const d = s.quantity - (A.get(k)?.quantity || 0);
    if (d > 0) added.push({ ...s, quantity: d });
  }
  for (const [k, s] of A) {
    const d = s.quantity - (B.get(k)?.quantity || 0);
    if (d > 0) removed.push({ ...s, quantity: d });
  }
  return { added, removed };
}

/** The version a new match of this deck was played with. */
export function withDeckVersion(match, decks, { original, played, selectedVersion, retrospective = false } = /** @type {any} */ ({})) {
  const { deckVersion: _discarded, ...fields } = match;
  const deck = decks?.byId?.get(match.deckId);
  const decision = played ?? resolvePlayedVersion(deck);
  let n;
  if (original && original.deckId === match.deckId) {
    n = original.deckVersion;
  } else if (retrospective || original) {
    n = deck?.versions?.find(v => v.n === selectedVersion)?.n;
  } else if (match.deckId && decision.state === 'clean') {
    n = decision.n;
  }
  if (n != null) return { ...fields, deckVersion: n };
  // Record updates merge fields, so explicitly clear a prior attribution.
  return original ? { ...fields, deckVersion: undefined } : fields;
}

/** Win rate of each version of a deck: Map(n → { games, wins, rate }). */
export function versionStats(matches, deckId) {
  const out = new Map();
  for (const m of matches || []) {
    if (m.deleted || m.deckId !== deckId || m.deckVersion == null) continue;
    const r = out.get(m.deckVersion) || { games: 0, wins: 0, rate: 0 };
    r.games++;
    if (matchResult(m) === 'win') r.wins++;
    r.rate = Math.round((100 * r.wins) / r.games);
    out.set(m.deckVersion, r);
  }
  return out;
}

/** Bilan d'une version : matchs, V/D/N, taux et période jouée (null sans match). */
export function versionSummary(matches, deckId, n) {
  const rows = (matches || []).filter(m => !m.deleted && m.deckId === deckId && m.deckVersion === n);
  if (!rows.length) return null;
  const out = { games: rows.length, win: 0, loss: 0, draw: 0, from: Infinity, to: -Infinity };
  for (const m of rows) {
    out[matchResult(m)]++;
    const at = m.date ?? m.createdAt;
    if (at) { out.from = Math.min(out.from, at); out.to = Math.max(out.to, at); }
  }
  out.rate = Math.round((100 * out.win) / out.games);
  return out;
}
