// @ts-check
/**
 * Règles des pastilles des hexagones de « Réglages » (PC et téléphone) :
 * 'ok' = tout va bien (vert), 'warn' = quelque chose à faire (orange),
 * null = neutre. Pures : tests/settingsSections.test.mjs.
 */

export const HOUR = 3600000;
export const DAY = 86400000;

/**
 * @param {Record<string, any>} o
 *   paired    la synchro est appairée (PC : au moins un téléphone ; téléphone : appairé)
 *   lastSync  timestamp de la dernière synchro, ou null
 *   lastBackup timestamp de la dernière sauvegarde, ou null
 *   notices   des mises à jour de contenu en attente (cartes / traductions), ou null
 *   ai        état du moteur IA ('ready' | 'error' | 'loading' | …)
 *   now       timestamp courant (tests)
 */
export function sectionTone({ paired, lastSync, lastBackup, notices, ai, now = Date.now() }) {
  const sync = !paired ? 'warn'
    : lastSync && now - lastSync < 24 * HOUR ? 'ok'
    : lastSync && now - lastSync > 7 * DAY ? 'warn'
    : null;
  const backup = !lastBackup || now - lastBackup >= 7 * DAY ? 'warn' : 'ok';
  const content = notices ? 'warn' : 'ok';
  const scan = ai === 'ready' ? 'ok' : ai === 'error' ? 'warn' : null;
  return { sync, backup, content, scan, price: null, display: null, game: null, help: null, about: null, dev: null };
}
