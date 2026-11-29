# Valeur : « Vitrine des cotes » (PC + téléphone) — fichier de travail

> Préparé le 2026-11-29. **Design choisi par l'utilisateur : « 2 · Vitrine des cotes »** (`maquettes/parties/valeur.html`, design 2), validé avec sa version téléphone (`maquettes/parties/mobile.html`, groupe Valeur).
> Il s'appuie sur la refonte déjà faite (`maquettes/PLAN-refonte-cartes-collection-zoom.md`, dit « **plan refonte** ») : Atelier, Reliquaire, briques communes. Il ne répète pas ce qui y est décrit.
> Les deux autres designs Valeur (Salle des comptes, Courbe et mouvements) et la série « créative » (`maquettes/valeur-designs*.html`) sont **gardés pour plus tard**, pas à implémenter.

---

## 0. Démarrage rapide

```powershell
python -m http.server 5181 --bind 127.0.0.1
```
Lancer depuis la racine du projet, puis ouvrir :
- PC : `http://localhost:5181/maquettes/parties/valeur.html#d2`
- Téléphone : `http://localhost:5181/maquettes/parties/mobile.html` (groupe « Valeur », écrans V1 et V2)

| Fichier | Rôle |
|---|---|
| `maquettes/parties/valeur.html` | Maquette PC (fonction `d2()`). |
| `maquettes/parties/mobile.html` | Maquette téléphone (`valeurList()`, `valeurSheet()`). |
| `maquettes/parties/shell.js` / `shell.css` | Données simulées et styles communs des maquettes « parties » (à **traduire**, pas à copier). |

Les prix, historiques, prix payés et quantités des maquettes sont **simulés**.

---

## 1. Décisions

| Sujet | Décision |
|---|---|
| Principe | La page Valeur devient la **grille de l'Atelier (page Cartes), appliquée à ta collection avec ses prix** : panneau de filtres à gauche, grandes vignettes de cartes avec leur cote, bandeau de chiffres clés en haut, pied collé avec la valeur de la sélection. |
| Remplace | Le tableau de bord actuel (`Dashboard` de `ValuePage.jsx` : 4 KPI, grande courbe, « Par extension », hausses / baisses, `AllCardsTable`). Tout ce qu'il montrait reste accessible (§2.6). |
| Onglets | **Valeur · Statistiques** inchangés. L'onglet Statistiques (`StatsView`) n'est pas refait dans ce lot. |
| Cartes | Toujours **en couleur**, **nom complet** (`displayName` / `getLocalizedName`), tilt / holo comme l'Atelier, clic = **zoom Reliquaire** (avec la liste affichée, ±30 cartes). |
| Une tuile = | **une ligne de `valueData().all`** : une carte **dans une finition** (normale ou foil) ; deux tuiles si on a la carte en normal et en foil, comme le tableau actuel. |
| Prix | Prix de référence choisi dans les réglages (`priceRef()`), foils au prix foil, « ≈ » pour les prix estimés, « sans prix » si inconnu. |
| Mouvements | Le panneau « Mouvements » actuel (`MovementsPanel`) est **gardé**, en bandeau repliable au-dessus de la grille (§2.3). |

---

## 2. PC — `src/desktop/pages/ValuePage.jsx`

### 2.1 Mise en page
```
┌ Valeur · Statistiques ───────────────────────────────────────────────┐
├──────────────┬────────────────────────────────────────────────────────┤
│ Filtres      │ [Valeur][7 j][Plus-value][Prix du]  ~~~courbe 3 mois~~ │ ← bandeau
│ 240 px       ├────────────────────────────────────────────────────────┤
│ recherche    │ 489 cartes · 809 ex.      [Tri ▾] [⟳ Mettre à jour]    │ ← barre
│ afficher     ├────────────────────────────────────────────────────────┤
│ extensions   │  ▓▓ ▓▓ ▓▓ ▓▓ ▓▓ ▓▓   (grille de vignettes avec prix)    │
│ rareté       │                                                        │
│              ├────────────────────────────────────────────────────────┤
│              │ ⬡809  Valeur de la sélection 4 263 €   Part 100 %      │ ← pied
└──────────────┴────────────────────────────────────────────────────────┘
```

