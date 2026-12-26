// @ts-check
/**
 * Tableau de bord compétitif (PLAN-10-SUR-10 L11) : sélection des parties selon
 * période / deck / version, puis réutilisation de `performanceInsights`,
 * `computeStats` (matrice, premier / second) et `trainingMatchups`. Aucun calcul nouveau.
 */
import { computeStats, SMALL_SAMPLE } from './matchStats.js';
import { performanceInsights } from './performanceInsights.js';
import { trainingMatchups } from './trainingMatchups.js';

export const PERIODS = ['30', '90', 'all'];
const DAY = 864e5;

/** Début de période (ms) ; -Infinity pour « depuis le début ». */
export function periodFrom(period, now = Date.now()) {
  const days = period === '30' ? 30 : period === '90' ? 90 : 0;
  return days ? now - days * DAY : -Infinity;
}

/** Versions jouées d'un deck dans le journal, de la plus récente à la plus ancienne. */
export function versionsOf(matches, deckId) {
  const set = new Set();
  for (const m of matches || []) if (!m.deleted && m.deckId === deckId && m.deckVersion != null) set.add(m.deckVersion);
  return [...set].sort((a, b) => b - a);
}

/**
 * @param {any[]} matches
 * @param {{ period?: string, deckId?: string, version?: number|null }} [filters]
 * @param {{ legendOf?: (id: string) => string, now?: number, expected?: string[] }} [opts]
 */
export function competBoard(matches, { period = 'all', deckId = '', version = null } = {}, { legendOf = (id) => id, now = Date.now(), expected = [] } = /** @type {any} */ ({})) {
  const from = periodFrom(period, now);
  const [summary] = performanceInsights(matches || [], { deckId: deckId || undefined, version: version ?? undefined, from, to: now + 1 });
  const rows = summary.rows;
  const stats = computeStats(rows, { legendOf });
  const { matrix } = stats;
  return {
    rows,
    n: stats.overall.n,
    overall: stats.overall,
    first: stats.first,
    second: stats.second,
    matrix: {
      rows: matrix.rows,
      cols: matrix.cols,
      /** Cellule { n, win, loss, draw, winrate, small } ou null ; `small` : moins de SMALL_SAMPLE parties (grisé). */
      cell: matrix.cell,
    },
    training: trainingMatchups(rows.map(m => ({ ...m, oppLegendId: m.oppLegendId ? legendOf(m.oppLegendId) : m.oppLegendId })),
      { deckId: deckId || '', expected: expected.map(legendOf) }),
    sampleThreshold: SMALL_SAMPLE,
  };
}
