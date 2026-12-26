import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'src/styles';
const walk = (d) => readdirSync(d).flatMap((n) => {
  const p = join(d, n);
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.css') ? [p] : [];
});
const files = walk(ROOT);
const read = (p) => readFileSync(p, 'utf8');

// Plafonds : 0 depuis L13c.
const MAX_HEX = 0;
const MAX_IMPORTANT = 0;

test('aucune valeur --font-* entre guillemets doublés', () => {
  for (const f of files) {
    const bad = read(f).split('\n').filter((l) => /--font-[\w-]*\s*:\s*'"/.test(l));
    assert.deepEqual(bad, [], f);
  }
});

test('tokens.css définit les variables sémantiques pour les deux univers', () => {
  const css = read(join(ROOT, 'tokens.css'));
  const names = ['bg', 'surface', 'surface-2', 'border', 'text', 'text-muted', 'accent', 'accent-text', 'danger', 'success', 'warning', 'focus'].map((n) => `--c-${n}`);
  const jeuxAt = css.indexOf('[data-universe="jeux"]');
  assert.ok(jeuxAt > 0, 'bloc jeux absent');
  const defaults = css.slice(0, jeuxAt);
  const jeux = css.slice(jeuxAt);
  for (const n of names) {
    assert.match(defaults, new RegExp(`${n}\\s*:`), `${n} (collection)`);
    assert.match(jeux, new RegExp(`${n}\\s*:`), `${n} (jeux)`);
  }
});

test('couleurs hexadécimales hors tokens.css : plafond figé', () => {
  let n = 0;
  for (const f of files) {
    if (f.replace(/\\/g, '/').endsWith('/tokens.css')) continue;
    n += (read(f).match(/#[0-9a-fA-F]{3,8}\b/g) || []).length;
  }
  assert.ok(n <= MAX_HEX, `${n} couleurs hex > plafond ${MAX_HEX}`);
});

test('aucun !important dans les feuilles de style', () => {
  let n = 0;
  for (const f of files) n += (read(f).match(/!important/g) || []).length;
  assert.ok(n <= MAX_IMPORTANT, `${n} !important > plafond ${MAX_IMPORTANT}`);
});