### 2.2 Panneau de filtres (gauche, 240 px, même style que `AtelierFilters`)
1. **Recherche** : nom complet (FR / EN) ou numéro.
2. **Afficher** (liste, un seul actif, nombre à droite) :

   | id | Libellé | Règle |
   |---|---|---|
   | `all` | Toutes mes cartes | toutes les lignes |
   | `up` | En hausse · 7 j | `ch > 2` (%) |
   | `down` | En baisse · 7 j | `ch < −2` |
   | `paid` | Avec prix payé | au moins un exemplaire avec `paid` |
   | `foil` | Foils | `foil === true` |
   | `none` | Sans prix | `unit == null` |
3. **Extensions** : boosters (3 par ligne, `setImage()` ; emblème hexagonal pour OGS / promos), bascule multiple, « effacer ».
4. **Rareté** : 5 gemmes, bascule multiple.

### 2.3 Bandeau du haut
- 4 **KPI** (cadre or 20 %, petites capitales + Cinzel 20 px) :
  - **Valeur** : `euro(data.total.value)`, avec en `title` « N exemplaires avec un prix · M sans prix · dont K au prix estimé (≈) » (textes actuels) ;
  - **7 jours** : `data.week.diff` (vert / rouge), « — » sans historique ;
  - **Plus-value** : `paidValue − paid` (vert / rouge), « — » si aucun prix payé ;
  - **Prix du** : date des prix (`prices.priceDate || prices.updatedAt`).
- À droite, **courbe de valeur 3 mois** (aire dorée, `valueHistory(history)`, 52 px de haut). Clic = ouvre la grande courbe (§2.6).
- **Mouvements** : si `MovementsPanel` a des lignes, un bandeau fin « ▲ 3 · ▼ 2 · ◆ 1 mouvements cette semaine » s'affiche sous les KPI ; clic = le déplie (le panneau actuel, inchangé).

### 2.4 Barre de résultats
- Nombre de cartes (Cinzel or) + « · N exemplaires ».
- Filtres actifs en étiquettes (booster, gemme), × pour retirer.
- **Tri** : Valeur totale (défaut) · Prix unitaire · Variation 7 j · Plus-value · Nom · Extension et numéro.
- **Mettre à jour** (`refreshPrices(true)`, icône qui tourne pendant le chargement), avec en `title` « N / M cartes reconnues sur Cardmarket ».
- Filtres + tri retenus entre deux visites (`localStorage`, clé `riftmancer.valueView`).

### 2.5 Vignette (`ValueTile`)
Grille `repeat(auto-fill, minmax(150px, 1fr))`, écart 26 / 16 px.
- La carte (`CardTile` de la refonte, ou sa base) :
  - **hexagone or** en haut à droite : `×n` exemplaires ;
  - en haut à gauche, si |variation 7 j| ≥ 2 % : **étiquette biseautée** `▲ +4,3 %` (fond vert sombre, texte `--ok`) ou `▼ −3,1 %` (rouge) ;
  - **étiquette de prix** centrée sur le bas de la carte, qui dépasse : `22,83 €`, `≈ 29,97 €` ou « sans prix » ;
  - foil : reflet holo permanent + mention « foil » (comme `StatusPill`).
- Dessous, deux lignes :
  - « Total » à gauche, **valeur totale** (prix × n) en Cinzel 14 px à droite ;
  - nom complet (coupé « … ») à gauche, **plus-value** à droite si prix payé (`+1,20 €` vert / `−0,80 €` rouge).
- Rendu progressif (120 tuiles puis plus au défilement), `content-visibility: auto`, miniatures `thumbSrc()`.

