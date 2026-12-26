# Traduction (FR / EN) — clés stables `t()`

Migration L15 terminée : tout texte visible est `t('domaine.cle', vars)` (`src/lib/i18n.js`). `tx` / `tp`, les anciens dictionnaires `src/i18n/en.js` + `en/part*` et le codemod n'existent plus (historique git).

## Nouveau texte visible (règle)
1. `t('domaine.cle', { n })`. Domaines : nav, collection, cartes, souhaits, valeur, boites, echanges, scanner, decks, matchs, tournois, meta, codex, cercle, reglages, commun.
2. Ajouter la clé aux DEUX fichiers `src/i18n/fr/<domaine>.js` et `src/i18n/en/<domaine>.js` (mêmes clés). Changer la phrase FR ne casse pas l'anglais.
3. Pluriel : valeur `{ one: '{n} carte', other: '{n} cartes' }` (FR et EN), appel `t('cartes.carte', { n })` (`Intl.PluralRules` : en français 0 et 1 sont au singulier). Jamais « carte(s) » ni `{s}`. Plusieurs nombres dans une phrase : une clé plurielle par nombre, assemblées par une clé chaîne (`{cards}, {lines}`). `n` peut être un nombre déjà formaté (« 1 234 »).
4. Dates, nombres, prix : `fmtDate`, `fmtNumber`, `fmtPrice` (Intl, langue de l'app).
5. Repli : anglais manquant → texte français ; clé inconnue → la clé elle-même (visible, le test la signale).
6. JSX : pas de texte en dur (règle ESLint `no-restricted-syntax` sur `JSXText`, en `error` ; marques, unités et sigles dans `JSX_TEXT_EXCEPTIONS` de `eslint.config.js`).

## Tests
`tests/i18n.test.mjs` : mêmes clés FR/EN, mêmes formes (chaîne / pluriel), mêmes `{valeurs}`, chaque `t('…')` du code existe et a une clé écrite en dur, aucun `tx(` / `tp(` dans `src`. `scripts/i18n-extract.mjs` : inventaire des clés utilisées / inconnues.

