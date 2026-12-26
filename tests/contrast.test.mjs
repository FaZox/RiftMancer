import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contrastRatio, parsePrimitives, parseSemantics } from '../src/lib/contrast.js';

const css = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const prim = parsePrimitives(css);
const colInfo = css.indexOf('/* ── Sémantiques : Collection');
const jeuxInfo = css.indexOf('[data-universe="jeux"]');
const univers = {
  collection: parseSemantics(css.slice(colInfo, css.indexOf('/* ── Échelles', colInfo))),
  jeux: parseSemantics(css.slice(jeuxInfo)),
};
// [texte, fond, minimum] : 4,5 pour le texte courant ; les accents sont aussi utilisés en petits textes.
const PAIRS = [
  ['text', 'bg', 4.5], ['text', 'surface', 4.5], ['text', 'surface-2', 4.5],
  ['text-muted', 'bg', 4.5], ['text-muted', 'surface', 4.5], ['text-muted', 'surface-2', 4.5],
  ['accent', 'bg', 4.5], ['accent', 'surface', 4.5], ['accent', 'surface-2', 4.5],
  ['accent-text', 'accent', 4.5],
  ['danger', 'bg', 4.5], ['danger', 'surface', 4.5], ['success', 'surface', 4.5], ['warning', 'surface', 4.5],
  ['focus', 'bg', 3], ['border', 'bg', 1.2],
];

test('contraste WCAG AA des tokens', () => {
  const fails = [];
  for (const [u, sem] of Object.entries(univers)) {
    for (const [fg, bg, min] of PAIRS) {
      const a = prim[sem[fg]], b = prim[sem[bg]];
      assert.ok(a && b, `${u}: token manquant ${fg}/${bg}`);
      const r = contrastRatio(a, b);
      if (r < min) fails.push(`${u} ${fg} sur ${bg} : ${r.toFixed(2)} < ${min}`);
    }
  }
  assert.deepEqual(fails, []);
});

// Primitives utilisées directement par les classes Tailwind (text-rift-500, text-gold-600…), par univers.
const DIRECT = {
  collection: { 'rift-500': 'slate-500', 'gold-600': 'gold-600', 'gold-500': 'gold-500', bgs: ['night-900', 'night-800', 'night-700'] },
  jeux: { 'rift-500': 'carbon-500', 'gold-600': 'cyan-600', 'gold-500': 'cyan-500', bgs: ['carbon-900', 'carbon-800', 'carbon-700'] },
};
test('contraste des petits textes rift-500 / gold-500 / gold-600 sur les fonds', () => {
  const fails = [];
  for (const [u, d] of Object.entries(DIRECT)) {
    for (const k of ['rift-500', 'gold-600', 'gold-500']) {
      for (const bg of d.bgs) {
        const r = contrastRatio(prim[d[k]], prim[bg]);
        if (r < 4.5) fails.push(`${u} ${k} sur ${bg} : ${r.toFixed(2)}`);
      }
    }
  }
  assert.deepEqual(fails, []);
});

test('texte noir sur les badges roses (les deux univers)', () => {
  const r = contrastRatio(prim['c-000000'], prim['pink-500']);
  assert.ok(r >= 4.5, `noir sur pink-500 : ${r.toFixed(2)}`);
});
