# Accessibilité (WCAG AA) — lot L14

## Ce qui est en place
- **Actions = `<button type="button">`** (classe `btn-reset` pour remettre le style à zéro). Quand le conteneur cliquable contient déjà des boutons, `asButton()` (`src/lib/a11yProps.js`) donne `role="button"`, `tabIndex=0` et Entrée/Espace.
- **Fonds de modale** : `div aria-hidden="true"` frère du panneau (`ModalFrame`, `TrapBox` dans `src/components/common/`). Échap ferme.
- **Piège à focus** : `src/lib/focusTrap.js` (pur) + hook `useFocusTrap`. Appliqué à `Sheet`, `Dialog`, `SearchPalette`, `ModalFrame`, `TrapBox`. Focus au premier élément (ou `[data-dialog-main]`), Tab boucle, retour du focus à l'ouvreur.
- **Cibles tactiles** : `.mapp button { min-width/min-height: 44px }` (`src/styles/touch.css`), barres `.tabbar` en grille sans débordement.
- **Contraste** : `tests/contrast.test.mjs` (module `src/lib/contrast.js`) vérifie tous les couples des tokens dans les deux univers (≥ 4,5). Correction faite : `--p-cyan-600` 10 138 163 → 14 150 176 (et `--g6` d'`arena.css`).
- **axe-core** : `npm run build` puis `npm run test:a11y` (`tests/e2e/a11y.cjs`, 4 contextes × 3 pages : téléphone/PC × Collection/Jeux). Échoue sur `serious`/`critical`. Rapport JSON : variable `OUT`.
- Laissés en `div onClick` volontairement : zones « clic hors du contenu » (fond de la fiche `CardReliquary`, liste des souhaits pour refermer un balayage, dossier de la fiche, calque de la caméra) l'écran de célébration (Échap ferme), le zoom d'une carte dans la construction limitée (`bo-zoom`, bouton Fermer focalisé) et les calques qui ne font que bloquer la propagation.
- **Textes** : 12 px au minimum partout, classes et styles en ligne des `.jsx` compris (L13).
- **Badges roses** : texte noir (5,8:1), vérifié par `tests/contrast.test.mjs`.
- **Volets** : un seul chevron, défini dans `src/index.css` ; un `summary` qui a sa propre marque porte `own-mark`.
- `test:a11y` et `test:e2e` lisent `dist/` : lancer `npm run build` avant.
- **Focus jamais caché** : `scroll-margin-block` sur les éléments focalisables (`touch.css`).
- **Glisser** : chaque glisser a un bouton (cartes à ranger → « Mettre des cartes »).

## Liste de contrôle manuelle — à faire par l'utilisateur
NVDA (PC, Windows) puis TalkBack (téléphone Android). Cocher chaque étape.
1. **Démarrage** : l'appli annonce son titre ; Tab atteint la barre de navigation, chaque onglet est annoncé avec son nom.
2. **Navigation clavier seul (PC)** : Tab / Maj+Tab parcourt toute la page, le focus est toujours visible, aucun piège hors modale.
3. **Collection** : une carte est annoncée avec son nom ; Entrée l'ouvre ; Échap ferme la fiche et le focus revient sur la carte.
4. **Feuille / panneau** (ex. filtres) : à l'ouverture le focus entre dedans, Tab boucle, Échap ferme, le focus revient au bouton d'origine.
5. **Boîte de dialogue** (ex. supprimer un deck) : annoncée comme dialogue, le bouton principal est focalisé, Échap annule.
6. **Palette de recherche** (Ctrl+K) : la saisie est annoncée, les résultats se parcourent aux flèches et sont lus.
7. **Scanner** : la liste « À ajouter » se lit, le bouton Replier / Tout voir est annoncé avec son état (déplié / replié).
8. **Jeux** : tableau d'un deck et règles — chaque ligne cliquable est annoncée comme bouton et s'active à Entrée / Espace.
9. **TalkBack (téléphone)** : glisser à droite parcourt dans l'ordre logique ; chaque bouton se touche facilement (≥ 44 px) ; la barre du bas est entièrement atteignable.
10. **Lisibilité** : en grande taille de police système (200 %), aucun texte coupé ; les petits textes en capitales restent lisibles dans les deux univers.
- Pièges axe levés (L14) : nom accessible = texte visible (`label-content-name-mismatch` : `aria-label` doit contenir le texte affiché), pas de bouton dans un `role=button` (`ScoreCounter`), pas d'opacité sur un texte (contraste), boutons icône avec `aria-label` même si un `<span>` est masqué en CSS.

## Téléphone (L7b)
- Parcours « Écrans au téléphone à 390 × 844 et Légende adverse » (`tests/e2e/parcours.cjs`) : écran tactile émulé, signale ce qui dépasse, les textes de bouton à l'étroit et les boutons sous 44 px sur l'écran du dessus.
- Exceptions : `.link`, `.utop-ic`, `.utop-jeux` (zone agrandie par `::after`), onglets `.tabbar` (hexagone incliné décoratif).
