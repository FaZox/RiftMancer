# Souhaits PC : « Grand livre » — fichier de travail

> Préparé le 2026-11-28. **Design choisi par l'utilisateur : « 3 · Grand livre »** (parmi les 4 designs de `maquettes/souhaits-designs.html`). Ce fichier sert à implémenter la page sans refaire les échanges de design.
> Il couvre **l'interface PC** (`src/desktop/…`, `usePcInterface`). Le téléphone a son propre fichier : `maquettes/PLAN-mobile-souhaits-grand-livre.md` (dit « **plan mobile** » ci-dessous). Les deux partagent la logique (§6) et l'onglet ♥ Souhait du zoom (§4).
> Il s'appuie sur la refonte déjà faite (`maquettes/PLAN-refonte-cartes-collection-zoom.md`, dit « **plan refonte** ») : Atelier, Reliquaire, briques communes. Il ne répète pas ce qui y est décrit.

---

## 0. Démarrage rapide

**Maquette (cliquable)** : `maquettes/souhaits-designs.html`, onglet **« 3 · Grand livre »**.

```powershell
python -m http.server 5181 --bind 127.0.0.1
```
Lancer cette commande depuis la racine du projet, puis ouvrir `http://localhost:5181/maquettes/souhaits-designs.html` et cliquer sur « 3 · Grand livre ».

| Fichier | Rôle |
|---|---|
| `maquettes/souhaits-designs.html` | Les 4 designs proposés. **Seul le n° 3 (Grand livre) est retenu.** Fonction `livre()` = la page, `renderZoom()` = l'onglet ♥ Souhait du zoom. |
| `maquettes/souhaits-mobile.html` | Version téléphone du Grand livre (voir plan mobile). |
| `maquettes/rift-theme.css`, `maquettes/cards-sample.js` | CSS et catalogue communs des maquettes (données de démo). |
| `maquettes/PLAN-souhaits-grand-livre.md` | Ce fichier. |

Les quantités possédées, prix, historiques, prix d'alerte et priorités de la maquette sont **simulés**.

---

## 1. Décisions