### 2.6 Ce qui reste accessible de l'ancien tableau de bord
- **Grande courbe** : clic sur la mini-courbe → feuille / dialogue avec `PriceChart` en grand (périodes 1 / 3 / 6 mois / tout, `CHART_RANGES`) + la phrase actuelle « Prix tendance Cardmarket, sans distinction FR/EN… ».
- **Par extension** : couvert par le filtre Extensions + le pied (valeur et part de la sélection).
- **Hausses / baisses 7 j** : filtres « En hausse / En baisse » + tri « Variation 7 j ».
- **Toutes les cartes triables** : c'est la grille elle-même.
- **Prix pas encore téléchargés** : écran actuel « Télécharger les prix » inchangé.

### 2.7 Pied collé
Hexagone or avec le nombre d'exemplaires de la sélection · « Valeur de la sélection » + total Cinzel 18 px · « Part de la collection » en % · à droite en petit : « Prix tendance Cardmarket · foils au prix foil · ≈ = estimé ».

---

## 3. Téléphone — `src/components/value/ValueTab.jsx` (+ `ValueView.jsx`)

Mêmes données, même logique ; mise en page téléphone (maquette : écrans V1 et V2). Classes scopées sous `.mapp` (`src/index.css`).
- **En-tête** : « Valeur » (Cinzel 24 px or) + 2 boutons carrés : **◔ Statistiques** (bascule vers `StatsView`) et **⟳** (mettre à jour). Le segment Valeur / Statistiques actuel est remplacé par ce bouton.
- **Carte de valeur** (cadre or) : « Valeur de ta collection », **montant Cinzel 28 px**, variation 7 j (vert / rouge), mini-courbe 3 mois à droite. Toucher la courbe = grande courbe en feuille du bas.
- **Rangée de chiffres qui défile** : Plus-value · 30 jours · Cartes cotées · Prix du.
- **Rangée de puces qui défile** : bouton **Filtres** (badge hexagonal = nombre de filtres extensions + rareté) + les 6 choix **Afficher** avec leur nombre.
- Ligne « N cartes · M ex. » + tri (`select` natif).
- **Grille de 2 colonnes** : même vignette que le PC (quantité, flèche 7 j, étiquette de prix, total, nom, plus-value).
- **Pied collé au-dessus de la barre d'onglets** : hexagone (exemplaires) · valeur de la sélection · part %.
- **Feuille de filtres** (`Sheet.jsx`) : Afficher (grille 2 colonnes), boosters qui défilent, 5 gemmes (boutons 44 px), tri ; pied doré « Voir N cartes » (en direct) ; « Tout effacer ».
- Toucher une carte = zoom Reliquaire mobile avec la liste affichée.
- Mouvements : la puce « ▲▼ Mouvements (n) » en tête de la rangée de puces quand il y en a ; toucher = feuille avec `MovementsPanel`.

---

## 4. Données et logique

### 4.1 `src/lib/valueData.js`
Les lignes de `all` ont déjà : `key, cardData, foil, n, unit, estimated, ch, v`. **À ajouter** à chaque ligne :
- `paid` : somme `s.paid × s.quantity` des piles de cette ligne qui ont un prix payé (`null` sinon) ;
- `paidN` : nombre d'exemplaires concernés ;
- `gain` : `unit != null && paid != null ? unit × paidN − paid : null`.
Le total `paid / paidValue / paidCopies` reste calculé comme aujourd'hui.

### 4.2 Logique pure — `src/lib/valueView.js` (testable sous Node)
| Fonction | Rôle |
|---|---|
| `VALUE_FILTERS` + `matchShow(row, id)` | Les 6 choix « Afficher » (§2.2). |
| `filterValueRows(rows, { show, sets, rarities, query, nameOf })` | Filtre complet (recherche sans accents sur nom complet FR / EN et numéro). |
| `VALUE_SORTS` | `v`, `unit`, `ch`, `gain`, `name`, `num` ; valeurs manquantes à la fin. |
| `selectionSummary(rows, total)` | `{ copies, value, share }` pour le pied. |
| `showCounts(rows)` | Nombres affichés à côté des choix. |

