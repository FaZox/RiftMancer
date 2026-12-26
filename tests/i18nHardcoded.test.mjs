// Heuristic: no French text written in the JSX outside t() (text nodes and title/aria-label/placeholder/alt literals).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
// Whitelist: "file:text" fragments allowed (game names, proper nouns kept in French on purpose)
const ALLOW = ['src/components/UniverseTopBar.jsx:21: '];
const FR_WORDS = /\b(le|la|les|des|une|un|du|de la|pour|avec|sans|vos|votre|mon|mes|dans|sur|est|sont|pas|ou|et|aucun|aucune|cette|ces|tout|tous|plus|moins|voir|ajouter|supprimer|annuler|enregistrer|fermer|retour|choisir)\b/i;
const ACCENT = /[àâçéèêëîïôûùüœÀÉÈ]/;

export function findHardcoded(src) {
  const out = [];
  const code = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  const lines = code.split('\n');
  lines.forEach((line, i) => {
    const l = line.replace(/(^|\s)\/\/.*$/, '$1');
    // text nodes: >Some text<  (no braces)
    for (const m of l.matchAll(/>([^<>{}=;]*[A-Za-zÀ-ÿ][^<>{}=;]*)</g)) {
      const s = m[1].trim();
      if (s && (ACCENT.test(s) || (FR_WORDS.test(s) && /\s/.test(s)))) out.push(`${i + 1}: ${s}`);
    }
    // literal attributes
    for (const m of l.matchAll(/\b(?:title|aria-label|placeholder|alt)="([^"]+)"/g)) {
      const s = m[1];
      if (ACCENT.test(s) || (FR_WORDS.test(s) && /\s/.test(s))) out.push(`${i + 1}: ${s}`);
    }
  });
  return out;
}

test('no French text written in the JSX outside t()', () => {
  const bad = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) { if (n !== 'i18n') walk(p); } else if (/\.jsx$/.test(n)) {
    const rel = relative(root, p).replace(/\\/g, '/');
    for (const f of findHardcoded(readFileSync(p, 'utf8'))) if (!ALLOW.some(a => `${rel}:${f}`.includes(a))) bad.push(`${rel}:${f}`);
  } } };
  walk(join(root, 'src'));
  assert.deepEqual(bad, [], 'texts to move into t(...) or to whitelist');
});
