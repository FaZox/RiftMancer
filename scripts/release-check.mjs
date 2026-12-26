/**
 * npm run release:check [-- <dossier>]
 * Checks distribution packages (lot 2.2): by default every folder release/v*.
 * Fails when a package holds the signing key, a database, bench photos or
 * data, training files, a .env, a test version, or a file that does not match
 * EMPREINTES.txt. Looks inside the APK and inside the PC app (release/win-unpacked).
 * A public package (release/v<version>-public/) must hold no card content.
 * Then the version gates (lot L18, scripts/lib/gates.mjs): E2E PC, axe-core, build,
 * bundle budget, eval:matcher / eval:detector without regression against
 * docs/baseline-ia.json; with --android, the minimal scenario on a connected phone.
 * --save-baseline: writes docs/baseline-ia.json from the current eval reports.
 * First: the Electron of the PC app still maintained and up to date (check-electron.mjs).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename, join, resolve } from 'node:path';
import { checkReleaseDir } from './lib/release.mjs';
import { checkElectron } from './check-electron.mjs';
import { evalRegressions, gateSteps, makeBaseline } from './lib/gates.mjs';

const flags = process.argv.slice(2).filter(a => a.startsWith('--'));
const arg = process.argv.slice(2).find(a => !a.startsWith('--'));
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };

if (flags.includes('--save-baseline')) {
  const b = makeBaseline({ matcher: readJson('model/eval-report.json'), detector: readJson('model/eval-detector.json') });
  writeFileSync('docs/baseline-ia.json', JSON.stringify(b, null, 2) + '\n');
  console.log('docs/baseline-ia.json écrit.');
  process.exit(0);
}

const dirs = arg ? [resolve(arg)]
  : existsSync('release') ? readdirSync('release').filter(d => /^v\d+\.\d+\.\d+(-public)?$/.test(d)).map(d => resolve('release', d)) : [];
if (!dirs.length) {
  console.error('Aucun paquet à vérifier (dossier release/v<version>/ introuvable).');
  process.exit(1);
}
let failed = !checkElectron();
for (const dir of dirs) {
  const version = /^v(\d+\.\d+\.\d+)(-public)?$/.exec(basename(dir))?.[1];
  const publicPackage = basename(dir).endsWith('-public');
  const { problems, notes } = checkReleaseDir(dir, { version, winUnpacked: resolve('release', 'win-unpacked'), publicPackage });
  console.log(`\n${join('release', basename(dir))} : ${problems.length ? `${problems.length} problème(s)` : 'rien d’interdit'}`);
  for (const p of problems) console.log(`  ✗ ${p}`);
  for (const n of notes) console.log(`  · ${n}`);
  if (problems.length) failed = true;
}

// Version gates: every one must pass.
const gateFailures = [];
for (const s of gateSteps({ android: flags.includes('--android') })) {
  console.log(`\n▶ ${s.label}`);
  const [cmd, ...args] = s.cmd;
  const exe = s.id === 'android' ? (process.platform === 'win32' ? 'gradlew.bat' : './gradlew') : cmd;
  const run = spawnSync(exe, args, { cwd: s.cwd, stdio: 'inherit', shell: true });
  if (run.status !== 0) gateFailures.push(s.label);
}
const regress = evalRegressions({ baseline: readJson('docs/baseline-ia.json'), matcher: readJson('model/eval-report.json'), detector: readJson('model/eval-detector.json') });
for (const p of regress) { console.log(`  ✗ ${p}`); gateFailures.push(p); }
if (gateFailures.length) { console.log(`\nBarrières en échec : ${gateFailures.length}`); failed = true; }
if (failed) console.error('\nNe distribue pas ce paquet.');
process.exit(failed ? 1 : 0);
