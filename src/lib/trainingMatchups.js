// @ts-check
import { record, SMALL_SAMPLE } from './matchStats.js';

/**
 * Jusqu'à trois adversaires à travailler, chacun justifié par le journal :
 *  - « weak »     : assez de matchs (≥ SMALL_SAMPLE) et bilan négatif → résultat faible ;
 *  - « practice » : trop peu de matchs (ou adversaire attendu jamais rencontré) → manque de pratique.
 * Aucun classement sans données : une Légende sans identifiant n'est jamais proposée.
 * `expected` : Légendes attendues (méta publiée), jamais rencontrées = pratique à 0 match.
 */
export function trainingMatchups(matches, { deckId = '', expected = [], limit = 3 } = {}) {
  const rows = matches.filter(m => !m.deleted && m.oppLegendId && (!deckId || m.deckId === deckId));
  const byOpp = new Map();
  for (const m of rows) byOpp.set(m.oppLegendId, [...(byOpp.get(m.oppLegendId) || []), m]);
  for (const id of expected) if (id && !byOpp.has(id)) byOpp.set(id, []);
  const out = [];
  for (const [legendId, list] of byOpp) {
    const stats = record(list);
    if (stats.n >= SMALL_SAMPLE) { if (stats.winrate < 0.5) out.push({ legendId, reason: 'weak', stats }); }
    else out.push({ legendId, reason: 'practice', stats });
  }
  const rank = r => (r.reason === 'weak' ? [0, r.stats.winrate, -r.stats.n] : [1, r.stats.n, 0]);
  out.sort((a, b) => { const x = rank(a), y = rank(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; });
  return out.slice(0, limit);
}
