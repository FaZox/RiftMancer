// ESLint (npm run lint): JavaScript rules + React + React hooks.
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';

/** Textes JSX permis tels quels (marques, formats, unités) : jamais traduits. */
const JSX_TEXT_EXCEPTIONS = ['RiftMancer', 'Riftbound France', 'Riftbound', 'PNG', 'CSV', 'JSON', 'PDF', 'OK', 'Bo3', 'Bo1', 'XP', 'EN', 'FR', 'TCG', 'URL', 'RIFT', 'ARÈNE', 'JEUX', 'Discord', 'Cardmarket', 'OpenRift', 'RiftAtlas', 'riftbound.org', 'playriftbound.com', 'FAQ', 'Standard', 'foil', 'VS', 'vs', 'QR', 'OR', 'TIER', 'PTS', 'pts', 'OMW', 'min', 'px', 'txt'];

export default [
  {
    ignores: ['dist/**', 'dist-mobile/**', 'release/**', 'android/**', 'public/**', 'model/**', 'node_modules/**', '.claude/**', 'archive/**', 'ruling_assistant_export/**', 'test-results/**'],
  },
  js.configs.recommended,
  {
    files: ['src/**/*.{js,jsx}'],
    plugins: { react, 'react-hooks': reactHooks },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, __BUILD_TIME__: 'readonly', __APP_VERSION__: 'readonly', __SITUATION__: 'readonly' },
    },
    settings: { react: { version: '18.2' } },
    rules: {
      ...react.configs.recommended.rules,
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      'react/no-unescaped-entities': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'no-unused-vars': ['error', { args: 'none', ignoreRestSiblings: true, varsIgnorePattern: '^_' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    // Taille des fichiers : erreur au-delà de 800 lignes.
    files: ['src/**/*.{js,jsx}', 'electron/**/*.{js,cjs,mjs}'],
    rules: { 'max-lines': ['error', { max: 800, skipBlankLines: true, skipComments: true }] },
  },
  {
    // L15 : plus de texte français écrit en dur dans le JSX → t('domaine.clé'). « warn » tant que la migration
    // n'est pas finie (elle passera en « error » avec le dernier worker). Exceptions : symboles, noms propres, unités.
    files: ['src/**/*.jsx'],
    rules: {
      'no-restricted-syntax': ['error', {
        selector: "JSXText[value=/^(?!(?:[^A-Za-zÀ-ÿ]*(?:" + JSX_TEXT_EXCEPTIONS.map(w => w.replace(/\./g, '\\.')).join('|') + "))*[^A-Za-zÀ-ÿ]*$)[^]*[A-Za-zÀ-ÿ]{2}/]",
        message: "Texte écrit en dur dans le JSX : utiliser t('domaine.clé') (src/lib/i18n.js).",
      }],
    },
  },
  {
    files: ['electron/**/*.cjs', 'tests/**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    rules: { 'no-unused-vars': ['error', { args: 'none' }], 'no-empty': ['error', { allowEmptyCatch: true }] },
  },
  {
    files: ['scripts/**/*.mjs', 'tests/**/*.mjs', 'vite.config.js', 'eslint.config.js', '*.config.js'],
    languageOptions: { sourceType: 'module', globals: { ...globals.node } },
    rules: { 'no-unused-vars': ['error', { args: 'none' }], 'no-empty': ['error', { allowEmptyCatch: true }] },
  },
];
