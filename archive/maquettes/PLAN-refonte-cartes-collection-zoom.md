# Refonte PC : Cartes, Collection et Zoom de carte — fichier de travail

> Préparé le 2026-11-27, complété le 2026-11-28. **Design final validé (Cartes = Atelier), prêt pour l'implémentation.** Ce fichier sert à reprendre l'implémentation sans refaire les échanges de design.
> Il couvre **l'interface PC uniquement** (`src/desktop/…`, `usePcInterface`). L'interface Android (`src/App.jsx`, `src/components/collection/*` mobiles) n'est pas concernée, sauf mention contraire.

---

## 0. Démarrage rapide

**Maquette de référence (cliquable)** : `maquettes/reference-cartes-collection-zoom.html`

```powershell
python -m http.server 5181 --bind 127.0.0.1
```
Lancer cette commande depuis la racine du projet, puis ouvrir `http://localhost:5181/maquettes/reference-cartes-collection-zoom.html`.
Ajouter `#zoom` à l'adresse pour ouvrir directement le zoom sur Jinx.

| Fichier | Rôle |
|---|---|
| `maquettes/reference-cartes-collection-zoom.html` | Maquette finale : Collection (Trésor), Cartes (Atelier), Zoom (Reliquaire). Tout le JS et le CSS des comportements y sont. |
| `maquettes/rift-theme.css` | CSS commun des maquettes : rail, médaillons, étagères, tilt / holo, palette. À **traduire** en Tailwind / `index.css`, pas à copier tel quel. |
| `maquettes/cards-sample.js` | Tout le catalogue (1 408 cartes) extrait de `public/card-hashes.json`, avec les **noms complets** (`nameEn` du catalogue de la version test), les impressions regroupées par nom complet et les rulings FR. Données de démo seulement. |
| `maquettes/PLAN-refonte-cartes-collection-zoom.md` | Ce fichier. |
| `maquettes/sets-originaux/` | Images de boosters fournies par l'utilisateur (avant détourage). |
| `public/sets/<code>.webp` | Boosters détourés, prêts pour l'app (ogn, rad, sfd, unl, ven). |

Les maquettes lisent les images dans `public/cards/` et `public/cards/thumbs/`, et les icônes dans `public/sym/`. Les prix, les exemplaires, la courbe de valeur et les rangements y sont **simulés**.

---

## 1. Décisions validées par l'utilisateur

