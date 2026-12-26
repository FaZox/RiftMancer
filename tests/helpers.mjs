/**
 * Test helpers: load the real card catalog into the matcher without a
 * browser (no fetch, no model).
 */
import { readFileSync, openSync, readSync, closeSync } from 'node:fs';
import FR_KEYS from '../src/i18n/fr/index.js';

globalThis.__BUILD_TIME__ = 'test';
globalThis.__APP_VERSION__ = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

export async function loadCatalog() {
  const { getMatcher } = await import('../src/lib/cardMatcher.js');
  const m = getMatcher();
  if (!m.cards.length) {
    const json = JSON.parse(readFileSync(new URL('../public/card-hashes.json', import.meta.url), 'utf8'));
    m.cards = json.cards;
    m.byId = new Map(json.cards.map(c => [c.id, c]));
  }
  return m;
}

/**
 * Git LFS files not downloaded (light CI, .github/workflows/ci.yml: checkout
 * without LFS): the card images and the models are then small text pointers.
 * A reason to skip the tests that need them, or false.
 */
function lfsPointer(rel) {
  try {
    const fd = openSync(new URL(`../${rel}`, import.meta.url), 'r');
    const head = Buffer.alloc(40);
    readSync(fd, head, 0, 40, 0);
    closeSync(fd);
    return head.toString('utf8').startsWith('version https://git-lfs');
  } catch { return false; }
}
export const NO_LFS = lfsPointer('public/cards/ogn-001-298.webp') || lfsPointer('public/models/yolo11s-pose-riftbound-dyn.onnx')
  ? 'fichiers Git LFS absents (images des cartes, modèles)' : false;

/**
 * Catalog read from the official gallery only (`npm run catalog:update`): no
 * French card names (those come from `npm run content:import`). A reason to
 * skip the tests that need them, or false.
 */
function hasFrenchNames() {
  try {
    return JSON.parse(readFileSync(new URL('../public/card-hashes.json', import.meta.url), 'utf8')).cards.some(c => c.nameFr);
  } catch {
    return false; // public copy: no catalog at all
  }
}
export const NO_FR = hasFrenchNames() ? false : 'catalogue sans noms français (galerie officielle seule)';

/**
 * Source as written before the translation (src/lib/i18n.js): tests that read
 * the code look for the French texts, now inside tx(). aria-label={tx('X')} →
 * aria-label="X", tx('X') → 'X'.
 */
export function untx(src) {
  const fr = (k) => { const v = FR_KEYS[k]; return v === undefined ? null : (typeof v === 'string' ? v : v.other); };
  const esc = (v) => v.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  return src
    .replace(/=\{t\('([\w.]+)'(?:, \{[^}]*\})?\)\}/g, (m, k) => (fr(k) === null ? m : `="${fr(k)}"`))
    .replace(/\bt\('([\w.]+)'(?:, \{[^}]*\})?\)/g, (m, k) => (fr(k) === null ? m : `'${esc(fr(k))}'`))
    .replace(/=\{tx\('((?:[^'\\]|\\.)*)'\)\}/g, '="$1"').replace(/\btx\(('(?:[^'\\]|\\.)*')\)/g, '$1');
}
