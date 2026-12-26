/**
 * Perceived performance (startup, opening the Collection, scrolling a long list): npm run perf
 * Runs tests/e2e/perf.cjs in Electron on the built app (dist/, `--build` builds it first).
 * Compares with docs/baseline-perf.json and fails above +20 % (perfRegressions, scripts/lib/gates.mjs).
 * --save-baseline: writes docs/baseline-perf.json from this measure.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { perfRegressions } from './lib/gates.mjs';

const root = resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));
if (process.argv.includes('--build')) {
  const r = spawnSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', shell: true });
  if (r.status) process.exit(r.status);
}
if (!existsSync(join(root, 'dist/index.html'))) { console.error('Appli non construite : « npm run perf -- --build ».'); process.exit(1); }
mkdirSync(join(root, 'test-results'), { recursive: true });
const result = join(root, 'test-results/perf.json');
const electron = createRequire(import.meta.url)('electron');
const env = { ...process.env, DIST: join(root, 'dist'), RESULT: result };
delete env.ELECTRON_RUN_AS_NODE;
const run = spawnSync(electron, [join(root, 'tests/e2e/perf.cjs')], { cwd: root, stdio: 'inherit', env });
if (run.status !== 0 || !existsSync(result)) { console.error('Mesure de performance en échec.'); process.exit(1); }
const now = JSON.parse(readFileSync(result, 'utf8'));
const basePath = join(root, 'docs/baseline-perf.json');
if (process.argv.includes('--save-baseline')) {
  writeFileSync(basePath, JSON.stringify(now, null, 2) + '\n');
  console.log('docs/baseline-perf.json écrit.');
  process.exit(0);
}
const base = existsSync(basePath) ? JSON.parse(readFileSync(basePath, 'utf8')) : null;
const problems = perfRegressions({ baseline: base, current: now });
for (const p of problems) console.log(`  ✗ ${p}`);
process.exit(problems.length ? 1 : 0);