| Sujet | Décision |
|---|---|
| Thème | Inchangé : fond nuit `rift-900`, or `gold-400/500`, titres **Cinzel**, texte **Source Sans 3**, coins biseautés, **hexagone du logo** comme motif récurrent. |
| Collection | Concept **« Salle du trésor »** (pièce maîtresse + médaillons + étagères) + **portails d'extension** en nid d'abeille dans le coin haut droit + courbe de valeur 30 j. Validé tel quel. |
| Cartes | Doit rester un **outil de recherche dans tout le catalogue**, pas une vue « collection » (Grimoire et Roue refusés). **Design final : « Atelier »** (validé le 2026-11-28) : la grille de l'app actuelle, dans le style de Collection, avec un panneau de filtres en icônes (dont la **puissance**), des cartes **toujours en couleur** (possédées ou non), le **nom complet** des champions, et le zoom Reliquaire. Le carrousel, la Bibliothèque et le Codex ont été écartés. |
| Zoom de carte | Concept **« Reliquaire »** : autel lumineux + 4 hexagones autour de la carte + dossier complet en onglets. |
| Hexagones du zoom | **À l'extérieur** de la carte, collés à son bord (pas posés dessus). Aucun trait vertical entre eux. |
| Énergie | Toujours un **rond blanc avec le chiffre** (comme sur la carte imprimée). L'hexagone « Énergie » au bord de la carte est conservé, avec le rond blanc dedans. |
| Effet de changement de carte | **Portail** (anneau runique qui aspire la carte, la suivante jaillit). |
| Navigation entre cartes dans le zoom | **Carrousel** : les cartes voisines flottent derrière l'autel, en perspective, de chaque côté ; clic sur une voisine = y aller ; compteur discret `‹ 3 / 11 ›`. (Dans la maquette : `NAVNAME='fantomes'`.) La barre de miniatures d'origine est supprimée. |
| Barre latérale | Le **rail hexagonal** (74 px, s'élargit au survol, Scanner en hexagone doré qui pulse) plaît beaucoup. **Ce sera une tâche séparée** (refonte de `src/desktop/Sidebar.jsx`), pas dans ce lot. Les maquettes l'affichent déjà. |
| Mes cartes | La vue « Mes cartes » (grille / tableau) **disparaît**. On ajoute des cartes depuis le **zoom** (ouvert depuis Cartes ou depuis une page d'extension) avec le bouton **« ＋ Ma collection »** : langue, quantité, finition, état, rangement. Voir §3.6. |
| Souhaits | Sort de Collection et devient une **entrée de la barre latérale** (♥ + badge du nombre de souhaits), juste sous Collection. La page reprend `WishlistPanel`. **Mise à jour 2026-11-28** : la page est refaite en **« Grand livre »** → plan dédié `maquettes/PLAN-souhaits-grand-livre.md` (maquette `maquettes/souhaits-designs.html`, design 3). |
| Progression | Reste dans Collection, sous forme de **portails**. Clic sur un portail ou « Voir tout » d'une étagère → **page d'extension « Atlas »** (§4.5). |
| Images des extensions | **Fournies** (boosters officiels) et **déjà traitées** : fond blanc retiré, recadrées au plus près, 640 px de haut → `public/sets/ogn.webp`, `rad.webp`, `sfd.webp`, `unl.webp`, `ven.webp`. Originaux dans `maquettes/sets-originaux/`. **Pas d'image pour Proving Grounds (OGS) ni pour les promos** : on affiche l'emblème hexagonal avec le code. `public/sets/` et `maquettes/` sont **exclus des versions publiques** (`scripts/lib/content.mjs` : `PUBLIC_EXCLUDED`, `stripCardContent`, `cardContentIn`, déjà modifié le 2026-11-27). |
| Import / export CSV, actions groupées, « Noms en français » | **Supprimés** (décision du 2026-11-27) : à retirer **du code et de la documentation** lors de l'implémentation (§6, étape 0). |
| Derniers ajouts | « Voir tout » de l'étagère Derniers ajouts → page **« Chronique »** (§4.6). |

---

## 2. Briques communes (à créer une fois, utilisées par les 3 écrans)

### 2.1 Icônes du jeu — `src/lib/symbols.js` (existe)
- Domaine : `domainIcon(d)` → `/sym/<domaine>.svg` (couleur), `rainbow` → `wild.svg`.
- Rareté : `rarityIcon(r)` → gemmes PNG (`showcase` → `rarity-special.png`).
- Type : `typeIcon(t)` → glyphe blanc en **masque CSS** teinté par `currentColor` ; champion → `type-champion.png` (`superTypes` contient `champion`).
- Puissance : `MASK_ICON.might`, Épuiser : `MASK_ICON.exhaust`.
- **Énergie : nouveau composant** `EnergyBadge` (rond blanc `#f4f1ea`, chiffre `#0a1220`, gras). Tailles : inline (19 px, texte de règles), `md` (30 px), `lg` (34–38 px, hexagone du zoom).
- `symbolsReady()` = false si les fichiers `public/sym` sont absents (build public) : prévoir les replis (⚔, pas de gemme), comme aujourd'hui.

### 2.2 Texte de règles avec symboles
- Base existante : `getLocalizedText()`, `rulesTextHtml()`, `symbolsHtml()` dans `src/lib/cardLocale.js`.
- À ajuster : `:rb_energy_N:` → `EnergyBadge` inline (rond blanc) ; `:rb_rune_X:` → icône de domaine ; `:rb_might:` → masque puissance ; mots-clés `[Accelerate]`, `[Assault 2]`… → **étiquette dorée** (`.kw` de la maquette : fond or 15 %, bordure or 33 %, texte `gold-400`).
- Garder `ErrataNote` et la mention « Traduction française non officielle » + bascule **FR / EN**.

### 2.3 Hexagones, médaillons, effets
- `clip-path: polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)` : à ajouter en classe utilitaire (`.hex` dans `index.css`, à côté des `clip-path` existants l. ~49–63).
- **Relief 3D + reflet holo** (`[data-tilt]`, `.c.holo` dans `rift-theme.css`) : rotation ±8° max suivant la souris ; reflet arc-en-ciel `mix-blend-mode: color-dodge` sur showcase / epic / foil.
- **Animations coupées** si `prefs.cardAnimations === false` (classe `rf-calm` sur `<html>`, `src/lib/uiPrefs.js` l. ~141) **et** si `prefers-reduced-motion`. Tous les effets de ce lot (vol, Portail, carrousel, poussière, tilt, rayons, vagues d'or) doivent respecter ça : bascule instantanée sans animation.

### 2.4 Textes et aide
- Toutes les chaînes via `tx()` (`src/lib/i18n.js`) + anglais dans `src/i18n/en.js`.
- Mettre à jour les visites guidées (`src/lib/help.js`, attributs `data-help="cards.*"`, `collection.*`, `card`) : plusieurs ancres disparaissent (filtres, segments, actions).

---

## 3. Zoom « Reliquaire » (fiche détaillée d'une carte)

### 3.1 Où
- **Nouveau composant PC** : `src/components/collection/CardReliquary.jsx` (+ éventuellement `ReliquaryFx.js` pour les effets).
- **Mêmes props que `CardZoom`** pour être interchangeable : `cardId, language, stacks, wanted, byCard, onSetWanted, onAddCopy, onRemoveCopy, onUpdateCard, onClose, onPrev, onNext, position, deckControls`.
- À brancher dans : `src/desktop/pages/CollectionPage.jsx` (l. 73–89), `src/desktop/pages/CardsPage.jsx` (l. ~148), et les autres appels PC de `CardZoom` (`grep -rn "<CardZoom" src/desktop`).
- `CardZoom.jsx` reste pour Android.
- ⚠️ **Piège connu** : toujours passer `byCard={wishlist.byCard}` **en plus de** `wanted=…`, sinon le cœur d'une variante reflète la carte d'origine.
- La navigation a besoin de **la liste complète** (pas seulement `onPrev` / `onNext`) pour afficher les voisines du carrousel. Ajouter une prop `list` (tableau d'ids) + `index`, et garder `onPrev` / `onNext` en repli.

### 3.2 Mise en page (maquette : `.zoom`, `.altar`, `.dossier`)
- Superposition plein écran **au-dessus de la page, barre latérale comprise** : fond `#04070d` à 91 % + flou 6 px + halo radial dans la **couleur du domaine** (`--dc`, transition 0,7 s via `@property --dc`) + rayons coniques qui tournent lentement (60 s).
- Grille 2 colonnes : **autel 46 %** | **dossier 54 %**.
- **Autel** :
  - carte **330 px** de large (image HD `fullImageSrc`), ombre + halo `--dc` ;
  - socle lumineux elliptique qui « respire » + trait doré.
- **4 hexagones** (70 × 80 px, bord or, fond nuit), **à 86 px de chaque côté** de la carte, sans trait de liaison :
  - haut gauche (top 36 px) : **Énergie** = rond blanc + libellé ;
  - haut droit : **Puissance** = masque puissance + chiffre ;
  - bas gauche (bottom 60 px) : **Rareté** = gemme + libellé ;
  - bas droit : **Domaine** = rune(s) + libellé.
  - Sans valeur (sort sans puissance, rune…) : afficher « — ».

### 3.3 Ouverture et fermeture
- **Vol (FLIP)** depuis la vignette cliquée jusqu'à l'autel : 520 ms, `cubic-bezier(.2,.8,.2,1)`, légère rotation −6° au départ.
- Les 4 hexagones « poppent » ensuite un par un (450 ms, décalage 70 ms, à partir de 300 ms).
- Le dossier glisse depuis la droite (400 ms).
- Dans les hexagones du zoom, l'icône de puissance fait **22 px** et le chiffre **24 px**.
- Fermeture : ✕ hexagonal en haut à droite, **Échap**, clic sur le fond. `useBackHandler` à conserver.

### 3.4 Changer de carte
- **Déclencheurs** : flèches ← →, compteur `‹ ›`, clic sur une carte voisine, **glisser la carte** horizontalement (> 60 px).
- **Effet Portail** (`FX.portail` dans la maquette) :
  - un anneau runique doré (cercle 130 %, bord or, motif conique, masque en anneau, lueur `--dc`) apparaît, tourne de 360° et disparaît (900 ms) ;
  - l'ancienne carte part en `scale(.15) rotate(±200°)` avec `clip-path: circle(20%)` et `brightness(2.5)` (380 ms) ;
  - la nouvelle arrive avec le mouvement inverse (460 ms, léger rebond).
- **Pendant l'effet** :
  - les 4 hexagones font un **demi-tour** (`rotateY 0 → 90° → 0`, 420 ms, décalage 55 ms), la valeur change au milieu ;
  - le dossier sort / entre en glissant de 30 px dans le sens de la navigation (170 + 300 ms) ;
  - la couleur de fond passe au nouveau domaine.
- **Précharger** l'image HD suivante **avant** de lancer l'effet (pas de flash vide). Verrou `busy` pendant l'effet. Désactiver le tilt sur les cartes en cours d'animation (classe `anim`).
- **Navigation Carrousel** (`NAVNAME='fantomes'`) :
  - les cartes voisines (±1, ±2) sont posées **derrière l'autel** : `translateX(off × 235 px) translateZ(−260 × |off|) rotateY(−off × 32°)` ;
  - opacité 0,55 pour ±1 et 0,22 pour ±2, `brightness(.6)` ; ±2 un peu floutées ;
  - transition 550 ms, clic = aller à cette carte ;
  - sous le socle, seulement `‹  3 / 11  ›` en Cinzel (le chiffre courant en or).

### 3.5 Dossier (colonne droite)
- **En-tête** :
  - sur-titre : gemme + extension · numéro ;
  - nom en **Cinzel 38 px** ;
  - ligne d'étiquettes : type + icône, domaine(s) + runes, Énergie (rond blanc), Puissance, et à droite **♥ Souhaits** (= `onSetWanted`, état `wanted`).
- **5 onglets** (soulignés or ; badge hexagonal pour les nombres) :

| Onglet | Contenu | Source existante |
|---|---|---|
| **Infos** | Texte de règles (cadre à coins dorés) ; bascule FR/EN + mention de traduction ; grille de faits (Type, Domaine, Rareté, Extension, Numéro, Illustrateur) ; recyclage (« Coût de recyclage : n rune(s) ») ; mots-clés ; tags ; errata. | `CardZoom.jsx` (section Infos), `getLocalizedText`, `ErrataNote`, `cardData.tags`, `illustrator` |
| **Ma collection** (badge = total) | Gros hexagone doré avec le total ; une ligne par exemplaire groupé : pastille langue (hexagone ; dégradé arc-en-ciel si foil), « Anglais · Foil · NM », 📦 emplacement (boîte / deck / prêt / classeur), prix payé, **− / +**. Boutons : + Ajouter un exemplaire, + Ajouter à un deck, Marquer comme promo, Supprimer cet exemplaire. Si rien : « Tu n'as pas encore cette carte » + Ajouter / ♥ Souhaits. | `stacks`, `onAddCopy`, `onRemoveCopy`, `onUpdateCard`, `PurchaseEditor` (`CardZoom.jsx` l. 417), `conditionShort`, `placeOf` |
| **Prix** | Grand prix Cinzel + tendance 30 j (vert / rouge) ; courbe 30 j (aire dorée) ; 3 cases : Foil · Mon achat · Plus-value ; Voir sur Cardmarket ↗, Modifier mon prix payé ; alerte « prix instable » si besoin. | `usePrices`, `unitPrice`, `priceInfo`, `PriceHistory` / `PriceChart`, `priceVolatile`, `cardmarketUrl` |
| **Impressions** (badge = nombre) | Grille de vignettes de toutes les variantes (gemme + extension + numéro + possédée / manquante). Clic = la carte du zoom **pivote** (rotateY) et prend la nouvelle image, sans quitter le zoom. | `PrintsList.jsx`, `printsOf()` (`src/lib/prints.js`) |
| **Rulings** (badge = nombre) | Questions-réponses en accordéon (Q dans un hexagone doré), source + licence CC BY-SA en pied. | `RulingsList.jsx`, `src/lib/rulingsFr.js` |

- `deckControls` (ouverture depuis un deck) : à afficher dans l'onglet Ma collection, ou en barre sous l'en-tête.

### 3.6 Ajouter à ma collection (panneau « forge »)
- **Bouton doré « ＋ Ma collection »** dans la ligne d'étiquettes de l'en-tête, à gauche de ♥ Souhaits. Les boutons « + Ajouter un exemplaire » de l'onglet Ma collection ouvrent le même panneau.
- Le panneau **remplace les onglets** sous l'en-tête (les onglets reviennent à la fermeture). Titre Cinzel « ＋ Ajouter à ma collection », avec le nom et le numéro à droite. Lignes :
  - **Langue** : 3 hexagones `EN Anglais` · `FR Français` · `CN Chinois` (liste `LANGUAGES` de `src/data/sampleCards.js`). Par défaut : `defaultLanguage` de l'app. L'hexagone actif a un bord or.
  - **Quantité** : rond − / grand hexagone doré avec le chiffre / rond +, et raccourcis ×1 ×2 ×3 ×4 (de 1 à 12).
  - **Finition** : Normale / ✦ Foil (dégradé arc-en-ciel quand actif). Si `isFoilOnly(card)`, Foil est forcé.
  - **État** : MT NM EX GD LP PL PO (codes de `src/lib/conditions.js`), NM par défaut.
  - **Ranger dans** : sélecteur boîte / deck / classeur (optionnel, « Sans emplacement » par défaut ; données `org`).
  - **Pied** : Annuler + gros bouton doré « Ajouter ⓷ × Français · foil » (la quantité dans un rond blanc).
- **Validation** :
  - appelle une **nouvelle** action `onAddCopies({ cardId, quantity, language, foil, condition, boxId, deckId })` (voir §7.3) : l'actuel `handleAddCopy(cardId, language, { promo })` (`useAppController.js` l. ~488) n'ajoute qu'**un** exemplaire avec les réglages par défaut ;
  - **animation** : autant de mini-cartes que d'exemplaires s'envolent de la carte du zoom, en arc, jusqu'au badge de l'onglet **Ma collection**, qui rebondit (`bump`) et s'incrémente ;
  - le zoom bascule sur l'onglet Ma collection ;
  - un bandeau vert « ✓ 2 exemplaires français foil ajoutés à ta collection · Annuler » s'affiche 4 s (Annuler = `UndoBar` / `undo.js` existants).
- Depuis la page d'extension, le « + » d'une carte manquante ouvre le zoom **avec le panneau déjà ouvert** (option `{ forge: true }` à l'ouverture).

---

## 4. Collection — « Salle du trésor »

### 4.1 Où
- `src/desktop/pages/CollectionPage.jsx` devient un simple aiguillage entre 3 vues : **Trésor** (`CollectionTreasure.jsx`), **page d'extension** (`CollectionSetPage.jsx`) et **Chronique** (`CollectionJournal.jsx`) ; voir §7.1.
- `CardsPanel` (`CollectionCards.jsx`) est **supprimé**. `WishlistPanel` (`CollectionWishlist.jsx`) part dans la nouvelle page **Souhaits** de la barre latérale.

### 4.2 En-tête héros (grille `205px | 1fr | 360px`)
1. **Pièce maîtresse** (gauche) :
   - carte **la plus chère** possédée (`priceOf`) ; à défaut, la dernière showcase ajoutée ;
   - holo permanent, tilt, poussière d'or qui monte (26 particules, désactivées si animations coupées) ;
   - ruban « ★ Pièce maîtresse · 38 € » ; clic = Zoom.
2. **Centre** :
   - sur-titre « Ta collection » ;
   - titre Cinzel 34 px « 932 cartes, 6 extensions » ;
   - ligne « +14 cette semaine · la valeur a pris +42 € depuis lundi » ;
   - **4 médaillons hexagonaux** (104 × 118) : Cartes (total) · Différentes · **Valeur** (vert) · % Complète.
   - Sources : `scannedCards`, `ownedByCard`, `valueData()` (`src/lib/valueData.js`), catalogue (`getMatcher`).
3. **Droite** :
   - recherche « Chercher dans ma collection… Ctrl K » (palette `SearchPalette` / `GlobalSearch` limitée à la collection) ;
   - titre « Extensions » + lien **♥ Manquantes → souhaits** (même action que la page Cartes aujourd'hui) ;
   - **6 portails hexagonaux** (84 × 96) en 2 rangées de 3 (espace de 8 px entre les rangées : les noms ne doivent pas être cachés). Chaque portail :
     - se remplit d'**or liquide** (vague animée) selon le % possédé, art d'une carte phare de l'extension en fond (luminosité) ;
     - affiche « 32 % » et « 111/352 » dedans, le nom de l'extension dessous ;
     - au survol : « 241 manquantes · ♥ ajouter aux souhaits » ; au clic : **ouvre la page d'extension** (§4.5) ;
     - à 100 % : lueur pulsante, nom en or.
     - Calcul : reprendre la logique de `ProgressView` (`src/components/collection/ProgressView.jsx`).
   - **Courbe de valeur 30 j** (sparkline verte + « 1 242 € → 1 284 € ») : `priceChart.js` / `valueData`.

### 4.3 Étagères (sous le héros)
- « **Derniers ajouts** » (tri `createdAt` décroissant, **sans badge** sur les cartes), puis **une étagère par extension** avec un **anneau de progression** (SVG, **60 px**, pourcentage en gras 14,5 px) + mini-booster + « 111 / 352 ».
- Rangées horizontales qui défilent, cartes de **118 px**, badge de quantité hexagonal doré, holo sur foil / showcase.
- « **Voir tout →** » est un **vrai bouton bien visible** : 40 px de haut, bord or, fond or 10 %, texte or 15 px gras, coins biseautés ; au survol il devient plein or. Il ouvre la page d'extension (§4.5), ou la Chronique (§4.6) pour Derniers ajouts.
- **Clic sur une carte = Zoom Reliquaire**, avec la liste de l'étagère pour la navigation.

### 4.4 Vues de Collection (décidé le 2026-11-27)
- **Plus d'onglets** dans Collection : la page est la Salle du trésor, et les pages d'extension en partent.
- **Mes cartes** est supprimée (ajout par le zoom, §3.6). **Souhaits** → barre latérale. **Progression** → portails + page d'extension.
- **Import / export CSV**, **actions groupées** (sélection multiple, déplacer, supprimer) et **« Noms en français »** sont **supprimés** (confirmé par l'utilisateur) : voir §6, étape 0.

### 4.5 Page d'extension « Atlas » (clic sur un portail ou « Voir tout »)
- **Où** : nouvelle vue `src/desktop/pages/CollectionSetPage.jsx`, ouverte dans Collection.
- **Bouton retour « ‹ Ma collection »** (même style sur la Chronique) : vrai bouton en haut à gauche, 38 px de haut, bord or, fond nuit, texte or 14 px gras, coins biseautés, plein or au survol. L'en-tête a 64 px de marge en haut pour lui laisser la place. Maquette : `openSet()` / `drawAtlas()` / `drawGrid()`.
- **En-tête** (grille `emblème | titre | grand portail | barres`), avec en fond l'art d'une carte phare de l'extension, flouté et fondu vers la droite :
  - **Booster de l'extension** (`public/sets/<code>.webp`, 132 px de large) :
    - incliné de −7°, il flotte doucement, avec une ombre portée et un halo or ;
    - un reflet lumineux passe dessus toutes les 4,5 s, limité à la forme du booster (`mask` = l'image) ;
    - au survol, il se redresse et grossit légèrement.
  - Sans image (OGS, promos) : **emblème hexagonal** (128 × 146, bord or) avec le code en Cinzel.
  - Les étagères de la Salle du trésor affichent aussi le **mini-booster** (46 px, incliné) à côté de l'anneau de progression ;
  - **Titre** : sur-titre « Extension · OGN », nom en Cinzel 42 px ; ligne `352 cartes · 113 possédées · 239 manquantes · ≈ 1 080 € de valeur` (valeur en vert) ;
  - **Prochain palier** : « ⬢ Prochain palier 50 % : encore 63 cartes » (paliers 25 / 50 / 75 / 100 %). À 100 % : « ✦ Extension complète ! » ;
  - **Grand portail** (150 × 172) rempli d'or liquide, % en Cinzel 38 px ;
  - **Barres de progression** : par rareté (gemme + barre or + `28/88`) et par domaine (rune + barre de la couleur du domaine).
- **Ruban de complétion** (pleine largeur, 28 px de haut) :
  - un trait par carte, du n° 1 au dernier ; possédée = or, showcase possédée = blanc → violet, manquante = nuit ;
  - repères 25 % / 50 % / 75 % ;
  - survol = bulle d'aperçu (miniature, nom, n°, possédée ou manquante) ; clic = retire les filtres, fait défiler jusqu'à la carte et la fait **flasher**.
- **Barre d'outils collante** :
  - segment `Toutes 352 · Possédées 113 · Manquantes 239` ;
  - gemmes de rareté et runes de domaine (bascules) ;
  - recherche « Chercher dans Origins… » ;
  - à droite : **♥ Ajouter les 239 manquantes aux souhaits**.
- **Grille** (vignettes de 124 px, ordre des numéros) :
  - **possédée** = carte normale + badge hexagonal de quantité ;
  - **manquante** = « alvéole vide » : image en gris très sombre, bord pointillé or, **grand numéro** en Cinzel + nom au centre ;
  - au survol d'une manquante, l'image se révèle à 65 % et 2 boutons hexagonaux apparaissent : **＋** (zoom + panneau d'ajout ouvert) et **♥** (souhaits) ;
  - sous chaque vignette : nom + numéro ;
  - clic = zoom Reliquaire avec la liste filtrée.
- Après fermeture du zoom, la page se redessine (une carte ajoutée passe en « possédée » dans la grille et le ruban).
- Calculs : reprendre `ProgressView` (`src/components/collection/ProgressView.jsx`) pour les compteurs par extension, `prices.js` pour la valeur.

### 4.6 Page « Derniers ajouts » — la Chronique (« Voir tout » de l'étagère Derniers ajouts)
- **Où** : `src/desktop/pages/CollectionJournal.jsx`, ouverte dans Collection (« ‹ Ma collection » pour revenir). Maquette : `openJournal()` / `drawJournal()`.
- **En-tête** :
  - à gauche :
    - sur-titre vert « ✦ Chronique de la collection », titre Cinzel 40 px « Derniers ajouts », phrase d'accroche ;
    - **périodes** : 7 jours · 30 jours · 3 mois · Tout ;
    - **4 compteurs** : `+25 cartes` · `14 nouvelles` (cartes jamais possédées avant) · `+377,09 €` de valeur (vert) · `4 jours actifs`.
  - à droite :
    - histogramme **Activité · 14 jours** : barres dorées, une par jour, avec le nombre au survol ;
    - un jour vide = trait plat ;
    - clic sur une barre = défile jusqu'à ce jour.
- **Frise verticale** :
  - ligne dorée à gauche, avec un **hexagone par jour actif** qui affiche le nombre de cartes ajoutées ce jour-là ; celui d'aujourd'hui brille ;
  - pour chaque jour :
    - titre « Aujourd'hui / Hier / Mardi 24 novembre » + date ;
    - étiquettes `+5 cartes` · `+109,67 €` · **source** (⌖ Scanner, ⇄ Échange avec Léo, ＋ Ajout manuel) ;
    - rangée de cartes (112 px), chacune avec :
      - quantité `+2` en hexagone si plusieurs exemplaires ;
      - dessous : gemme + runes + numéro.
    - La carte la plus chère du jour (si > 3 €) a un **contour or + halo**, **sans inscription ni étiquette de prix** (pas de « Pépite du jour », « NOUVELLE », « DOUBLE » : retirés à la demande de l'utilisateur).
  - Clic sur une carte = zoom Reliquaire sur la liste de la période.
- **Données** :
  - date d'ajout = `createdAt` des exemplaires (`makeCopy`, `src/lib/collectionDB.js`), regroupés par jour local ;
  - « nouvelle » = aucun autre exemplaire de cette carte avec un `createdAt` plus ancien ;
  - **source** : les échanges viennent de la base `trades` (date + `received`) ; pour distinguer scan et ajout manuel, **ajouter un champ `source`** (`scan` / `manual` / `trade` / `import`) dans `makeCopy`. Les anciens exemplaires n'en ont pas : ne pas afficher d'étiquette de source.
- Le compteur « nouvelles » de l'en-tête reste (c'est un chiffre, pas une inscription sur les cartes).
- ⚠️ La classe `.gem` existe déjà dans `rift-theme.css` (gemmes du Grimoire) : ne pas la réutiliser pour la pépite (classe `.pepite`).

---

## 5. Cartes — « Atelier » (design final)

### 5.1 Où
- `src/desktop/pages/CardsPage.jsx` (refonte de la mise en page). Le moteur ne change pas : `useCardsBrowser` (`input / setInput, parsed, items, counts, nameOf, priceOf`), `src/lib/cardQuery.js` (syntaxe `t:` `e<=3` `m>=4`…), `CARD_SORTS`.
- Le panneau actuel (`CardsFiltersDesktop`, `src/components/cards/CardsParts.jsx`) est **réécrit** dans le nouveau style. Il est **toujours visible**, plus repliable.
- Maquette : `atelShell` / `atelDraw` / `tile` dans le script de la page Cartes.

### 5.2 Panneau de filtres (gauche, 262 px, fond `#0b1322`, bord or à droite)
De haut en bas, chaque bloc avec un titre en petites capitales et un lien « tout » pour l'effacer :
1. **Recherche** : barre or, nom (y compris le **nom complet**, ex. « deadly weapon »), mot-clé, effet ou syntaxe. `Ctrl F` / `Ctrl K` donne le focus. Le « ? » d'aide syntaxe (`SyntaxHelp`) reste.
2. **Possession** : `Toutes · Possédées · Manquantes` (3 boutons égaux).
3. **Extensions** : grille de **boosters** (3 par ligne, 56 px de haut, emblème hexagonal pour OGS / promos), en bascule ; inactifs à 55 % d'opacité.
4. **Domaines** : 6 **runes** nommées (3 × 2) ; inactives à 40 %.
5. **Énergie** : 8 **ronds** 0 → 7+ (actif = rond blanc lumineux).
6. **Puissance** (**nouveau**) : 8 **hexagones** 0 → 7+, titre avec l'icône de puissance ; actif = hexagone or. Filtre `m` (`numTerm` / `setNumQuery` de `cardQuery.js`, comme le curseur Puissance actuel). Les cartes sans puissance (sorts, équipements…) ne sortent que sans filtre de puissance.
7. **Rareté** : 5 **gemmes**.
8. **Type** : liste avec **icône de type** (masque) + libellé + nombre de cartes ; actif = fond or 10 % + filet or à gauche.

### 5.3 Zone de résultats (droite)
- **Barre** :
  - nombre de cartes en Cinzel or ;
  - **filtres actifs en étiquettes** (avec leur icône : rune, rond d'énergie, icône de puissance, gemme, type, nom d'extension ; × pour retirer) ;
  - tri (Extension et numéro · Nom · Énergie · Prix) ;
  - **curseur de taille** (120 → 240 px, 170 par défaut, retenu dans `DEFAULT_VIEW`) ;
  - menu **⋯** : Manquantes → souhaits, Regrouper les impressions. **« Exporter la vue » (CSV) est retiré** avec les autres exports CSV (`viewCsv`, `src/lib/cardsBrowser.js` l. ~172).
- **Grille** unique, dans l'ordre extension + numéro (`--cw` = taille choisie, écart 22 / 16 px).
- **Tuile de carte** :
  - **toutes les cartes en couleur**, possédées ou non (**pas de grisé** : retiré à la demande de l'utilisateur) ;
  - possédée = badge hexagonal or de **quantité** en haut à droite ;
  - au survol : relief 3D / holo, et 2 boutons hexagonaux : **＋** (ouvre le zoom avec le panneau d'ajout, §3.6) et **♥** (souhaits ; une marque ♥ rose reste en haut à gauche) ;
  - sous la carte : **nom complet** + code d'extension et numéro.
- **Clic = zoom Reliquaire** avec la liste des résultats. Passer une **fenêtre de ±30 cartes** autour de la carte cliquée : le carrousel des voisines n'a pas besoin des 1 408.
- **Performance** : `content-visibility: auto` sur les tuiles, miniatures `thumbSrc()` en `loading="lazy"`, affichage progressif / virtualisation au-delà de ~600 tuiles (réutiliser `CardsGrid` s'il convient).

### 5.4 Noms complets des champions (s'applique partout : Cartes, Collection, zoom, Chronique)
- Les cartes qui partagent un nom mais sont des **cartes différentes** s'affichent avec leur **nom complet** : « Akali, Brash » · « Akali, Deadly Weapon » · « Akali, Silent » ; « Jinx, Demolitionist » · « Jinx, Rebel ».
- Source : **`getLocalizedName(cardData, language)`** (`src/lib/cardLocale.js` l. ~99), qui renvoie déjà `nameEn` (« Jinx - Demolitionist », à afficher avec une virgule) ou `nameFr`. Ces noms viennent de la couche de traductions du catalogue (`%APPDATA%\riftmancer(-test)\catalogue\actif\card-hashes.json` : 487 `nameEn`, 1 415 `nameFr`), **pas** de `public/card-hashes.json`.
- **Ne jamais afficher `card.name` seul** dans les nouveaux écrans : toujours passer par `nameOf` / `getLocalizedName`. La recherche doit trouver aussi le nom complet.
- **Impressions** (onglet du zoom) = même **nom complet** / même `oracle` : « Akali, Brash » n'est pas une impression d'« Akali, Silent ».
- Remplacer « - » par « , » à l'affichage, comme `cardmarket.js` (l. ~17).

## 6. Ordre d'implémentation conseillé

0. **Retirer les fonctions abandonnées** (code + `DEV_NOTES.md` + aide `help.js` + `en.js`) :
   - **Import CSV** : `src/components/collection/ImportCsvDialog.jsx`, `onImportEntries` (`CollectionPage` → `DesktopApp` → `useAppController`), `src/lib/csvImport.js` si plus utilisé ;
   - **Export CSV** : `EXPORT_FORMATS` / `src/lib/exporters/` et `onExport` ;
   - **Actions groupées** : sélection, `MoveDialog` depuis la collection, `onDeleteStacks` ;
   - **« Noms en français »** : `useDisplayFrench` / `setDisplayFrench` (`src/lib/cardLocale.js`), utilisés aussi par `RulingsList.jsx`, `ScannerCardRow.jsx`, `settingsSections.jsx`, `useCardsBrowser.js`, `CardsView.jsx`.
   - ⚠️ Plusieurs de ces fichiers servent aussi à **l'interface Android** (`CardsView.jsx`, `ImportCsvDialog.jsx`…). Vérifier avec `grep -rn` qui les utilise, et **demander** à l'utilisateur s'il faut les retirer aussi d'Android avant de supprimer une brique partagée.
1. **Briques communes** : `EnergyBadge`, classe `.hex`, rendu du texte de règles avec symboles et mots-clés, tilt / holo en hook (`useTilt`), respect de `rf-calm` et `prefers-reduced-motion`.
2. **Zoom Reliquaire** (`CardReliquary.jsx`), branché d'abord sur Collection puis sur Cartes ; garder `CardZoom` pour Android.
3. **Collection** : héros + portails + courbe + étagères (avec mini-boosters), puis la **page d'extension** (§4.5), la **Chronique** (§4.6) et le panneau **« ＋ Ma collection »** du zoom (§3.6). Retirer la vue « Mes cartes ». Déplacer **Souhaits** dans la barre latérale (entrée ♥ + badge ; `WishlistPanel` devient une page `wishlist` dans `DesktopApp.jsx`).
4. **Cartes · Atelier** : panneau de filtres (dont puissance), grille de tuiles en couleur avec noms complets, zoom ; menu ⋯ pour les actions déplacées.
5. **Aide et textes** : `help.js` (nouvelles ancres `data-help`), `en.js`.
6. **Documentation** : section « Page Cartes (PC) » de `DEV_NOTES.md` (l. ~79) à réécrire, et ajouter Collection et Zoom.

**Après chaque étape (règles du projet)** :
```powershell
npm run lint
```
```powershell
npm test
```
```powershell
npm run desktop:exe:test
```
Puis lancer `release/RiftMancer Test Setup <version>.exe` (**jamais** la version production automatiquement). Commits : skill `riftmancer-git`.

---

## 7. Architecture technique

### 7.1 Navigation et état
- **Pages** (`src/desktop/DesktopApp.jsx`, `page` = `c.activeTab`) :
  - nouvelle page **`wishlist`** (Souhaits), qui affiche `WishlistPanel` dans un en-tête de page standard ;
  - `cards` et `collection` gardent leurs identifiants (les raccourcis, `navRequest` et la recherche globale continuent de fonctionner).
- **Collection**, état local de `CollectionPage` :
  ```js
  const [view, setView] = useState({ kind: 'treasure' });  // | { kind: 'set', code } | { kind: 'journal' }
  ```
  - la position de défilement du Trésor est retenue quand on ouvre une extension, et rétablie au retour ;
  - `navRequest` : ajouter `requestOpen({ kind: 'set', code })`, pour qu'un lien d'ailleurs (Valeur, recherche globale) ouvre directement une page d'extension.
- **Zoom**, état unique par page :
  ```js
  { cardId, language, list: string[] /* ids */, index, forge: boolean }
  ```
  - on passe `list` et `index` à `CardReliquary`, qui gère lui-même la navigation (carrousel + Portail) ;
  - `onPrev` / `onNext` / `position` restent acceptés pour les autres appelants.
- **Barre latérale** (`Sidebar.jsx`, `GROUPS`) : ajouter `{ id: 'wishlist', label: tx('Souhaits'), icon: Heart }` sous Collection, avec un badge = `wishlist.items.length`.

### 7.2 Nouveaux utilitaires (logique pure, testables sous Node)
`src/lib/collectionStats.js` :

| Fonction | Rôle |
|---|---|
| `setProgress(ownedByCard, catalog)` | `[{ code, name, owned, total, pct, byRarity: {r: [owned, total]}, byDomain: {d: [owned, total]} }]` dans l'ordre des extensions (`SET_MAP`, `src/lib/deckCodes.js`). Base : la logique de `ProgressView`. |
| `nextMilestone(owned, total)` | `{ pct: 0.5, missing: 63 }` (paliers 25 / 50 / 75 / 100 %) ou `null` si complète. |
| `masterpiece(stacks, priceOf)` | Carte possédée la plus chère ; à défaut, la dernière showcase ajoutée. |
| `collectionSummary(stacks, prices)` | Total, différentes, valeur, % complète, ajouts de la semaine, variation de valeur depuis lundi. |
| `recentAdds(copies, { days, now })` | Exemplaires regroupés **par jour local** : `[{ day, cards: [{ cardId, quantity, first, source }], count, value }]`. `first` = aucun exemplaire plus ancien de la carte. |
| `activity(copies, { days: 14, now })` | Nombre d'ajouts par jour, pour l'histogramme. |
| `setArt(code, catalog)` | Carte phare d'une extension (fond des portails et de l'en-tête) : la première showcase de l'extension, sinon sa première rare. |

`src/lib/setImages.js` :
- `setImage(code)` → `/sets/<code>.webp` si le fichier existe, sinon `null` (sonde au démarrage, comme `symbols.js`) ;
- `SET_IMAGE_CODES = ['ogn', 'rad', 'sfd', 'unl', 'ven']`.

### 7.3 Données
- **Ajout de plusieurs exemplaires** : nouvelle action dans `useAppController.js`
  ```js
  handleAddCopies({ cardId, quantity, language, foil, condition, boxId = null, deckId = null, source = 'manual' })
  ```
  - elle appelle `addEntries([...])` (`useCollection.js` l. ~115), une seule notification, et propose **Annuler** (`undo.js` / `UndoBar`) ;
  - foil forcé si `isFoilOnly(card)`.
- **Champ `source`** dans `makeCopy` (`src/lib/collectionDB.js` l. ~167) : `'scan' | 'manual' | 'trade' | 'import' | null`.
  - Le renseigner à chaque endroit qui crée des exemplaires : scanner (`handleConfirmPending`…), ajout manuel, échanges.
  - Vérifier que la synchro PC ↔ téléphone le transporte. Les champs inconnus doivent passer, sinon ajouter `source` au protocole (`src/lib/syncProtocol.js`).
- **Valeur sur 30 jours** : réutiliser `valueData()` / l'historique de prix (`priceChart.js`) ; s'il n'y a pas d'historique, cacher la courbe.
- **Les `stacks`** exposent `scanTimestamp` (= `createdAt` du premier exemplaire). Pour la Chronique, travailler sur **`copies`** (`useCollection`), où chaque exemplaire a son `createdAt`.

### 7.4 Fichiers

**À créer**

| Fichier | Contenu |
|---|---|
| `src/components/collection/CardReliquary.jsx` | Zoom Reliquaire (autel, hexagones, carrousel, dossier, forge). |
| `src/components/collection/reliquaryFx.js` | Effet Portail, vol (FLIP), envol des exemplaires (Web Animations API). |
| `src/components/collection/AddCopiesPanel.jsx` | Panneau « ＋ Ajouter à ma collection » (§3.6). |
| `src/components/common/EnergyBadge.jsx` | Rond blanc de l'énergie (3 tailles). |
| `src/components/common/HexPortal.jsx` | Portail hexagonal à or liquide (tailles 84 / 150 px). |
| `src/components/common/useTilt.js` | Relief 3D + reflet holo (respecte `rf-calm`). |
| `src/components/cards/CardTile.jsx` | Tuile commune (quantité, ＋ / ♥, marque ♥, tilt, nom complet). |
| `src/components/cards/AtelierFilters.jsx` | Panneau de filtres en icônes (§5.2) → termes `cardQuery`. Remplace `CardsFiltersDesktop`. |
| `src/desktop/pages/CollectionTreasure.jsx` | Héros + étagères. |
| `src/desktop/pages/CollectionSetPage.jsx` | Page d'extension « Atlas ». |
| `src/desktop/pages/CollectionJournal.jsx` | Chronique des ajouts. |
| `src/desktop/pages/WishlistPage.jsx` | Page Souhaits (enveloppe `WishlistPanel`). |
| `src/lib/collectionStats.js`, `src/lib/setImages.js` | §7.2. |
| `tests/collectionStats.test.mjs` | §10. |

**À modifier** :
- `DesktopApp.jsx`, `Sidebar.jsx`, `CollectionPage.jsx`, `CardsPage.jsx` ;
- `useAppController.js` (`handleAddCopies`), `collectionDB.js` (`source`) ;
- `cardLocale.js` (symboles + mots-clés), `index.css` (`.hex`, animations) ;
- `help.js`, `src/i18n/en.js` ;
- `scripts/run-tests.mjs` (nouveau test), `DEV_NOTES.md`.

**À supprimer** (après vérification des usages Android, §6 étape 0) :
- `src/desktop/pages/CollectionCards.jsx` ;
- côté PC : `ImportCsvDialog`, `onImportEntries`, `onExport`, `EXPORT_FORMATS`, `viewCsv`, `MoveDialog` depuis la collection, `onDeleteStacks`, `useDisplayFrench` / `setDisplayFrench` ;
- les appels PC de `ProgressView`.

---

## 8. Critères d'acceptation (à cocher avant de livrer)

**Zoom Reliquaire**
- [ ] S'ouvre en vol depuis la carte cliquée, depuis Collection (héros, étagères, extension, Chronique) **et** depuis Cartes.
- [ ] Les 4 hexagones sont **hors** de la carte, sans trait entre eux ; énergie = rond blanc ; puissance ≥ 22 px.
- [ ] ← / → / clic sur une voisine / glisser = effet Portail ; voisines visibles en perspective ; compteur `‹ n / N ›`.
- [ ] Les 5 onglets affichent les vraies données (texte FR / EN, exemplaires, prix + courbe, impressions, rulings).
- [ ] « ＋ Ma collection » ajoute **N exemplaires** avec langue / finition / état / emplacement ; les mini-cartes s'envolent vers l'onglet, le badge s'incrémente ; **Annuler** fonctionne.
- [ ] ♥ Souhaits d'une **variante** ne coche pas la carte d'origine (`byCard`).
- [ ] Échap, ✕ et clic sur le fond ferment ; le bouton retour Android / navigateur aussi (`useBackHandler`).

**Collection**
- [ ] Héros : pièce maîtresse (la plus chère), 4 médaillons justes, recherche Ctrl K, 6 portails avec le bon %, courbe de valeur (cachée sans historique).
- [ ] Étagères : Derniers ajouts **sans badge** ; une étagère par extension avec anneau 60 px, mini-booster, gros bouton « Voir tout ».
- [ ] Portail ou « Voir tout » → page d'extension ; « Voir tout » de Derniers ajouts → Chronique ; « ‹ Ma collection » ramène à la même position.
- [ ] Page d'extension : booster (ou emblème OGS), palier, barres par rareté / domaine, ruban cliquable, filtres, alvéoles vides avec ＋ et ♥, « ♥ ajouter les N manquantes ».
- [ ] Chronique : périodes, 4 compteurs, histogramme cliquable, frise par jour, source affichée seulement si connue, **aucune inscription** sur les cartes.

**Cartes · Atelier**
- [ ] Panneau de filtres toujours visible : recherche, possession, boosters, runes, ronds d'énergie, **hexagones de puissance**, gemmes, types (avec nombres).
- [ ] Filtres actifs en étiquettes avec icônes dans la barre de résultats ; tri ; curseur de taille retenu.
- [ ] **Aucune carte grisée** ; quantité sur les possédées ; ＋ / ♥ au survol ; marque ♥ pour les souhaits.
- [ ] **Noms complets** partout (« Akali, Deadly Weapon ») ; la recherche « deadly » trouve la carte.
- [ ] Clic = zoom Reliquaire (fenêtre de ±30 cartes) ; ＋ ouvre le zoom avec le panneau d'ajout.
- [ ] Fluide avec les 1 408 cartes (miniatures paresseuses, rendu progressif).

**Partout**
- [ ] Réglage « réduire les animations » / `prefers-reduced-motion` : plus aucune animation (vol, Portail, vagues, rayons, poussière, tilt).
- [ ] Build public (sans `public/cards`, `public/sym`, `public/sets`) : l'app démarre, avec des replis propres (codes d'extension, ⚔).
- [ ] Toutes les chaînes passent par `tx()` et existent en anglais.

---

## 9. Accessibilité et performance
- **Zoom** = `role="dialog"` + `aria-modal`, focus piégé dans le zoom, focus rendu à la carte d'origine à la fermeture. Chaque hexagone a un `aria-label` (« Énergie 3 », « Puissance 4 »…).
- Les boutons en icône (runes, gemmes, types, ＋, ♥) ont un `title` **et** un `aria-label` ; les facettes actives ont `aria-pressed`.
- Ruban de complétion : `role="list"`, flèches clavier pour aller de carte en carte, Entrée pour y aller.
- Images : miniatures `thumbSrc()` dans les grilles, HD `fullImageSrc()` seulement dans le zoom ; `loading="lazy"` partout ailleurs.
- Page d'extension (jusqu'à 352 vignettes) : rendu progressif (`content-visibility: auto` sur les vignettes) ; Chronique : afficher 30 jours, puis « Afficher plus ».
- Animations : seulement `transform` / `opacity` / `filter`, via la Web Animations API, annulées si le composant est démonté.

---

## 10. Tests
- `tests/collectionStats.test.mjs` (à ajouter dans la liste de `scripts/run-tests.mjs`), qui couvre :
  - `setProgress` : totaux, par rareté, par domaine, extension complète, catalogue vide ;
  - `nextMilestone` : 0 %, juste sous un palier, 100 % ;
  - `recentAdds` : regroupement par jour **local** (passage de minuit), `first`, `source` absent ;
  - `masterpiece` : sans prix, à égalité, sans showcase.
- Mettre à jour les tests touchés par les suppressions : `navigation.test.mjs`, `settingsSections.test.mjs`, `globalSearch.test.mjs`, `i18n.test.mjs`, `collection.test.mjs` (`source` dans `makeCopy`).
- `content.test.cjs` : vérifier que `public/sets/` et `maquettes/` sont bien exclus (modifié le 2026-11-27).
- À vérifier à la main dans l'exe de test : les cases du §8.

---

## 11. Textes (FR → à traduire dans `en.js`) et aide

**Nouveaux libellés** :
- Collection : Ta collection · Pièce maîtresse · Cartes · Différentes · Valeur · Complète · Extensions · Manquantes → souhaits · Valeur · 30 j · Derniers ajouts · Voir tout · Ma collection (bouton retour).
- Page d'extension : Extension · Prochain palier · Extension complète ! · Ruban de complétion · Par rareté · Par domaine · Toutes / Possédées / Manquantes · Ajouter les {n} manquantes aux souhaits.
- Chronique : Chronique de la collection · Derniers ajouts · 7 jours / 30 jours / 3 mois / Tout · nouvelles · de valeur · jours actifs · Activité · 14 jours · Aujourd'hui / Hier · Scanner · Échange avec {name} · Ajout manuel.
- Zoom : Énergie · Puissance · Rareté · Domaine · Infos · Ma collection · Prix · Impressions · Rulings · ＋ Ma collection · Ajouter à ma collection · Langue · Quantité · Finition · Normale · Foil · État · Ranger dans · Sans emplacement · Ajouter {n} × {langue} · {n} exemplaires ajoutés à ta collection · Prochain / précédent.
- Cartes : Toutes / Possédées / Manquantes · Extensions · Domaines · Énergie · Puissance · Rareté · Type · tout · Extension et numéro · Nom · Prix · Taille · {n} cartes · Ajouter à ma collection · Souhaits.
- Barre latérale : Souhaits.

**Aide (`src/lib/help.js`)** :
- **À retirer** : `collection.search`, `collection.sort`, `collection.add`, `collection.filters`, `collection.layout`, `collection.io`, `collection.select`, `collection.views`, `progress.set`, `progress.show`, `cards.filters`, `cards.grid`.
- **À ajouter** :
  - `collection.hero`, `collection.portals`, `collection.shelves` ;
  - `set.ribbon`, `set.grid` ;
  - `journal.timeline` ;
  - `card.forge`, `card.nav` ;
  - `cards.facets` (panneau de l'Atelier), `cards.size` (curseur de taille) ; `cards.grid` est gardé.
- **À garder / adapter** : `collection.card`, `cards.search`, `cards.actions` (menu ⋯), `card.*` (onglets du zoom).

---

## 12. Livraison (skill `riftmancer-git`)
- Une branche dédiée, par exemple `feat/refonte-cartes-collection-zoom`, et **un commit par étape du §6** (0 → 6).
- Chaque commit doit passer `npm run lint` et `npm test`. Après chaque étape visible, installeur de test (`npm run desktop:exe:test`) à faire valider par l'utilisateur.
- Ne pas committer `maquettes/` sans l'accord de l'utilisateur. `public/sets/` est exclu des versions publiques, mais à committer dans le dépôt privé comme `public/sym/`.

---

## 13. Points ouverts (à demander pendant l'implémentation)
- **Android** : réglé et **confirmé par l'utilisateur (2026-11-28)**. « Mes cartes » disparaît aussi sur mobile (plan mobile §1), donc l'import / export CSV, les actions groupées et « Noms en français » partent aussi d'Android. Supprimer les briques partagées **une fois les deux interfaces migrées** (plan mobile §8).
- **Synchro** : si le protocole filtre les champs inconnus, faut-il une version de protocole pour `source` ?
- **Proving Grounds** : l'utilisateur fournira peut-être plus tard une image (`public/sets/ogs.webp`), qui sera prise en compte automatiquement.

---

## 14. Hors périmètre (tâches suivantes)
- **Barre latérale en rail hexagonal** (`src/desktop/Sidebar.jsx`) : l'utilisateur la demandera séparément. Modèle : `.rail` dans `rift-theme.css` + `<template id="railTpl">` de la maquette. Elle doit contenir l'entrée **♥ Souhaits** avec son badge (hexagone rose `#ff8a80`), sous Collection. Si le rail n'est pas encore fait, ajouter Souhaits à la barre actuelle.
- **Interface Android / téléphone** : maquettes validées, document à part → `maquettes/PLAN-mobile-cartes-collection-zoom.md` (à faire **après** le PC, en réutilisant les briques communes).
