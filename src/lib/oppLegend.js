// @ts-check
/** Légendes à proposer quand un match se termine sans Légende adverse. */

const norm = (name) => String(name || '').trim().toLocaleLowerCase('fr');

/**
 * Les Légendes récentes de cet adversaire ; s'il n'a pas de nom ou d'historique,
 * les Légendes adverses récentes de tout le monde.
 * @param {Array<{date?: number, oppName?: string|null, oppLegendId?: string|null, deleted?: any}>} matches
 * @param {string|null} [oppName]
 * @returns {string[]}
 */
export function recentOppLegends(matches, oppName, limit = 4) {
  const known = matches.filter(m => m && !m.deleted && m.oppLegendId).sort((a, b) => (b.date || 0) - (a.date || 0));
  const theirs = norm(oppName) ? known.filter(m => norm(m.oppName) === norm(oppName)) : [];
  return [...new Set((theirs.length ? theirs : known).map(m => String(m.oppLegendId)))].slice(0, limit);
}
