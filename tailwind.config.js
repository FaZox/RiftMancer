/** @type {import('tailwindcss').Config} */
// Design « Hextech » : bleu nuit + or, angles nets (biseautés via .hex-cut).
// Deux univers (PLAN-jeux-arene.md) : les couleurs passent par des variables CSS
// (src/index.css :root), redéfinies sous [data-universe="jeux"] → identité Arène.
const cssVar = (name) => `rgb(var(${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Fonds (900 → 600) et textes (500 → 100), du plus sombre au plus clair.
        rift: {
          900: cssVar('--rift-900'), // fond de l'app
          800: cssVar('--rift-800'), // surfaces (cartes, barres)
          700: cssVar('--rift-700'), // surfaces en relief, champs
          600: cssVar('--rift-600'), // bordures
          500: cssVar('--rift-500'), // texte discret (≥ 4.5:1 sur le fond)
          400: cssVar('--rift-400'), // texte secondaire
          300: cssVar('--rift-300'),
          200: cssVar('--rift-200'),
          100: cssVar('--rift-100'), // texte principal
        },
        gold: {
          600: cssVar('--gold-600'),
          500: cssVar('--gold-500'), // boutons principaux
          400: cssVar('--gold-400'), // texte accent, éléments actifs
          300: cssVar('--gold-300'),
        },
        // State colours (AMELIORATIONS-APPLI.md B.1): never the only signal — always an icon or a word too.
        state: {
          ok: '#7fd6a4', // price up, success, « à jour »
          warn: '#f0c27a', // to confirm, estimated, update available
          bad: '#ff8a80', // price down, error, banned, delete
          info: '#8fb8e8', // neutral information, new
        },
        // Couleurs officielles des 6 domaines de Riftbound
        domain: {
          fury: '#e2463a',
          calm: '#3fb27f',
          mind: '#3a8fd9',
          body: '#e8863a',
          chaos: '#9b5de5',
          order: '#e3c04a',
          colorless: '#8a93a6',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        body: ['"Source Sans 3"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      // Angles nets : le style Hextech remplace les grands arrondis.
      borderRadius: {
        sm: '1px',
        DEFAULT: '2px',
        md: '3px',
        lg: '3px',
        xl: '4px',
        '2xl': '6px',
        '3xl': '8px',
      },
    },
  },
  plugins: [],
};