| Sujet | Décision |
|---|---|
| Design | **Grand livre** = le panneau de filtres de l'**Atelier** (page Cartes) à gauche + une **liste en lignes** façon Codex à droite + un **panier** collé en bas. Les designs Vitrine, Tableau des primes et Radar des prix sont **écartés**. |
| Place dans l'app | Inchangée : entrée **♥ Souhaits** de la barre latérale, sous Collection (`page === 'wishlist'`, `src/desktop/pages/WishlistPage.jsx`). |
| Thème | Celui de la refonte : fond nuit, or, Cinzel / Source Sans 3, hexagones, coins biseautés. Couleur « souhait » : **corail `#ff8a80`** (déjà utilisée pour le ♥ des tuiles). Couleur « sous ton prix » : **vert `--ok` `#7fd6a4`**. |
| Cartes | Toujours **en couleur** ; une carte obtenue est **désaturée** (`saturate(.3) brightness(.55)`). **Noms complets** partout (`displayName` / `getLocalizedName`). |
| Priorité | **Nouveau** : chaque souhait a une priorité ★ / ★★ / ★★★ (« Un jour » / « Bientôt » / « Urgent »). Champ `priority` du souhait (§6.1). |
| Prix d'alerte | Existe déjà (`maxPrice`, `setMaxPrice`). Il devient une **jauge** éditable dans la ligne et dans le zoom. |
| ＋ dans une ligne | Ouvre le **zoom avec le panneau d'ajout** (`forge: true`), comme le ＋ des tuiles de l'Atelier : on choisit langue, finition, état. Pas d'ajout « à l'aveugle » (la maquette incrémente directement : c'est une simplification). |
| ♥ dans une ligne | **Retire** le souhait (`setWanted(cardId, 0)`) avec **Annuler** (`offerUndo`, `UndoBar`). |
| Zoom | Le Reliquaire existant, avec un **nouvel onglet « ♥ Souhait »** (§4). Les 4 hexagones restent ceux de la refonte (Énergie, Puissance, Rareté, Domaine) : voir §11, point ouvert n° 1. |
| Panier | Collé en bas de la page : nombre de cartes à acheter et coût **de la sélection affichée**, miniatures, **Copier la liste**, **Envoyer vers Cardmarket** (mécanisme existant `sendToCardmarketWants`). |
| Bandeau d'alerte vert actuel | **Supprimé** de la page : il est remplacé par le statut **« Sous mon prix »** (avec son nombre) et le liseré vert des lignes. Les notifications de prix (`priceMoves.js` → `useNotifications`) ne changent pas. |

---

## 2. Mise en page (maquette : `livre()`, classes `.atel`, `.fpan`, `.lrow`, `.basket`)

La page occupe toute la zone à droite de la barre latérale. L'en-tête actuel de `WishlistPage` (titre « Souhaits » + nombre) est **retiré** : le nombre est dans la barre de résultats (§2.2), comme sur la page Cartes.

```
┌──────────────┬──────────────────────────────────────────────────────────┐
│ Filtres      │ 29 souhaits                [étiquettes]      [Tri ▾]     │
│ 250 px       ├──────────────────────────────────────────────────────────┤
│              │ CARTE │ (nom)        │ VOULUES │ COTE · 30 J │ ALERTE │  │  ← en-tête collant
│ recherche    │ ▓▓▓▓▓ │ Darius, …    │ − 1 ＋  │ 40,15 €     │ ≤44 €  │＋♥│
│ statut       │ ▓▓▓▓▓ │ OGN · 027a ★ │ ⬡ 0/1   │ ~~~ ▼6 %    │ ━━◆━|  │  │
│ extensions   │ …                                                         │
│ domaines     ├──────────────────────────────────────────────────────────┤
│ priorité     │ ⬡41  À acheter dans cette sélection 412,06 €  [▫▫▫] [Copier] [Cardmarket] │
└──────────────┴──────────────────────────────────────────────────────────┘
```

### 2.1 Panneau de filtres (gauche)
Même conteneur et même style que l'Atelier (`AtelierFilters.jsx`) : 250 px, fond `#0b1322`, bord or 20 % à droite, défilement propre, blocs titrés en petites capitales (10 px, `letter-spacing .16em`) avec un lien **« effacer »** quand le bloc est actif.

1. **Recherche** : barre or (`.qbar`), « Chercher un souhait… ». Cherche dans le **nom complet** (FR et EN) et le numéro. `Ctrl F` donne le focus.
2. **Statut** (liste, un seul actif, défaut **À obtenir**). Chaque ligne : petit hexagone de couleur + libellé + nombre à droite. Actif = fond or 10 % + filet or à gauche (comme les types de l'Atelier).

   | id | Libellé | Pastille | Règle |
   |---|---|---|---|
   | `todo` | À obtenir | corail | `missing > 0` |
   | `hit` | Sous mon prix | vert | `missing > 0` et `maxPrice > 0` et `unit ≤ maxPrice` |
   | `noal` | Sans alerte | gris `--r5` | `missing > 0` et pas de `maxPrice` |
   | `done` | Obtenues | or | `missing === 0` |
   | `all` | Tout | gris clair | toutes |

3. **Extensions** : grille de **boosters** (3 par ligne, 50 px de haut), **seulement les extensions présentes dans les souhaits** ; emblème hexagonal pour OGS / promos (`setImage()` de `src/lib/setImages.js`). Bascule multiple ; inactifs à 55 %.
4. **Domaines** : 6 runes nommées (3 × 2), bascule multiple ; inactives à 40 %. Une carte multi-domaine passe si **un** de ses domaines est coché.
5. **Priorité** : 3 boutons égaux `★` `★★` `★★★` ; un seul actif, re-cliquer = désactiver.

### 2.2 Barre de résultats (haut de la zone droite)
- Nombre en **Cinzel 18 px or** + « souhait(s) » en petit gris.
- **Filtres actifs en étiquettes** (`ActiveChips` de l'Atelier si réutilisable) : booster / rune / ★, × pour retirer. Le statut n'y figure pas (il est toujours visible à gauche).
- **Tri** (`select` à droite) :

  | id | Libellé | Ordre |
  |---|---|---|
  | `prio` (défaut) | Priorité | priorité décroissante, puis prix unitaire décroissant |
  | `near` | Plus proche de l'alerte | `unit / maxPrice` croissant ; sans alerte à la fin |
  | `price` | Prix décroissant | `unit` décroissant ; sans prix à la fin |
  | `num` | Numéro | `compareCollector` (extension puis numéro) |
  | `added` | Ajout récent | `createdAt` décroissant |

- Le statut, les filtres et le tri sont **retenus** entre deux visites (`localStorage`, clé `riftmancer.wishView`, même principe que `DEFAULT_VIEW` de `useCardsBrowser.js`).

### 2.3 En-tête de colonnes (collant)
`position: sticky; top: 0`, fond `#0a1220f2`, filet or 20 % en bas, 10 px majuscules gris : **Carte · (vide) · Voulues · Cote · 30 j · Prix d'alerte · (vide)**.

### 2.4 Ligne de souhait
Grille `150px | minmax(0,1fr) | 92px | 124px | 176px | 84px`, écart 14 px, padding `10px 26px 10px 16px`, filet bas `#2a3a5555`. Survol : dégradé de la **couleur du domaine** (`--dc`, 14 %) vers la droite.

| Colonne | Contenu |
|---|---|
| **Illustration** (150 × 76) | Miniature `thumbSrc()` recadrée sur l'illustration (`top: -30px`), coins 6 px, ombre, fondu sombre à droite. Zoom léger au survol (`scale(1.06)`). Clic = zoom. |
| **Nom** | Nom complet en **Cinzel 15 px** + runes du domaine (13 px). Dessous : mini-booster 20 px incliné, nom de l'extension · numéro, gemme de rareté, **priorité** `★★☆` (or, étoiles vides en `--r6`). Clic sur le nom = zoom. |
| **Voulues** | Stepper **− n ＋** (26 × 28, bord `--r6`, chiffre or) = `setWanted(cardId, n ± 1)` (minimum 1 ; le retrait se fait avec ♥). Dessous : **pastilles hexagonales** (une par exemplaire voulu, or = possédé) + `owned/want`, ou **« ✓ obtenue »** en vert. |
| **Cote · 30 j** | Prix unitaire en **Cinzel 17 px** (`unitPrice`) ; **courbe 30 j** 120 × 26 (`Sparkline` de `CollectionParts.jsx` avec `cardHistory(prices, id, priceRef(), false, 30)`, verte si le prix baisse, rouge sinon ; rien si pas d'historique) ; variation 7 j (`priceChange(…, 7)` : `▼ 6,0 % · 7 j` vert si baisse, `▲` rouge si hausse ; « — » si inconnue). |
| **Prix d'alerte** | Composant `WishGauge` (§5.1) : champ `≤ [44,00] €` + état (« ✓ sous ton prix » vert, ou « encore 3,85 € »), puis la **jauge**. Ligne obtenue : « — ». |
| **Actions** | 2 boutons **hexagonaux** 36 × 40 : **＋** (or translucide → or plein au survol) = zoom avec panneau d'ajout ; **♥** (corail translucide → corail plein au survol) = retirer + Annuler. `title` + `aria-label`. |

**États d'une ligne**
- **Sous mon prix** (`hit`) : fond `linear-gradient(90deg, #7fd6a41a, transparent 50%)` + **liseré vert lumineux** de 3 px à gauche (`box-shadow 0 0 10px`).
- **Obtenue** (`done`) : illustration désaturée, pas de jauge.
- **Sans prix** (prix inconnu) : « — » dans la cote, jauge sans curseur, l'alerte reste réglable.

### 2.5 Panier (bas de page, collé)
Barre pleine largeur, filet or 33 % en haut, fond `#111c2ef5 → #0a1220`, padding `12px 26px` :
- **hexagone doré** 48 × 54 avec le **nombre d'exemplaires à acheter** ;
- « À acheter dans cette sélection » + **total en Cinzel 20 px** (somme `missing × unit` des lignes **visibles** non obtenues) ;
- jusqu'à **8 miniatures** qui se chevauchent (−10 px) ;
- à droite : **Copier la liste** (bouton secondaire) et **Envoyer vers Cardmarket** (bouton doré `.btn.p`).
- « Copier » met dans le presse-papiers le même texte que Cardmarket (`2 Jinx, Demolitionist` par ligne). « Envoyer » appelle `sendToCardmarketWants(items)` et garde le message d'aide actuel de `CardmarketWantsButton` (« colle la liste avec Ctrl+V »).
- Boutons désactivés si le panier est vide.

### 2.6 Liste vide
- **Aucun souhait** : grand ♥ corail dans un hexagone, « Ta liste de souhaits est vide », « Ouvre une carte (Cartes, Collection) et touche ♥ pour l'ajouter. » + bouton doré **« Parcourir les cartes »** (`setPage('cards')`). Garder l'ancre `data-help="wish.empty"`.
- **Aucun résultat avec les filtres** : « Aucun souhait ne correspond. » + lien « Effacer les filtres ».

---

## 3. Comportements

- **Clic sur l'illustration ou le nom** = zoom Reliquaire via `useReliquary` : `zoom.open(cardId, { list, tab: 'wish' })`, où `list` = les ids **de la liste affichée** (filtrée et triée), en fenêtre de ±30 autour de la carte (comme l'Atelier). Aujourd'hui `WishlistPage` appelle `zoom.open(id)` **sans liste** : pas de carrousel.
- **＋** = `zoom.open(cardId, { list, forge: true })`. Après l'ajout, la ligne se met à jour toute seule (`scannedCards` → `ownedByCard`) : si le souhait est exaucé, elle passe en « Obtenue » et **disparaît du statut À obtenir** à la fin de l'animation (fondu 250 ms, pas de saut brutal).
- **♥** = `setWanted(cardId, 0)` puis `offerUndo({ message: '♥ {nom} retirée des souhaits', run: () => restaurer })`. La restauration remet **quantité, `maxPrice`, `priority` et `createdAt`** (garder l'ancien enregistrement avant de retirer).
- **Stepper** : écrit tout de suite (`setWanted`), pas de bouton « valider ».
- **Prix d'alerte** : validé à la **sortie du champ** ou **Entrée** ; vide ou 0 = pas d'alerte ; virgule ou point acceptés. Échap = annuler la saisie.
- **Clavier** : `Ctrl F` = recherche ; ↑ / ↓ = ligne précédente / suivante (focus visible or) ; Entrée = zoom ; `Suppr` = retirer (avec Annuler).
- **Performances** : rendu progressif au-delà de 120 lignes (comme l'Atelier), `content-visibility: auto` sur les lignes, miniatures `loading="lazy"`. Une liste de souhaits dépasse rarement quelques centaines de cartes.

---

## 4. Zoom Reliquaire : onglet « ♥ Souhait »

Fichier : `src/components/collection/CardReliquary.jsx` (PC et téléphone). Contenu dans un composant **partagé** `src/components/collection/WishPane.jsx` (maquette : `renderZoom()`, classes `.wishpane`, `.frow`, `.qty`, `.alrow`, `.prio`).

### 4.1 Quand l'onglet existe
- Il apparaît **en premier** dans `TABS` **si la carte est dans les souhaits** (`currentWanted > 0`), avec un libellé corail `♥ Souhait` et un soulignement corail quand il est actif.
- Nouveau paramètre d'ouverture **`tab`** : `useReliquary.open(cardId, { list, forge, tab })` → prop `tab` de `CardReliquary` → valeur initiale de `useState(tab || 'infos')`. La page Souhaits l'ouvre avec `tab: 'wish'`.
- Toucher **♥ Souhaits** dans l'en-tête du zoom (carte pas encore souhaitée) ajoute le souhait **et** affiche l'onglet ♥ Souhait. Retirer le souhait depuis l'onglet ramène sur Infos.
- Changer de carte (Portail) **garde** l'onglet ♥ Souhait si la carte suivante est aussi souhaitée, sinon Infos.

### 4.2 Contenu
Cadre `border: 1px solid #ff8a8066`, fond `linear-gradient(180deg, #2a141a, #0d1626)`, liseré corail en haut ; titre Cinzel 19 px corail « ♥ Dans tes souhaits » + « ajoutée il y a 12 j » (`createdAt`) à droite. Lignes séparées par un filet, libellés en petites capitales à gauche (130 px) :

1. **Je veux** : rond − (34 px, bord corail) · **hexagone corail** 60 × 68 avec le nombre (Cinzel 28) · rond ＋ ; à droite « J'en possède **1** ⬡⬡ » puis « il en manque **1** · 40,15 € » ou « ✓ souhait exaucé » (vert).
2. **Alerte prix** : champ « Prévenir sous [44,00] € » (36 px, vert si atteint) + raccourcis **−10 %**, **−20 %**, **−30 %** (par rapport à la cote, arrondis au centime) et **Aucune** ; dessous la **jauge** `WishGauge` en grand (sans le champ).
3. **Priorité** : 3 boutons `★ Un jour` · `★★ Bientôt` · `★★★ Urgent` ; actif = fond or, texte nuit.
4. **Pied** : lien souligné « Retirer des souhaits » (gauche) · bouton « ＋ J'en ai obtenu une » (= ouvre le panneau d'ajout `AddCopiesPanel`, comme « ＋ Ma collection ») · bouton doré « Voir sur Cardmarket » (`cardmarketUrl(cardData)` + `openExternal`).

### 4.3 Onglet Prix
Si la carte a un prix d'alerte, la courbe de l'onglet Prix (`ReliquaryPrice.jsx` / `PriceChart`) affiche une **ligne horizontale verte en pointillés** au niveau de `maxPrice`, avec la zone en dessous teintée (`#7fd6a414`) et l'étiquette « ton alerte 44,00 € ». Nouvelle prop `threshold` de `PriceChart` (ignorée si `null` ; l'échelle verticale l'inclut).

---

## 5. Composants

### 5.1 `WishGauge` — `src/components/collection/WishGauge.jsx` (PC + téléphone)
Props : `{ unit, maxPrice, onChange, compact = false, showInput = true }`.
- **Champ** (`showInput`) : `≤ [ 44,00 ] €`, 26 px de haut, bord `--r6` ; si atteint : bord vert 53 %, texte vert, fond vert 8 %. Saisie : voir §3.
- **État** à droite du champ : « ✓ sous ton prix » (vert, gras) / « encore 3,85 € » (gris) / « pas d'alerte ».
- **Jauge** (8 px de haut, fond `#18263c`) — géométrie dans `gaugeGeometry()` (§6.2) :
  - échelle `max = max(unit, maxPrice) × 1,35` ;
  - **zone verte** de 0 au prix d'alerte (`#7fd6a455 → #7fd6a422`) ;
  - **trait vert** de 2 px au prix d'alerte (dépasse de 5 px en haut et en bas, lueur) ;
  - **curseur hexagonal** 14 × 16 à la cote (dégradé blanc → or ; blanc → vert si atteint), `transition: left .3s`.
- Sans `maxPrice` : champ vide « — » + « pas d'alerte », jauge cachée.
- `aria-label` du champ : « Prix d'alerte pour {nom} » ; la jauge a `role="img"` et `aria-label` « Cote 40,15 €, alerte 44,00 € ».
- Remplace `AlertInput` (`WishlistView.jsx`, utilisé aussi par `CollectionWishlist.jsx`).

### 5.2 Autres
| Composant | Rôle |
|---|---|
| `src/desktop/pages/WishlistLedger.jsx` | Le Grand livre : panneau de filtres + barre + lignes + panier. **Remplace `WishlistPanel`** (`CollectionWishlist.jsx`, à supprimer). |
| `src/desktop/pages/WishlistFilters.jsx` | Panneau de filtres §2.1 (ou une variante de `AtelierFilters.jsx` si on peut la paramétrer sans la compliquer). |
| `src/components/collection/WishRow.jsx` | Une ligne §2.4 (PC). `React.memo` : une ligne ne se redessine que si son souhait, sa possession ou son prix change. |
| `src/components/collection/WishPane.jsx` | Onglet ♥ Souhait §4 (PC + téléphone). |
| `src/components/collection/WishGauge.jsx` | §5.1. |
| `src/components/collection/WishPips.jsx` (ou dans `WishRow`) | Pastilles hexagonales possédées / voulues (partagé avec le téléphone). |

Classes CSS : section « Souhaits — Grand livre » dans `src/index.css`, à côté de la section « Refonte PC » (reprendre `.lrow`, `.gauge`, `.basket`, `.wishpane` de la maquette en les **traduisant** ; ne pas copier `rift-theme.css`).

---

## 6. Données et logique

### 6.1 Champ `priority` du souhait
- Enregistrement actuel (`useWishlist.js`) : `{ id: 'wish:<cardId>', cardId, quantity, maxPrice, createdAt, updatedAt, deleted }`.
- Ajouter **`priority`** : `1 | 2 | 3`. **Absent = 2** (« Bientôt ») : aucune migration, les anciens souhaits sont lus comme ★★.
- Nouvelle fonction du hook : `setPriority(cardId, p)` — même modèle que `setMaxPrice` (mise à jour de l'enregistrement, `updatedAt`, `putWishlist`).
- `setWanted` doit **conserver** `priority` et `maxPrice` quand la quantité change (c'est déjà le cas avec `...cur`).
- Nouvelle fonction **`restoreWish(record)`** pour Annuler (§3) : réécrit l'enregistrement tel qu'il était, avec `deleted: false` et un `updatedAt` neuf.
- **Synchro PC ↔ téléphone** : la collection `wishlist` est synchronisée par enregistrements entiers (`SYNCED_COLLECTIONS`, `collectionDB.js`). Vérifier qu'un champ inconnu (`priority`) passe bien dans les deux sens (test §9) ; sinon l'ajouter au protocole (`src/lib/syncProtocol.js`).

### 6.2 Logique pure — `src/lib/wishlistView.js` (testable sous Node)

| Fonction | Rôle |
|---|---|
| `wishRows(items, { ownedByCard, prices, getCardData })` | `[{ id, cardId, cardData, want, owned, missing, done, unit, cost, maxPrice, hit, near, ratio, priority, createdAt, ch7 }]`. Ignore les cartes absentes du catalogue. `unit` via `unitPrice`, `ch7` via `priceChange(…, 7)`, `ratio = unit / maxPrice` (ou `null`), `near = !hit && ratio ≤ 1,15`. |
| `WISH_STATUSES` + `matchStatus(row, id)` | Les 5 statuts du §2.1. |
| `statusCounts(rows)` | `{ todo, hit, noal, done, all }` pour les nombres du panneau. |
| `filterWishRows(rows, { status, sets, domains, priority, query, nameOf })` | Filtre complet ; `query` en minuscules, sans accents, sur le nom complet FR + EN et le numéro. |
| `WISH_SORTS` | `{ prio, near, price, num, added }` (§2.2), stables, « sans valeur » à la fin. |
| `wishBasket(rows)` | `{ count, total, items: [{ cardData, quantity }] }` sur les lignes non obtenues (format de `sendToCardmarketWants`). |
| `gaugeGeometry(unit, maxPrice)` | `{ targetPct, curPct, hit, gap }` ou `null` sans alerte (§5.1). |
| `alertFromDiscount(unit, pct)` | Prix d'alerte = cote × (1 − pct), arrondi au **centime**, minimum 0,01 €. |
| `wishText(items)` | Texte « 2 Jinx, Demolitionist » par ligne (réutiliser `cardmarketName` de `cardmarket.js`) pour « Copier la liste ». |

`priceAlerts` (`prices.js`) et `priceMoves.js` ne changent pas.

### 6.3 Page
- `WishlistPage.jsx` garde son rôle d'enveloppe (calcul de `ownedByCard`, `useReliquary`) et rend `WishlistLedger` à la place de `WishlistPanel`. Elle passe en plus `setPage` (pour « Parcourir les cartes ») et `offerUndo`.
- État local du Grand livre : `{ status, sets: Set, domains: Set, priority, query, sort }`, lu et écrit dans `localStorage` (`riftmancer.wishView`).
- **Barre latérale** (`src/desktop/Sidebar.jsx`, entrée `wishlist`) : ajouter le **badge corail** = nombre de souhaits **à obtenir** (`statusCounts().todo`), hexagone `#ff8a80`, texte `#2a0b08`, masqué à 0. (Le plan refonte le prévoyait ; il n'est pas encore là.)

---

## 7. Ordre d'implémentation conseillé

1. **Logique** : `src/lib/wishlistView.js` + `tests/wishlistView.test.mjs` (à ajouter dans `scripts/run-tests.mjs`) ; `priority`, `setPriority`, `restoreWish` dans `useWishlist.js`.
2. **Briques** : `WishGauge`, `WishPips`, styles dans `index.css`.
3. **Zoom** : prop `tab` (`useReliquary` → `CardReliquary`), onglet ♥ Souhait (`WishPane`), ligne d'alerte de l'onglet Prix (`PriceChart` `threshold`). Vérifier aussi sur téléphone (même composant).
4. **Page PC** : `WishlistLedger` (filtres, barre, en-tête collant, lignes, panier, vide), branchée dans `WishlistPage` ; suppression de `CollectionWishlist.jsx` et de l'en-tête actuel.
5. **Barre latérale** : badge du nombre à obtenir.
6. **Aide et textes** : `help.js`, `en.js` (§10).
7. **Documentation** : paragraphe « Souhaits » de `DEV_NOTES.md` (section « Interface PC », l. ~99) à réécrire.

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

## 8. Critères d'acceptation (à cocher dans l'exe de test)

**Page**
- [ ] Panneau de filtres toujours visible : recherche, 5 statuts avec leurs nombres, boosters des extensions présentes, runes, priorité ; « effacer » par bloc.
- [ ] Barre : nombre, étiquettes des filtres actifs, tri (5 choix) ; statut / filtres / tri retrouvés après un redémarrage.
- [ ] En-tête de colonnes collant pendant le défilement.
- [ ] Chaque ligne : illustration, nom complet, extension · numéro, gemme, ★, stepper, pastilles, cote, courbe 30 j (absente sans historique), variation 7 j, jauge d'alerte éditable, ＋ et ♥.
- [ ] Ligne « sous mon prix » : liseré vert ; ligne obtenue : désaturée, sans jauge.
- [ ] ＋ ouvre le zoom avec le panneau d'ajout ; après ajout, la ligne se met à jour (et sort de « À obtenir » si exaucée).
- [ ] ♥ retire la ligne ; **Annuler** la remet avec sa quantité, son alerte, sa priorité et sa date.
- [ ] Panier : nombre et total de la **sélection visible** ; « Copier la liste » ; « Envoyer vers Cardmarket » ouvre la page des souhaits Cardmarket avec la liste copiée.
- [ ] Liste vide et « aucun résultat » corrects.
- [ ] Barre latérale : badge corail = nombre à obtenir, masqué à 0.

**Zoom**
- [ ] Ouvert depuis la page : carrousel sur la liste affichée, onglet **♥ Souhait** actif.
- [ ] ♥ Souhait : quantité, alerte (saisie + −10/−20/−30 % + Aucune), jauge, priorité, Retirer, ＋ J'en ai obtenu une, Voir sur Cardmarket.
- [ ] Onglet ♥ Souhait absent pour une carte non souhaitée ; ♥ de l'en-tête l'ajoute et l'affiche.
- [ ] Onglet Prix : ligne verte de l'alerte.
- [ ] ♥ d'une **variante** n'agit pas sur la carte d'origine (`byCard`, piège connu).

**Partout**
- [ ] Priorité modifiée sur le PC visible sur le téléphone après synchro, et inversement.
- [ ] Animations coupées si « réduire les animations » / `prefers-reduced-motion` (`motionOk()`).
- [ ] Toutes les chaînes passent par `tx()` et existent en anglais.

---

## 9. Tests
- `tests/wishlistView.test.mjs` :
  - `wishRows` : possédées > voulues, carte inconnue ignorée, sans prix ;
  - `matchStatus` / `statusCounts` : chaque statut, alerte égale à la cote (= atteinte), alerte à 0 ;
  - `filterWishRows` : recherche sans accents sur nom complet FR / EN, multi-domaine, combinaisons ;
  - `WISH_SORTS` : ordre et valeurs manquantes à la fin ;
  - `wishBasket` : lignes obtenues exclues, quantités manquantes ;
  - `gaugeGeometry` : sans alerte, cote nulle, cote > alerte ;
  - `alertFromDiscount` : arrondi au centime, minimum 0,01 €.
- Synchro : ajouter un cas dans le test de synchro existant (`tests/`, `syncHelpers.cjs`) : un souhait avec `priority: 3` fait l'aller-retour sans perte.
- `i18n.test.mjs` : nouvelles chaînes présentes dans `en.js`.

---

## 10. Textes (FR → `en.js`) et aide

**Nouveaux libellés** : Souhaits · {n} souhait(s) · Chercher un souhait… · Statut · À obtenir · Sous mon prix · Sans alerte · Obtenues · Tout · Extensions · Domaines · Priorité · effacer · Priorité · Plus proche de l'alerte · Prix décroissant · Numéro · Ajout récent · Carte · Voulues · Cote · 30 j · Prix d'alerte · ✓ obtenue · ✓ sous ton prix · encore {montant} · pas d'alerte · {n} % · 7 j · J'en ai obtenu une · Retirer des souhaits · {nom} retirée des souhaits · À acheter dans cette sélection · Copier la liste · Liste copiée · Envoyer vers Cardmarket · Ta liste de souhaits est vide · Parcourir les cartes · Aucun souhait ne correspond · Effacer les filtres · ♥ Souhait · Dans tes souhaits · ajoutée il y a {n} j · Je veux · J'en possède {n} · il en manque {n} · souhait exaucé · Alerte prix · Prévenir sous · Aucune · Un jour · Bientôt · Urgent · Voir sur Cardmarket · ton alerte {montant}.

**Aide (`src/lib/help.js`, page `wishlist`)** :
- **À garder** : `wish.summary` (→ sur le panier), `wish.cardmarket` (→ bouton Envoyer), `wish.wanted` (→ stepper de la 1ʳᵉ ligne), `wish.alert` (→ jauge de la 1ʳᵉ ligne), `wish.empty`.
- **À ajouter** : `wish.filters` (panneau de gauche), `wish.status` (statuts), `wish.priority` (étoiles), `wish.row` (clic = zoom, ＋ / ♥) ; dans la fiche : `card.wishtab` (onglet ♥ Souhait).
- Mettre à jour la liste `wishlist: [...]` des pages d'aide (l. ~82).

---

## 11. Points ouverts (à demander pendant l'implémentation)
1. **Hexagones du zoom** : la maquette remplace les 4 hexagones (Énergie, Puissance, Rareté, Domaine) par Voulues / Possédées / Cote / Alerte quand on vient des Souhaits. **Recommandation : garder les hexagones validés** partout et mettre tout le souhait dans l'onglet ♥ Souhait. À confirmer avec l'utilisateur.
2. **Priorité par défaut** des souhaits existants et nouveaux : ★★ « Bientôt » proposé.
3. **Le ＋ de la ligne** ouvre le panneau d'ajout (choix de langue, finition, état). Si l'utilisateur préfère un ajout immédiat d'**un** exemplaire (comme la maquette), utiliser `handleAddCopies` avec les réglages par défaut + Annuler.

---

## 12. Hors périmètre
- Les designs **Vitrine**, **Tableau des primes** et **Radar des prix** (la maquette les garde pour mémoire).
- Le **curseur de budget** du Radar des prix : idée à reproposer plus tard, dans le panier.
- Notifications système (Windows / Android) quand une alerte est atteinte : le mécanisme actuel (bandeau des mouvements de prix) suffit pour ce lot.
- Barre latérale en rail hexagonal (tâche séparée, plan refonte §14).
