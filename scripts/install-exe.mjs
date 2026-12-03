/**
 * Installe l'installeur NSIS généré en mode SILENCIEUX (`/S`) — plus besoin de
 * cliquer à la main dans l'assistant.
 *
 *   node scripts/install-exe.mjs --test   → release/RiftMancer Test Setup <version>.exe
 *   node scripts/install-exe.mjs          → release/RiftMancer Setup <version>.exe (production :
 *                                           JAMAIS automatiquement, voir AGENTS.md règle 5)
 *
 * Ou en une commande (build + install) : `npm run desktop:exe:test:install`
 *
 * Vérifie ensuite le dossier d'installation (%LOCALAPPDATA%\Programs\…) et
 * rappelle où sont les données / le port de sync de la version installée.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const test = process.argv.includes('--test');
const rel = join(process.cwd(), 'release');
const prefix = test ? 'RiftMancer Test Setup' : 'RiftMancer Setup';
const name = readdirSync(rel).filter(f => f.startsWith(prefix) && f.endsWith('.exe')).sort().pop();
if (!name) {
  console.error(`Aucun "${prefix}*.exe" dans release/ — lance d'abord : npm run desktop:exe${test ? ':test' : ''}`);
  process.exit(1);
}

const exe = join(rel, name);
console.log(`Installation silencieuse (NSIS /S) : ${name}`);
const r = spawnSync(exe, ['/S'], { stdio: 'inherit' });
if (r.error) { console.error('Lancement impossible :', r.error.message); process.exit(1); }
if (r.status !== 0) { console.error(`Échec de l'installeur (code ${r.status})`); process.exit(r.status ?? 1); }

const dir = join(process.env.LOCALAPPDATA || '', 'Programs', test ? 'RiftMancer Test' : 'RiftMancer');
const main = join(dir, test ? 'RiftMancer Test.exe' : 'RiftMancer.exe');
if (existsSync(main)) {
  console.log(`✓ Installé : ${main}`);
  console.log(`  modifié le ${statSync(main).mtime.toLocaleString('fr-FR')}`);
  console.log(`  données : %APPDATA%\\riftmancer${test ? '-test' : ''} · port de sync ${test ? 47322 : 47321} · raccourci « ${test ? 'RiftMancer Test' : 'RiftMancer'} » dans le menu Démarrer`);
} else {
  console.warn(`Installeur terminé mais ${main} est introuvable — vérifie le dossier : ${dir}`);
}
