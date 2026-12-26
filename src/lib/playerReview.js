// @ts-check
import { record } from './matchStats.js';
import { deckListKey, resolvePlayedVersion } from './deckVersions.js';

export function tournamentBinding(deck) {
  if (!deck) return { deckId: null, deckVersion: null, listKey: null };
  return { deckId: deck.id, deckVersion: resolvePlayedVersion(deck).n ?? null, listKey: deckListKey(deck) };
}

export function bindingState(event, deck) {
  if (!event?.deckId) return 'unbound';
  if (!deck || deck.deleted || deck.id !== event.deckId) return 'missing';
  if (event.listKey && event.listKey !== deckListKey(deck)) return 'changed';
  return event.deckVersion != null && event.deckVersion !== resolvePlayedVersion(deck).n ? 'changed' : 'current';
}

// Session estimée à partir des horaires des matchs, sans créer de nouvel historique.
export function latestSession(matches) {
  const time = m => Number(m.date || m.createdAt);
  const rows = matches.filter(m => !m.deleted && time(m) > 0).sort((a,b) => time(b)-time(a));
  if (!rows.length) return null;
  const session = [rows[0]];
  for (const row of rows.slice(1)) {
    if (time(session.at(-1))-time(row) > 90*60000 || (row.eventName || '') !== (rows[0].eventName || '')) break;
    session.push(row);
  }
  const opponents = new Map();
  for (const m of session) if (m.oppLegendId) opponents.set(m.oppLegendId, (opponents.get(m.oppLegendId) || 0)+1);
  const [id, count] = [...opponents].sort((a,b) => b[1]-a[1])[0] || [];
  return { ...record(session), date: time(rows[0]), opponent: count >= 2 ? id : null, count };
}

// Decode only our local comparison key, never replace the user's deck.
export function preparedList(event) {
  try {
    const list = JSON.parse(event.listKey);
    return { ...list, cards: list.cards.map(([key, quantity]) => {
      const [zone, cardId] = JSON.parse(key);
      return { zone, cardId, quantity };
    }) };
  } catch { return null; }
}

export function nextStep({ competition, planned, missing, changed, played, party }) {
  if (competition && planned) return changed ? 'review' : 'prepare';
  if (missing > 0 && missing <= 5) return 'stock';
  if (competition && !played) return 'practice';
  if (!competition && party) return 'party';
  return competition ? 'plan' : 'explore';
}
