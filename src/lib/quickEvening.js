// @ts-check
import { matchResult, record } from './matchStats.js';

export function newQuickEvening(id, name, now = Date.now()) {
  return { id: `quick:${id}`, name, date: now, rounds: 0, meId: 'me', players: [], results: [], quick: true };
}

export function quickEveningMatches(evening, matches) {
  return [...new Map(matches.filter(m => !m.deleted && m.eventId === evening.id && m.id).map(m => [m.id, m])).values()]
    .sort((a, b) => a.date - b.date);
}

export function quickEveningSummary(evening, matches) {
  const rows = quickEveningMatches(evening, matches);
  return { ...record(rows), rows: rows.map(match => ({ ...match, result: matchResult(match) })) };
}
