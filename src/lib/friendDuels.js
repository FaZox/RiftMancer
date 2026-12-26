// @ts-check
import { matchesOf } from './challenges.js';
import { ME_ID } from './cercle.js';
import { SMALL_SAMPLE } from './matchStats.js';

/**
 * Confrontations entre moi et chaque joueur du Cercle, sur une période (jours, 0 = tout).
 * Un adversaire = un identifiant du Cercle (deux homonymes distincts restent séparés) ;
 * matchs supprimés et sans date ignorés ; les égalités comptent comme nulles.
 * Lecture seule : rien n'est partagé automatiquement.
 */
export function friendDuels(all, { days = 0, now = Date.now() } = {}) {
  const from = days > 0 ? now - days * 864e5 : -Infinity;
  const rows = new Map();
  for (const m of matchesOf(all, ME_ID)) {
    if (m.date < from || m.date > now) continue;
    const r = rows.get(m.opp) || { opp: m.opp, n: 0, win: 0, loss: 0, draw: 0, last: 0 };
    r.n++;
    if (m.result === 'win') r.win++; else if (m.result === 'loss') r.loss++; else r.draw++;
    r.last = Math.max(r.last, m.date);
    rows.set(m.opp, r);
  }
  return [...rows.values()].map(r => ({ ...r, small: r.n < SMALL_SAMPLE }))
    .sort((a, b) => b.n - a.n || b.last - a.last);
}
