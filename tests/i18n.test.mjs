// Translation (src/lib/i18n.js): every text of the interface has its English version, and the language rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { collectTexts } from '../scripts/i18n-extract.mjs';
import FR_KEYS from '../src/i18n/fr/index.js';
import EN_KEYS from '../src/i18n/en/index.js';
import { DOMAINS } from '../scripts/i18n-domains.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

test('no old tx / tp left, no t() with a computed key', () => {
  const { dynamic } = collectTexts(root);
  assert.deepEqual(dynamic, [], 't() takes a written key (the check reads them)');
  const old = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.jsx?$/.test(n) && /\b(tx|tp)\(/.test(readFileSync(p, 'utf8'))) old.push(p); } };
  walk(join(root, 'src'));
  assert.deepEqual(old, [], 'tx( / tp( are gone (stable keys t())');
});

test('stable keys: same keys in French and English, same shapes, every t(\'domain.key\') of the code exists', () => {
  const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).filter(p => !/^(v|s)\d*$/.test(p)).sort();
  const forms = (v) => (typeof v === 'string' ? [v] : [v.one, v.other]);
  assert.deepEqual(Object.keys(FR_KEYS).filter(k => !(k in EN_KEYS)).slice(0, 20), [], 'keys without English');
  assert.deepEqual(Object.keys(EN_KEYS).filter(k => !(k in FR_KEYS)).slice(0, 20), [], 'English keys without French');
  for (const [k, fr] of Object.entries(FR_KEYS)) {
    const en = EN_KEYS[k];
    assert.ok(DOMAINS.includes(k.split('.')[0]), `unknown domain: ${k}`);
    assert.equal(typeof en, typeof fr, `${k}: string in one language, plural in the other`);
    if (typeof fr === 'object') assert.deepEqual(Object.keys(fr).sort(), ['one', 'other'], `${k}: a plural is { one, other }`);
    forms(fr).forEach((f, i) => {
      const e = forms(en)[i];
      assert.deepEqual(ph(e), ph(f), `${k}: same {values} in French and English`);
      assert.equal(/^\s/.test(e), /^\s/.test(f), `${k}: leading space`);
      assert.equal(/\s$/.test(e), /\s$/.test(f), `${k}: trailing space`);
    });
  }
  const { tkeys } = collectTexts(root);
  const unknown = [...tkeys.keys()].filter(k => !(k in FR_KEYS));
  assert.deepEqual(unknown.slice(0, 20), [], `${unknown.length} t() keys unknown (src/i18n/fr/<domain>.js)`);
});

test('language: English by default, French when the system is French, the choice remembered; plurals per language', async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const setNav = (language) => Object.defineProperty(globalThis, 'navigator', { value: { language, languages: [language] }, configurable: true });
  try {
    const { detectLang, LANG_KEY, DISPLAY_FRENCH_KEY } = await import('../src/lib/uiLang.js');
    setNav('en-US');
    assert.equal(detectLang(), 'en');
    setNav('fr-FR');
    assert.equal(detectLang(), 'fr');
    setNav('de-DE');
    assert.equal(detectLang(), 'en', 'any other language: English');
    store.set(LANG_KEY, 'fr');
    assert.equal(detectLang(), 'fr', 'the choice wins over the system');
    store.clear();
    setNav('en-GB');
    const i18n = await import(`../src/lib/i18n.js?case=${Date.now()}`);
    assert.equal(i18n.getLang(), 'en');
    assert.equal(i18n.t('collection.annuler'), 'Cancel');
    const sample = Object.entries(FR_KEYS).find(([, v]) => typeof v === 'object');
    assert.equal(i18n.t('commun.cle_inconnue'), 'commun.cle_inconnue', 'unknown key: the key itself');
    if (sample) {
      assert.equal(i18n.t(sample[0], { n: 0 }), EN_KEYS[sample[0]].other.replace('{n}', 0), 'English: 0 is plural');
      assert.equal(i18n.t(sample[0], { n: 1 }), EN_KEYS[sample[0]].one.replace('{n}', 1));
    }
    assert.match(i18n.fmtPrice(3.5), /3\.50/, 'en-GB price');
    i18n.setLang('fr', { reload: false });
    assert.equal(store.get(LANG_KEY), 'fr');
    assert.equal(store.get(DISPLAY_FRENCH_KEY), '1', 'card names follow the language');
    assert.equal(i18n.t('collection.annuler'), 'Annuler');
    if (sample) {
      assert.equal(i18n.t(sample[0], { n: 0 }), FR_KEYS[sample[0]].one.replace('{n}', 0), 'French: 0 is singular (Intl.PluralRules)');
      assert.equal(i18n.t(sample[0], { n: 2 }), FR_KEYS[sample[0]].other.replace('{n}', 2));
    }
    assert.equal(i18n.locale(), 'fr-FR');
    i18n.setLang('en', { reload: false });
    assert.equal(store.get(DISPLAY_FRENCH_KEY), '0');
    assert.equal(i18n.locale(), 'en-GB');
  } finally {
    if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator;
    delete globalThis.localStorage;
  }
});

test('PC app (main process): every etx text has its English, the language follows the app', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const { EN: MAIN_EN, etx, setMainLang } = require('../electron/i18n.cjs');
  const { readFileSync, readdirSync } = await import('node:fs');
  const used = new Set();
  for (const f of readdirSync(new URL('../electron/', import.meta.url)).filter(n => n.endsWith('.cjs') && n !== 'i18n.cjs')) {
    const src = readFileSync(new URL(`../electron/${f}`, import.meta.url), 'utf8');
    for (const m of src.matchAll(/\betx\('((?:[^'\\]|\\.)*)'/g)) used.add(m[1]);
  }
  for (const k of ['Cartes', 'Traductions françaises', 'Cartes bannies']) used.add(k); // LABEL of content.cjs
  const missing = [...used].filter(k => !(k in MAIN_EN));
  assert.deepEqual(missing, [], 'texts of the main process without English');
  assert.equal(etx('Adresse non autorisée.'), 'Adresse non autorisée.', 'plain Node (tests): French');
  setMainLang('en');
  assert.equal(etx('Pack refusé : fichier manquant ({name}).', { name: 'x.json' }), 'Pack refused: file missing (x.json).');
  setMainLang('fr');
});
