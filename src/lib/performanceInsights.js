// @ts-check
import { record, SMALL_SAMPLE } from './matchStats.js';

export function performanceInsights(matches, filters = {}) {
  const { deckId, version, opponent, from = -Infinity, to = Infinity } = filters;
  const rows = matches.filter(match => !match.deleted && (!deckId || match.deckId === deckId)
    && (version == null || match.deckVersion === version) && (!opponent || match.oppLegendId === opponent)
    && (match.date ?? match.createdAt ?? 0) >= from && (match.date ?? match.createdAt ?? 0) < to);
  const stats = record(rows);
  const minimum = { key: stats.n < SMALL_SAMPLE ? 'Données insuffisantes' : 'Bilan de la période',
    stats, filters, confidence: stats.n < SMALL_SAMPLE ? 'insufficient' : 'observed', rows };
  if (stats.n < SMALL_SAMPLE || !Number.isFinite(from) || !Number.isFinite(to)) return [minimum];
  const middle = from + (to - from) / 2;
  const periods = [{ from, to: middle }, { from: middle, to }].map(period => {
    const subset = rows.filter(match => {
      const date = match.date ?? match.createdAt;
      return date >= period.from && date < period.to;
    });
    return { key: 'Bilan de la période', stats: record(subset), filters: { ...filters, ...period }, confidence: 'observed', rows: subset };
  });
  const sizes = periods.map(period => period.stats.n);
  return Math.min(...sizes) >= SMALL_SAMPLE && Math.max(...sizes) <= 2 * Math.min(...sizes) ? [minimum, ...periods] : [minimum];
}
