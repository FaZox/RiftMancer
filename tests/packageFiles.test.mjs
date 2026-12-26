// Chaque fichier src/ importé par le processus principal Electron doit être
// listé dans package.json › build.files, sinon l'appli installée plante au
// lancement (ERR_MODULE_NOT_FOUND, ex. découpage de src/i18n/en.js en parts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const root = join(dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const files = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).build.files;

const toRe = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  .replace(/\*\*\/\*/g, '§').replace(/\*\*/g, '§').replace(/\*/g, '[^/]*').replace(/§/g, '.*') + '$');
const include = files.filter(f => !f.startsWith('!')).map(toRe);
const packaged = (rel) => include.some(re => re.test(rel));

test('les imports relatifs des fichiers src/ empaquetés sont tous empaquetés', () => {
  const queue = files.filter(f => f.startsWith('src/') && !f.includes('*'));
  const seen = new Set();
  const missing = [];
  while (queue.length) {
    const rel = queue.pop();
    if (seen.has(rel)) continue;
    seen.add(rel);
    const src = readFileSync(join(root, rel), 'utf8');
    for (const m of src.matchAll(/(?:import|export)[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
      const dep = relative(root, join(root, dirname(rel), m[1] || m[2])).replace(/\\/g, '/');
      if (!existsSync(join(root, dep))) continue;
      if (!packaged(dep)) missing.push(`${dep} (importé par ${rel})`);
      queue.push(dep);
    }
  }
  assert.deepEqual(missing, [], 'Ajouter ces fichiers à package.json › build.files');
});
