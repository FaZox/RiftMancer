// @ts-check
/** Étiquettes du journal de match : ce qui a pesé, coché après la partie. */
import { matchResult } from './matchStats.js';
import { t } from './i18n.js';

export const MATCH_TAGS = ['mulligan', 'runes', 'tempo', 'erreur', 'chance'];

/** @param {string} tag */
export const tagLabel = (tag) => ({
  mulligan: t('matchs.tag_mulligan'), runes: t('matchs.tag_runes'), tempo: t('matchs.tag_tempo'),
  erreur: t('matchs.tag_erreur'), chance: t('matchs.tag_chance'),
}[tag] || tag);

/** @param {string[]|undefined} tags @param {string} tag @returns {string[]} */
export const toggleTag = (tags, tag) => (tags?.includes(tag) ? tags.filter(x => x !== tag) : [...(tags || []), tag]);

/** @param {Array<{tags?: string[], deleted?: any, result?: string, games?: any[]}>} matches */
export function tagFrequencies(matches) {
  return MATCH_TAGS.map(tag => {
    const list = matches.filter(m => m && !m.deleted && m.tags?.includes(tag));
    return { tag, n: list.length, losses: list.filter(m => matchResult(m) === 'loss').length };
  }).filter(r => r.n).sort((a, b) => b.n - a.n);
}
