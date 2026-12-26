// Parité Java (SalleHost.java) / référence JS (salleHost.js) : compile et lance
// tests/java/com/riftmancer/app/SalleHostParityTest.java sur tests/fixtures/salle-parity.json.
// Ignoré (skip) si javac/java ne sont pas installés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const has = (cmd) => {
  const r = spawnSync(cmd, ['-version'], { encoding: 'utf8' });
  return !r.error && r.status === 0;
};

// Le verdict est le code de sortie du programme Java (il sort à 1 s'il y a un écart).
const skip = !(has('javac') && has('java')) ? 'javac/java absents' : false;

function runJava(main) {
  const out = mkdtempSync(path.join(tmpdir(), 'salle-java-'));
  const src = [
    'android/app/src/main/java/com/riftmancer/app/SalleHost.java',
    'android/app/src/main/java/com/riftmancer/app/Json.java',
    `tests/java/com/riftmancer/app/${main}.java`,
  ].map(p => path.join(root, p));
  const c = spawnSync('javac', ['-encoding', 'UTF-8', '-d', out, ...src], { cwd: root, encoding: 'utf8' });
  assert.equal(c.status, 0, c.stderr);
  const r = spawnSync('java', ['-cp', out, `com.riftmancer.app.${main}`], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
}

test('parité salle Java / JS : 0 écart', { skip }, () => runJava('SalleHostParityTest'));
test('salle du téléphone : sauvegarde et reprise', { skip }, () => runJava('SalleHostPersistTest'));
