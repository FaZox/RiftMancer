// @ts-check
/**
 * Les saisons du Cercle (archive/maquettes/PLAN-saisons-defis.md) : un mois
 * calendaire, en UTC pour que chaque appareil découpe les matchs pareil. L'Elo
 * de saison rejoue les seuls matchs du mois.
 *
 * Pur : testé sous Node (tests/elo.test.mjs).
 */
import { computeLadder } from './elo.js';
import { locale } from './i18n.js';

/** « 2026-12 » */
export const seasonOf = (date) => new Date(date || 0).toISOString().slice(0, 7);

export const previousSeason = (season) => {
  const [y, m] = season.split('-').map(Number);
  return seasonOf(Date.UTC(y, m - 2, 1));
};

export const inSeason = (matches, season) => (matches || []).filter(m => m && !m.deleted && m.date && seasonOf(m.date) === season);

/**
 * Classement d'une saison : [{ id, name, elo, w, l, d, streak, hist, played }],
 * ceux qui ont joué d'abord (par Elo), puis les autres (par nom).
 */
export function seasonRanking(players, matches, season, { resetAt = null } = /** @type {any} */ ({})) {
  return [...computeLadder(players, inSeason(matches, season), { resetAt }).values()]
    .map(r => ({ ...r, played: r.w + r.l + r.d > 0 }))
    .sort((a, b) => Number(b.played) - Number(a.played) || b.elo - a.elo || a.name.localeCompare(b.name, 'fr'));
}

/** Les saisons passées qui ont des matchs, la plus récente d'abord, avec leur vainqueur. */
export function pastSeasons(players, matches, current, opts) {
  const seasons = [...new Set((matches || []).filter(m => m && !m.deleted && m.date).map(m => seasonOf(m.date)))]
    .filter(s => s < current).sort().reverse();
  return seasons.map(season => ({ season, champion: seasonRanking(players, matches, season, opts).find(r => r.played) || null }))
    .filter(s => s.champion);
}

/** Jours restants dans la saison après `now`. */
export function daysLeft(season, now = Date.now()) {
  const [y, m] = season.split('-').map(Number);
  return Math.max(0, Math.ceil((Date.UTC(y, m, 1) - now) / 86400000));
}

/** « décembre » (avec l'année quand ce n'est pas l'année en cours). */
export function seasonLabel(season, now = Date.now()) {
  const [y, m] = season.split('-').map(Number);
  const year = /** @type {Intl.DateTimeFormatOptions} */ (y === new Date(now).getUTCFullYear() ? {} : { year: 'numeric' });
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(locale(), { month: 'long', timeZone: 'UTC', ...year });
}