### 4.3 Composants
| Fichier | Contenu |
|---|---|
| `src/components/value/ValueTile.jsx` | Vignette §2.5 (PC + téléphone, variante `compact`). |
| `src/components/value/ValueFilters.jsx` | Panneau PC §2.2 (sur le modèle d'`AtelierFilters`). |
| `src/components/value/ValueFilterSheet.jsx` | Feuille téléphone §3. |
| `src/components/value/ValueHeader.jsx` | Bandeau KPI + mini-courbe + mouvements (PC) / carte de valeur (téléphone). |
| `src/components/value/ValueChartDialog.jsx` | Grande courbe §2.6. |

**À modifier** : `ValuePage.jsx` (le `Dashboard` et `AllCardsTable` sont remplacés), `ValueTab.jsx`, `ValueView.jsx` (garder `ValueChart` s'il sert ailleurs), `valueData.js`, `src/index.css`, `help.js`, `en.js`, `DEV_NOTES.md`.

---

## 5. Ordre d'implémentation
1. `valueData.js` (`paid`, `paidN`, `gain`) + `valueView.js` + `tests/valueView.test.mjs` (dans `scripts/run-tests.mjs`).
2. `ValueTile` + `ValueFilters` + `ValueHeader` → nouvelle page PC ; `ValueChartDialog`.
3. Téléphone : `ValueTab` / `ValueView` + `ValueFilterSheet`.
4. Aide, textes, `DEV_NOTES.md`.

Après chaque étape :
```powershell
npm run lint
```
```powershell
npm test
```
```powershell
npm run desktop:exe:test
```
Puis lancer `release/RiftMancer Test Setup <version>.exe` (jamais la production automatiquement). Téléphone : `npm run android:apk:test`. Commits : skill `riftmancer-git`.

---

## 6. Critères d'acceptation
- [ ] PC : panneau de filtres (recherche, Afficher avec nombres, boosters, gemmes) ; bandeau 4 KPI + mini-courbe ; barre (nombre, étiquettes, tri, Mettre à jour) ; grille ; pied.
- [ ] Une tuile par carte **et finition** ; foil reconnaissable ; « ≈ » pour les estimés ; « sans prix » ; flèche 7 j seulement si |%| ≥ 2.
- [ ] Plus-value par carte quand le prix payé est renseigné ; total de plus-value identique à l'actuel.
- [ ] Clic = zoom Reliquaire, ←/→ parcourt la grille affichée.
- [ ] Grande courbe accessible (1 / 3 / 6 mois / tout) ; mouvements accessibles.
- [ ] Filtres / tri retenus ; « Mettre à jour » fonctionne ; écran « Télécharger les prix » sans prix.
- [ ] Téléphone : carte de valeur, chiffres et puces qui défilent, grille de 2, pied collé, feuille de filtres « Voir N cartes », bouton Statistiques.
- [ ] Fluide avec toute la collection (rendu progressif) ; animations coupées si demandé.
- [ ] Textes via `tx()` + `en.js`.

## 7. Tests
- `tests/valueView.test.mjs` : chaque filtre Afficher, combinaisons, recherche sans accents, tris avec valeurs manquantes, `selectionSummary`.
- `valueData` : `paid` / `gain` par ligne (normal + foil séparés, carte sans prix, prix payé partiel).

## 8. Textes et aide
- Libellés : Afficher · Toutes mes cartes · En hausse · 7 j · En baisse · 7 j · Avec prix payé · Foils · Sans prix · Valeur · 7 jours · Plus-value · Prix du · Total · sans prix · Valeur de la sélection · Part de la collection · Tri : Valeur totale / Prix unitaire / Variation 7 j / Plus-value / Nom / Extension et numéro · Mouvements cette semaine · Voir {n} cartes.
- Aide (`help.js`, page `value`) : garder `value.total` (→ KPI Valeur) ; ajouter `value.filters`, `value.tile`, `value.chart`, `value.selection`.

## 9. Points ouverts
- La **grande courbe** : dialogue (PC) / feuille (téléphone) proposé ; ou une 3ᵉ vue « Évolution » à côté de Valeur · Statistiques ? À confirmer.
- **Statistiques** : garder l'écran actuel pour l'instant (proposition restylée dans `maquettes/valeur-designs.html`, bouton « Statistiques »).
