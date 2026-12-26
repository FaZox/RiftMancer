/**
 * The card content (Riot Games’ pictures, names and texts, riftboundfr.fr’s
 * French texts) is not part of the public repository: it lives in
 * public/card-hashes.json and public/cards/ on the machines that have it, and
 * comes from a content folder (`npm run content:import`) or from the official
 * gallery (`npm run catalog:update`). What is never published:
 * PUBLIC_EXCLUDED (scripts/public-export.mjs).
 */
import { existsSync, openSync, readSync, closeSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/** Paths kept out of the public repository (prefixes, relative to the root, « / » separators). */
export const PUBLIC_EXCLUDED = [
  ['public/cards/', 'images des cartes (Riot Games)'],
  ['public/card-hashes.json', 'catalogue : noms et textes des cartes (Riot Games, riftboundfr.fr)'],
  ['model/textures/', 'textures DTD (licence de recherche seulement)'],
  ['model/distractors/', 'images d’arrière-plan de licence inconnue'],
  ['model/manual-cards/', 'image d’une carte (Riot Games)'],
  ['docs/maquettes/', 'maquettes avec des captures de cartes'],
  ['archive/maquettes/', 'maquettes de design archivées, avec des images de cartes et de boosters'],
  ['src/lib/situation/', 'simulateur de situation privé'],
  ['src/components/jeux/situationViews.jsx', 'simulateur de situation privé'],
  ['src/components/jeux/situation.css', 'simulateur de situation privé'],
  ['tests/situation.test.mjs', 'simulateur de situation privé'],
  ['CLAUDE.md', 'notes de travail de Claude Code (privées)'],
  ['AGENTS.md', 'notes de travail des assistants (privées)'],
  ['.vibe/', 'notes de travail des assistants (privées)'],
  ['.agents/', 'notes de travail des assistants (privées)'],
  ['.codex/', 'notes de travail des assistants (privées)'],
  ['docs/lots/', 'notes de travail des assistants (privées)'],
  ['scripts/backup-docs.mjs', 'copie de la documentation sur ce PC'],
  ['docs/dev/', 'documentation technique (gardée sur le PC)'],
  ['docs/BASE-DE-DONNEES.md', 'documentation technique (gardée sur le PC)'],
  ['docs/DATABASE.md', 'documentation technique (gardée sur le PC)'],
  ['DEV_NOTES.md', 'documentation technique (gardée sur le PC)'],
  ['CHANGELOG.md', 'documentation technique (gardée sur le PC)'],
  ['docs/PLAN-autonomie.md', 'notes de travail des assistants (privées)'],
  ['maquettes/', 'notes de travail des assistants (privées)'],
  ['dist/cards/', 'images des cartes (Riot Games), dans le build web suivi'],
  ['dist/card-hashes.json', 'catalogue (Riot Games), dans le build web suivi'],
  ['public/card-texts-fr.json', 'traductions des textes de cartes (Riot Games)'],
  ['public/rulings-fr.json', 'traductions de la FAQ officielle (Riot Games)'],
  ['dist/card-texts-fr.json', 'traductions des textes de cartes (Riot Games)'],
  ['dist/rulings-fr.json', 'traductions de la FAQ officielle (Riot Games)'],
  ['tests/fixtures/monde/', 'pages enregistrées de sites tiers'],
];

/** Why `rel` stays out of the public repository, or null. */
export function excludedReason(rel) {
  const hit = PUBLIC_EXCLUDED.find(([p]) => (p.endsWith('/') ? rel.startsWith(p) : rel === p));
  return hit ? hit[1] : null;
}

function lfsPointer(file) {
  try {
    const fd = openSync(file, 'r');
    const head = Buffer.alloc(40);
    readSync(fd, head, 0, 40, 0);
    closeSync(fd);
    return head.toString('utf8').startsWith('version https://git-lfs');
  } catch { return true; }
}

/** The card content is here: the catalog and real pictures (not Git LFS pointers). */
export function hasCardContent(root) {
  const catalog = join(root, 'public', 'card-hashes.json');
  const sample = join(root, 'public', 'cards', 'ogn-001-298.webp');
  return existsSync(catalog) && existsSync(sample) && !lfsPointer(sample);
}

/** A test file that reads the card content: it says so (« @needs-card-content » at the top), or loads the catalog. */
/**
 * Public build (GitHub release): the built app (`dist/`, `dist-mobile/`)
 * without the card content — pictures and catalog. It starts with
 * catalog-base.json and gets the cards on first launch (NoCards.jsx).
 * Returns the number of files removed.
 */
export function stripCardContent(dir) {
  if (!existsSync(join(dir, 'catalog-base.json'))) throw new Error(`${dir}/catalog-base.json absent : l’appli sans cartes ne démarrerait pas (npm run catalog:base).`);
  let removed = 0;
  const cards = join(dir, 'cards');
  if (existsSync(cards)) {
    const count = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(join(d, e.name)) : 1), 0);
    removed += count(cards);
    rmSync(cards, { recursive: true, force: true });
  }
  if (existsSync(join(dir, 'card-hashes.json'))) { rmSync(join(dir, 'card-hashes.json')); removed++; }
  // the French card texts and FAQ (Riot Games): same rule as PUBLIC_EXCLUDED
  for (const f of ['card-texts-fr.json', 'rulings-fr.json']) if (existsSync(join(dir, f))) { rmSync(join(dir, f)); removed++; }
  // sym/, sets/ and sealed/ (symbols, boosters, sealed products) stay: owner's decision, 26/12/2026
  return removed;
}

/** Card content inside a built app: paths under `prefix` (« assets/public/ » in the APK, « dist/ » in the PC app). */
export function cardContentIn(paths, prefix) {
  return paths.filter(p => p.startsWith(prefix) && (p.startsWith(`${prefix}cards/`) || ['card-hashes.json', 'card-texts-fr.json', 'rulings-fr.json'].includes(p.slice(prefix.length))));
}

/** Files kept out of the public repository that some tests read (saved pages, FR translations). */
export function hasPrivateFiles(root) {
  return ['tests/fixtures/monde', 'public/card-texts-fr.json', 'public/rulings-fr.json'].every(p => existsSync(join(root, p)));
}

export function needsPrivateFiles(src) {
  return /^\/\/ @needs-private-files/m.test(src);
}

export function needsCardContent(src) {
  return /@needs-card-content|loadCatalog\(/.test(src);
}
