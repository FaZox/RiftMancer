// @ts-check
import { form, rivalry } from './arena.js';
import { quickEveningMatches } from './quickEvening.js';

export function eveningHighlights(archive, matches) {
  if (!archive || archive.deleted) return null;
  const rows = quickEveningMatches(archive, matches);
  if (!rows.length) return null;
  const recent = form(rows);
  const rival = rivalry(rows);
  const legends = new Map();
  for (const match of rows) {
    if (match.myLegendId) legends.set(match.myLegendId, (legends.get(match.myLegendId) ?? 0) + 1);
  }
  const top = [...legends].sort((a, b) => b[1] - a[1]);
  return {
    matches: rows.length, recent, repeatOpponent: rival?.n >= 2 ? rival.n : null,
    legendId: top[0] && (top.length === 1 || top[0][1] > top[1][1]) ? top[0][0] : null,
  };
}

export function eveningChallenges(decks, matches, isAvailable) {
  const live = matches.filter(match => !match.deleted);
  const played = new Set(live.map(match => match.deckId));
  const last = [...live].sort((a, b) => (b.date ?? 0) - (a.date ?? 0))[0];
  return decks.filter(deck => deck.legendId && !deck.deleted && isAvailable(deck))
    .map(deck => !played.has(deck.id)
      ? { deck, key: 'unplayed' }
      : last?.myLegendId && deck.legendId !== last.myLegendId ? { deck, key: 'different' } : null)
    .filter(Boolean);
}
